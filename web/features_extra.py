from contextlib import closing
import time
from typing import Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

import server

router = APIRouter(tags=["DropGram extra features"])

with closing(server.db()) as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS pinned_messages(
      owner_id INTEGER NOT NULL,
      chat_id INTEGER NOT NULL,
      message_id INTEGER NOT NULL,
      pinned_at INTEGER NOT NULL,
      PRIMARY KEY(owner_id,chat_id,message_id)
    );
    CREATE TABLE IF NOT EXISTS muted_chats(
      user_id INTEGER NOT NULL,
      chat_id INTEGER NOT NULL,
      muted_until INTEGER NOT NULL,
      PRIMARY KEY(user_id,chat_id)
    );
    CREATE TABLE IF NOT EXISTS user_preferences(
      user_id INTEGER PRIMARY KEY,
      language TEXT NOT NULL DEFAULT 'uz',
      theme TEXT NOT NULL DEFAULT 'light',
      private_memory INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS polls(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER NOT NOT NULL,
      creator_id INTEGER NOT NULL,
      question TEXT NOT NULL,
      options TEXT NOT NULL,
      quiz INTEGER NOT NULL DEFAULT 0,
      correct_option INTEGER NOT NULL DEFAULT -1,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS poll_votes(
      poll_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      option_index INTEGER NOT NULL,
      PRIMARY KEY(poll_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS invite_links(
      code TEXT PRIMARY KEY,
      chat_id INTEGER NOT NULL,
      creator_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS premium_users(
      user_id INTEGER PRIMARY KEY,
      stars INTEGER NOT NULL DEFAULT 0,
      premium INTEGER NOT NULL DEFAULT 0,
      verified INTEGER NOT NULL DEFAULT 0
    );
    """)
    c.commit()


class PreferenceIn(BaseModel):
    language: Optional[str] = None
    theme: Optional[str] = None
    private_memory: Optional[bool] = None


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


@router.get("/extra/state")
def extra_state(authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    now = int(time.time())
    with closing(server.db()) as c:
        pref = c.execute("SELECT * FROM user_preferences WHERE user_id=?", (me["id"],)).fetchone()
        premium = c.execute("SELECT * FROM premium_users WHERE user_id=?", (me["id"],)).fetchone()
        muted = c.execute("SELECT chat_id,muted_until FROM muted_chats WHERE user_id=? AND muted_until>?", (me["id"], now)).fetchall()
    return {
        "preferences": dict(pref) if pref else {"language":"uz","theme":"light","private_memory":1},
        "premium": dict(premium) if premium else {"stars":0,"premium":0,"verified":0},
        "muted_chat_ids": [r["chat_id"] for r in muted],
    }


@router.post("/extra/preferences")
def update_preferences(data: PreferenceIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    language = data.language if data.language in ("uz", "ru", "en") else "uz"
    theme = data.theme if data.theme in ("light", "dark", "auto") else "light"
    memory = 1 if data.private_memory is not False else 0
    with closing(server.db()) as c:
        c.execute("""
            INSERT INTO user_preferences(user_id,language,theme,private_memory)
            VALUES(?,?,?,?)
            ON CONFLICT(user_id) DO UPDATE SET language=excluded.language,theme=excluded.theme,private_memory=excluded.private_memory
        "", (me["id"], language, theme, memory))
        c.commit()
    return {"language":language,"theme":theme,"private_memory":bool(memory)}


@router.post("/extra/pin/{chat_id}/{message_id}")
def pin_message(chat_id: int, message_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        msg = c.execute("SELECT * FROM messages WHERE id=? AND (sender_id=? OR receiver_id=?)", (message_id, me["id"], me["id"])).fetchone()
        if not msg:
            raise HTTPException(404, "Xabar topilmadi")
        c.execute("INSERT OR IGNORE INTO pinned_messages VALUES(?,?,?,?)", (me["id"], chat_id, message_id, int(time.time())))
        c.commit()
    return {"ok": True}


@router.delete("/extra/pin/{chat_id}/{message_id}")
def unpin_message(chat_id: int, message_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        c.execute("DELETE FROM pinned_messages WHERE owner_id=? AND chat_id=? AND message_id=?", (me["id"], chat_id, message_id))
        c.commit()
    return {"ok": True}


@router.post("/extra/mute/{chat_id}")
def mute_chat(chat_id: int, data: MuteIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    hours = max(1, min(data.hours, 24 * 365))
    until = int(time.time()) + hours * 3600
    with closing(server.db()) as c:
        c.execute("INSERT OR REPLACE INTO muted_chats VALUES(?,?,?)", (me["id"], chat_id, until))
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
    options = [x.strip() for x in data.options if x.strip()]
    if not question or len(options) < 2 or len(options) > 10:
        raise HTTPException(400, "Savol va 2-10 ta javob variantlari kerak")
    import json
    with closing(server.db()) as c:
        cur = c.execute("INSERT INTO polls(chat_id,creator_id,question,options,quiz,correct_option,created_at) VALUES(?,?,?,?,?,?,?)",
                        (data.chat_id, me["id"], question, json.dumps(options, ensure_ascii=False), int(data.quiz), data.correct_option, int(time.time())))
        c.commit()
    return {"id": cur.lastrowid, "question": question, "options": options}


@router.post("/extra/polls/{poll_id}/vote")
def vote_poll(poll_id: int, data: VoteIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    import json
    with closing(server.db()) as c:
        poll = c.execute("SELECT * FROM polls WHERE id=?", (poll_id,)).fetchone()
        if not poll:
            raise HTTPException(404, "So'rovnoma topilmadi")
        options = json.loads(poll["options"])
        if data.option_index < 0 or data.option_index >= len(options):
            raise HTTPException(400, "Noto'g'ri variant")
        c.execute("INSERT OR REPLACE INTO poll_votes VALUES(?,?,?)", (poll_id, me["id"], data.option_index))
        c.commit()
    return {"ok": True}


@router.post("/extra/invite/{chat_id}")
def create_invite(chat_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    import secrets
    code = secrets.token_urlsafe(18)
    with closing(server.db()) as c:
        c.execute("INSERT INTO invite_links VALUES(?,?,?,?)", (code, chat_id, me["id"], int(time.time())))
        c.commit()
    return {"url": f"#invite={code}", "code": code}
