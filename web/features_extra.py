from contextlib import closing
import json
import secrets
import time
from typing import Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

import server

router = APIRouter(tags=["DropGram extra features"])

with closing(server.db()) as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS pinned_messages (
      owner_id INTEGER NOT NULL, chat_id INTEGER NOT NULL,
      message_id INTEGER NOT NULL, pinned_at INTEGER NOT NULL,
      PRIMARY KEY(owner_id, chat_id, message_id)
    );
    CREATE TABLE IF NOT EXISTS muted_chats (
      user_id INTEGER NOT NULL, chat_id INTEGER NOT NULL,
      muted_until INTEGER NOT NULL, PRIMARY KEY(user_id, chat_id)
    );
    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id INTEGER PRIMARY KEY, language TEXT NOT NULL DEFAULT 'uz',
      theme TEXT NOT NULL DEFAULT 'light', private_memory INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id INTEGER NOT NULL,
      creator_id INTEGER NOT NULL, question TEXT NOT NULL, options TEXT NOT NULL,
      quiz INTEGER NOT NULL DEFAULT 0, correct_option INTEGER NOT NULL DEFAULT -1,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS poll_votes (
      poll_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
      option_index INTEGER NOT NULL, PRIMARY KEY(poll_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS invite_links (
      code TEXT PRIMARY KEY, chat_id INTEGER NOT NULL,
      creator_id INTEGER NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS premium_users (
      user_id INTEGER PRIMARY KEY, stars INTEGER NOT NULL DEFAULT 0,
      premium INTEGER NOT NULL DEFAULT 0, verified INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS saved_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
      text TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gift_catalog (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
      star_cost INTEGER NOT NULL, remaining INTEGER NOT NULL,
      emoji TEXT NOT NULL, limited INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS gifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL, gift_id INTEGER NOT NULL,
      transaction_id TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gift_reactions (
      gift_id INTEGER NOT NULL, user_id INTEGER NOT NULL, emoji TEXT NOT NULL,
      PRIMARY KEY(gift_id, user_id, emoji)
    );
    """)
    if c.execute("SELECT COUNT(*) FROM gift_catalog").fetchone()[0] == 0:
        c.executemany(
            "INSERT INTO gift_catalog(name, star_cost, remaining, emoji, limited) VALUES(?,?,?,?,?)",
            [
                ("Tilla yulduz", 25, 1000, "🌟", 0),
                ("Olma atirgul", 50, 250, "🌹", 1),
                ("Koinot", 100, 100, "🌌", 1),
                ("Muallif sovg'a", 500, 20, "🎁", 1),
            ],
        )
    c.commit()


class PreferenceIn(BaseModel):
    language: Optional[str] = None
    theme: Optional[str] = None
    private_memory: Optional[bool] = None


class NoteIn(BaseModel):
    text: str


class PollIn(BaseModel):
    chat_id: int
    question: str
    options: list[str]
    quiz: bool = False
    correct_option: int = -1


class VoteIn(BaseModel):
    option_index: int


class MuteIn(BaseModel):
    hours: int = 24


class GiftIn(BaseModel):
    receiver_id: int
    gift_id: int


class GiftReactionIn(BaseModel):
    emoji: str


@router.get("/extra/state")
def extra_state(authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    now = int(time.time())
    with closing(server.db()) as c:
        pref = c.execute(
            "SELECT * FROM user_preferences WHERE user_id=?", (me["id"],)
        ).fetchone()
        premium = c.execute(
            "SELECT * FROM premium_users WHERE user_id=?", (me["id"],)
        ).fetchone()
        muted = c.execute(
            "SELECT chat_id FROM muted_chats WHERE user_id=? AND muted_until>?",
            (me["id"], now),
        ).fetchall()
    return {
        "preferences": dict(pref) if pref else {
            "language": "uz", "theme": "light", "private_memory": 1
        },
        "premium": dict(premium) if premium else {
            "stars": 0, "premium": 0, "verified": 0
        },
        "muted_chat_ids": [row["chat_id"] for row in muted],
    }


@router.post("/extra/preferences")
def update_preferences(data: PreferenceIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    language = data.language if data.language in ("uz", "ru", "en") else "uz"
    theme = data.theme if data.theme in ("light", "dark", "auto") else "light"
    memory = 0 if data.private_memory is False else 1
    with closing(server.db()) as c:
        c.execute(
            """INSERT INTO user_preferences(user_id, language, theme, private_memory)
               VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
               language=excluded.language, theme=excluded.theme,
               private_memory=excluded.private_memory""",
            (me["id"], language, theme, memory),
        )
        c.commit()
    return {"language": language, "theme": theme, "private_memory": bool(memory)}


@router.get("/extra/saved")
def list_saved(authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        rows = c.execute(
            "SELECT id, text, created_at FROM saved_notes WHERE user_id=? ORDER BY id DESC LIMIT 200",
            (me["id"],),
        ).fetchall()
    return {"notes": [dict(row) for row in rows]}


@router.post("/extra/saved")
def save_note(data: NoteIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    text = data.text.strip()
    if not text or len(text) > 4000:
        raise HTTPException(400, "Matn 1-4000 belgi bo'lishi kerak")
    with closing(server.db()) as c:
        cur = c.execute(
            "INSERT INTO saved_notes(user_id, text, created_at) VALUES(?,?,?)",
            (me["id"], text, int(time.time())),
        )
        c.commit()
    return {"id": cur.lastrowid, "text": text}


@router.delete("/extra/saved/{note_id}")
def delete_saved(note_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        c.execute("DELETE FROM saved_notes WHERE id=? AND user_id=?", (note_id, me["id"]))
        c.commit()
    return {"ok": True}


@router.post("/extra/pin/{chat_id}/{message_id}")
def pin_message(chat_id: int, message_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        msg = c.execute(
            "SELECT id FROM messages WHERE id=? AND (sender_id=? OR receiver_id=?)",
            (message_id, me["id"], me["id"]),
        ).fetchone()
        if not msg:
            raise HTTPException(404, "Xabar topilmadi")
        c.execute(
            "INSERT OR IGNORE INTO pinned_messages VALUES(?,?,?,?)",
            (me["id"], chat_id, message_id, int(time.time())),
        )
        c.commit()
    return {"ok": True}


@router.delete("/extra/pin/{chat_id}/{message_id}")
def unpin_message(chat_id: int, message_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        c.execute(
            "DELETE FROM pinned_messages WHERE owner_id=? AND chat_id=? AND message_id=?",
            (me["id"], chat_id, message_id),
        )
        c.commit()
    return {"ok": True}


@router.post("/extra/mute/{chat_id}")
def mute_chat(chat_id: int, data: MuteIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    hours = max(1, min(data.hours, 24 * 365))
    until = int(time.time()) + hours * 3600
    with closing(server.db()) as c:
        c.execute(
            "INSERT OR REPLACE INTO muted_chats VALUES(?,?,?)",
            (me["id"], chat_id, until),
        )
        c.commit()
    return {"ok": True, "muted_until": until}


@router.delete("/extra/mute/{chat_id}")
def unmute_chat(chat_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        c.execute("DELETE FROM muted_chats WHERE user_id=? AND chat_id=?", (me["id"], chat_id))
        c.commit()
    return {"ok": True}


@router.post("/extra/polls")
def create_poll(data: PollIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    question = data.question.strip()
    options = [item.strip() for item in data.options if item.strip()]
    if not question or len(options) < 2 or len(options) > 10:
        raise HTTPException(400, "Savol va 2-10 ta variant kerak")
    if data.quiz and not 0 <= data.correct_option < len(options):
        raise HTTPException(400, "Viktorina uchun to'g'ri javobni belgilang")
    with closing(server.db()) as c:
        cur = c.execute(
            """INSERT INTO polls(chat_id, creator_id, question, options, quiz, correct_option, created_at)
               VALUES(?,?,?,?,?,?,?)""",
            (data.chat_id, me["id"], question, json.dumps(options, ensure_ascii=False),
             int(data.quiz), data.correct_option, int(time.time())),
        )
        c.commit()
    return {"id": cur.lastrowid, "question": question, "options": options, "quiz": data.quiz}


@router.post("/extra/polls/{poll_id}/vote")
def vote_poll(poll_id: int, data: VoteIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        poll = c.execute("SELECT * FROM polls WHERE id=?", (poll_id,)).fetchone()
        if not poll:
            raise HTTPException(404, "So'rovnoma topilmadi")
        options = json.loads(poll["options"])
        if not 0 <= data.option_index < len(options):
            raise HTTPException(400, "Noto'g'ri variant")
        c.execute(
            "INSERT OR REPLACE INTO poll_votes VALUES(?,?,?)",
            (poll_id, me["id"], data.option_index),
        )
        c.commit()
    return {"ok": True}


@router.post("/extra/invite/{chat_id}")
def create_invite(chat_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    code = secrets.token_urlsafe(18)
    with closing(server.db()) as c:
        c.execute(
            "INSERT INTO invite_links VALUES(?,?,?,?)",
            (code, chat_id, me["id"], int(time.time())),
        )
        c.commit()
    return {"url": f"#invite={code}", "code": code}


@router.get("/extra/gifts/catalog")
def gift_catalog(authorization: Optional[str] = Header(None)):
    server.me_from_header(authorization)
    with closing(server.db()) as c:
        rows = c.execute(
            "SELECT * FROM gift_catalog WHERE remaining>0 ORDER BY star_cost, id"
        ).fetchall()
    return {"gifts": [dict(row) for row in rows]}


@router.get("/extra/gifts")
def received_gifts(authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        rows = c.execute(
            """SELECT g.*, gc.name, gc.emoji, gc.star_cost, u.username AS sender_username
               FROM gifts g JOIN gift_catalog gc ON gc.id=g.gift_id
               JOIN users u ON u.id=g.sender_id
               WHERE g.receiver_id=? ORDER BY g.created_at DESC""",
            (me["id"],),
        ).fetchall()
    return {"gifts": [dict(row) for row in rows]}


@router.post("/extra/gifts")
def buy_and_send_gift(data: GiftIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        gift = c.execute(
            "SELECT * FROM gift_catalog WHERE id=? AND remaining>0", (data.gift_id,)
        ).fetchone()
        if not gift:
            raise HTTPException(404, "Sovg'a mavjud emas yoki qolmagan")
        if not c.execute("SELECT id FROM users WHERE id=?", (data.receiver_id,)).fetchone():
            raise HTTPException(404, "Qabul qiluvchi topilmadi")
        balance = c.execute("SELECT stars FROM premium_users WHERE user_id=?", (me["id"],)).fetchone()
        if not balance or balance["stars"] < gift["star_cost"]:
            raise HTTPException(402, "Yulduz yetarli emas")
        c.execute("UPDATE premium_users SET stars=stars-? WHERE user_id=?", (gift["star_cost"], me["id"]))
        c.execute("UPDATE gift_catalog SET remaining=remaining-1 WHERE id=?", (data.gift_id,))
        transaction_id = "DG-" + secrets.token_hex(8).upper()
        cur = c.execute(
            "INSERT INTO gifts(sender_id,receiver_id,gift_id,transaction_id,created_at) VALUES(?,?,?,?,?)",
            (me["id"], data.receiver_id, data.gift_id, transaction_id, int(time.time())),
        )
        c.commit()
    return {"ok": True, "gift_id": cur.lastrowid, "transaction_id": transaction_id}


@router.post("/extra/gifts/{gift_id}/reaction")
def react_gift(gift_id: int, data: GiftReactionIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    if data.emoji not in ("👍", "❤️", "😂", "🔥", "🎉", "👏", "😍"):
        raise HTTPException(400, "Noto'g'ri reaksiya")
    with closing(server.db()) as c:
        if not c.execute("SELECT id FROM gifts WHERE id=?", (gift_id,)).fetchone():
            raise HTTPException(404, "Sovg'a topilmadi")
        found = c.execute(
            "SELECT 1 FROM gift_reactions WHERE gift_id=? AND user_id=? AND emoji=?",
            (gift_id, me["id"], data.emoji),
        ).fetchone()
        if found:
            c.execute(
                "DELETE FROM gift_reactions WHERE gift_id=? AND user_id=? AND emoji=?",
                (gift_id, me["id"], data.emoji),
            )
        else:
            c.execute("INSERT INTO gift_reactions VALUES(?,?,?)", (gift_id, me["id"], data.emoji))
        c.commit()
    return {"ok": True}
