import re
import secrets
import sqlite3
import time
from contextlib import closing
from typing import Optional

from fastapi import FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

DB_FILE = "messenger.db"
app = FastAPI()
sockets: dict = {}  # user_id -> set(WebSocket)   (bitta jarayon bilan ishlating)


def db():
    c = sqlite3.connect(DB_FILE)
    c.row_factory = sqlite3.Row
    return c


with closing(db()) as _c:
    _c.executescript(
        """
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT UNIQUE NOT NULL,
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            username TEXT UNIQUE NOT NULL,
            token TEXT UNIQUE NOT NULL
        );
        CREATE TABLE IF NOT EXISTS messages(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INTEGER NOT NULL,
            receiver_id INTEGER NOT NULL,
            text TEXT NOT NULL,
            ts INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_msg_pair ON messages(sender_id, receiver_id);
        """
    )
    _c.commit()


# ---------- yordamchilar ----------

def clean_phone(p: str) -> str:
    p = re.sub(r"\D", "", p or "")
    if len(p) < 7 or len(p) > 15:
        raise HTTPException(400, "Telefon raqam noto'g'ri")
    return p


def public(u) -> dict:
    return {"id": u["id"], "first_name": u["first_name"], "last_name": u["last_name"], "username": u["username"]}


def private(u) -> dict:
    d = public(u)
    d["phone"] = u["phone"]
    d["token"] = u["token"]
    return d


def msg_json(m) -> dict:
    return {"id": m["id"], "sender_id": m["sender_id"], "receiver_id": m["receiver_id"], "text": m["text"], "ts": m["ts"]}


def user_by_token(token: str):
    if not token:
        return None
    with closing(db()) as c:
        return c.execute("SELECT * FROM users WHERE token=?", (token,)).fetchone()


def me_from_header(authorization: Optional[str]):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Kirish kerak")
    u = user_by_token(authorization[7:])
    if not u:
        raise HTTPException(401, "Sessiya eskirgan, qayta kiring")
    return u


async def push(user_ids, payload: dict):
    for uid in set(user_ids):
        for ws in list(sockets.get(uid, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                sockets.get(uid, set()).discard(ws)


# ---------- kirish / ro'yxatdan o'tish ----------

class PhoneIn(BaseModel):
    phone: str


class RegisterIn(BaseModel):
    phone: str
    first_name: str
    last_name: str
    username: str


@app.post("/check")
def check(data: PhoneIn):
    phone = clean_phone(data.phone)
    with closing(db()) as c:
        r = c.execute("SELECT * FROM users WHERE phone=?", (phone,)).fetchone()
    if r:
        return {"exists": True, "user": private(r)}
    return {"exists": False}


@app.post("/register")
def register(data: RegisterIn):
    phone = clean_phone(data.phone)
    username = data.username.strip().lstrip("@").lower()
    first = data.first_name.strip()
    last = data.last_name.strip()
    if not first or not last:
        raise HTTPException(400, "Ism va familya kerak")
    if not re.fullmatch(r"[a-z0-9_]{4,20}", username):
        raise HTTPException(400, "Username 4-20 ta harf/raqam/_ bo'lsin")
    with closing(db()) as c:
        if c.execute("SELECT 1 FROM users WHERE phone=?", (phone,)).fetchone():
            raise HTTPException(409, "Bu raqam band")
        if c.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
            raise HTTPException(409, "Bu username band")
        token = secrets.token_hex(32)
        c.execute(
            "INSERT INTO users(phone, first_name, last_name, username, token) VALUES(?,?,?,?,?)",
            (phone, first, last, username, token),
        )
        c.commit()
        r = c.execute("SELECT * FROM users WHERE phone=?", (phone,)).fetchone()
    return {"user": private(r)}


# ---------- qidirish, chatlar, xabarlar ----------

@app.get("/search")
def search(q: str = "", authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    q = q.strip().lstrip("@").lower()
    if not q:
        return {"users": []}
    like = f"%{q}%"
    digits = re.sub(r"\D", "", q)
    with closing(db()) as c:
        rows = c.execute(
            """SELECT * FROM users
               WHERE id != ? AND (lower(username) LIKE ? OR lower(first_name) LIKE ?
                                  OR lower(last_name) LIKE ? OR (? != '' AND phone LIKE ?))
               ORDER BY username LIMIT 30""",
            (me["id"], like, like, like, digits, digits + "%"),
        ).fetchall()
    return {"users": [public(r) for r in rows]}


@app.get("/chats")
def chats(authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    mid = me["id"]
    with closing(db()) as c:
        rows = c.execute(
            """SELECT u.*, m.text AS last_text, m.ts AS last_ts, m.sender_id AS last_sender
               FROM users u
               JOIN messages m ON m.id = (
                   SELECT id FROM messages
                   WHERE (sender_id = ? AND receiver_id = u.id) OR (sender_id = u.id AND receiver_id = ?)
                   ORDER BY id DESC LIMIT 1)
               WHERE u.id != ?
               ORDER BY m.id DESC""",
            (mid, mid, mid),
        ).fetchall()
    return {
        "chats": [
            {"user": public(r), "text": r["last_text"], "ts": r["last_ts"], "mine": r["last_sender"] == mid}
            for r in rows
        ]
    }


@app.get("/messages/{other_id}")
def messages(other_id: int, authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    mid = me["id"]
    with closing(db()) as c:
        rows = c.execute(
            """SELECT * FROM (
                   SELECT * FROM messages
                   WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
                   ORDER BY id DESC LIMIT 500
               ) ORDER BY id""",
            (mid, other_id, other_id, mid),
        ).fetchall()
    return {"messages": [msg_json(r) for r in rows]}


class SendIn(BaseModel):
    to: int
    text: str


@app.post("/send")
async def send(data: SendIn, authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    text = data.text.strip()
    if not text:
        raise HTTPException(400, "Xabar bo'sh")
    if len(text) > 4000:
        raise HTTPException(400, "Xabar juda uzun")
    with closing(db()) as c:
        if not c.execute("SELECT 1 FROM users WHERE id=?", (data.to,)).fetchone():
            raise HTTPException(404, "Foydalanuvchi topilmadi")
        cur = c.execute(
            "INSERT INTO messages(sender_id, receiver_id, text, ts) VALUES(?,?,?,?)",
            (me["id"], data.to, text, int(time.time())),
        )
        c.commit()
        row = c.execute("SELECT * FROM messages WHERE id=?", (cur.lastrowid,)).fetchone()
    msg = msg_json(row)
    await push([me["id"], data.to], {"type": "msg", "message": msg})
    return {"message": msg}


# ---------- real vaqt ----------

@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket, token: str = ""):
    u = user_by_token(token)
    if not u:
        await ws.close(code=4401)
        return
    await ws.accept()
    sockets.setdefault(u["id"], set()).add(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        sockets.get(u["id"], set()).discard(ws)


@app.get("/")
def root():
    return {"ok": True}
