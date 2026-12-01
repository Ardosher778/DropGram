import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Header, HTTPException, UploadFile, File
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

DB_FILE = os.getenv("DATABASE_PATH", "messenger.db")
MEDIA_DIR = Path(os.getenv("MEDIA_DIR", "uploads"))
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD = 20 * 1024 * 1024
app = FastAPI(title="DropGram API")
app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")
sockets: dict = {}  # user_id -> set(WebSocket); single-process prototype only


def db():
    c = sqlite3.connect(DB_FILE)
    c.row_factory = sqlite3.Row
    return c


def ensure_column(c, table: str, column: str, declaration: str):
    columns = {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}
    if column not in columns:
        c.execute(f"ALTER TABLE {table} ADD COLUMN {column} {declaration}")


with closing(db()) as _c:
    _c.executescript("""
    CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY AUTOINCREMENT, phone TEXT UNIQUE NOT NULL,
        first_name TEXT NOT NULL, last_name TEXT NOT NULL,
        username TEXT UNIQUE NOT NULL, token TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS messages(
        id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id INTEGER NOT NULL,
        receiver_id INTEGER NOT NULL, text TEXT NOT NULL, ts INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_msg_pair ON messages(sender_id, receiver_id);
    CREATE TABLE IF NOT EXISTS groups(
        id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('group','channel')),
        owner_id INTEGER NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS group_members(
        group_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
        role TEXT NOT NULL DEFAULT 'member', joined_at INTEGER NOT NULL,
        PRIMARY KEY(group_id,user_id));
    CREATE TABLE IF NOT EXISTS group_messages(
        id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL,
        sender_id INTEGER NOT NULL, text TEXT NOT NULL, media_url TEXT,
        ts INTEGER NOT NULL, edited_at INTEGER, deleted INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS blocks(
        blocker_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL, PRIMARY KEY(blocker_id,blocked_id));
    CREATE TABLE IF NOT EXISTS reports(
        id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id INTEGER NOT NULL,
        target_user_id INTEGER NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS push_tokens(
        user_id INTEGER NOT NULL, token TEXT NOT NULL, platform TEXT NOT NULL DEFAULT 'android',
        PRIMARY KEY(user_id,token));
    """)
    ensure_column(_c, "users", "avatar_url", "TEXT")
    ensure_column(_c, "users", "status", "TEXT NOT NULL DEFAULT ''")
    ensure_column(_c, "users", "is_private", "INTEGER NOT NULL DEFAULT 0")
    ensure_column(_c, "messages", "media_url", "TEXT")
    ensure_column(_c, "messages", "read_at", "INTEGER")
    ensure_column(_c, "messages", "edited_at", "INTEGER")
    ensure_column(_c, "messages", "deleted", "INTEGER NOT NULL DEFAULT 0")
    _c.commit()


def clean_phone(p: str) -> str:
    p = re.sub(r"\D", "", p or "")
    if len(p) < 7 or len(p) > 15:
        raise HTTPException(400, "Telefon raqam noto'g'ri")
    return p


def public(u) -> dict:
    return {"id": u["id"], "first_name": u["first_name"], "last_name": u["last_name"],
            "username": u["username"], "avatar_url": u["avatar_url"], "status": u["status"]}


def private(u) -> dict:
    d = public(u)
    d.update(phone=u["phone"], token=u["token"], is_private=bool(u["is_private"]))
    return d


def msg_json(m) -> dict:
    return {"id": m["id"], "sender_id": m["sender_id"], "receiver_id": m["receiver_id"],
            "text": "Xabar o'chirildi" if m["deleted"] else m["text"],
            "media_url": m["media_url"], "ts": m["ts"], "read_at": m["read_at"],
            "edited_at": m["edited_at"], "deleted": bool(m["deleted"])}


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


def blocked(c, a: int, b: int) -> bool:
    return c.execute("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)", (a,b,b,a)).fetchone() is not None


class PhoneIn(BaseModel):
    phone: str

class RegisterIn(BaseModel):
    phone: str
    first_name: str
    last_name: str
    username: str

class SendIn(BaseModel):
    to: int
    text: str = ""
    media_url: Optional[str] = None

class GroupIn(BaseModel):
    title: str
    kind: str = "group"

class GroupSendIn(BaseModel):
    text: str = ""
    media_url: Optional[str] = None

class ProfileIn(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    status: Optional[str] = None
    is_private: Optional[bool] = None
    avatar_url: Optional[str] = None

class ReportIn(BaseModel):
    user_id: int
    reason: str

class PushTokenIn(BaseModel):
    token: str
    platform: str = "android"


@app.post("/check")
def check(data: PhoneIn):
    phone = clean_phone(data.phone)
    with closing(db()) as c:
        r = c.execute("SELECT * FROM users WHERE phone=?", (phone,)).fetchone()
    # Prototype login is intentionally SMS-free; phone numbers are identifiers, not verified ownership.
    if r:
        return {"exists": True, "user": private(r)}
    return {"exists": False}


@app.post("/register")
def register(data: RegisterIn):
    phone = clean_phone(data.phone)
    username = data.username.strip().lstrip("@").lower()
    first, last = data.first_name.strip(), data.last_name.strip()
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
        c.execute("INSERT INTO users(phone,first_name,last_name,username,token) VALUES(?,?,?,?,?)", (phone,first,last,username,token))
        c.commit()
        r = c.execute("SELECT * FROM users WHERE phone=?", (phone,)).fetchone()
    return {"user": private(r)}


@app.get("/search")
def search(q: str = "", authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    q = q.strip().lstrip("@").lower()
    if not q:
        return {"users": []}
    like, digits = f"%{q}%", re.sub(r"\D", "", q)
    with closing(db()) as c:
        rows = c.execute("""SELECT * FROM users WHERE id != ? AND
            (lower(username) LIKE ? OR lower(first_name) LIKE ? OR lower(last_name) LIKE ? OR (? != '' AND phone LIKE ?))
            ORDER BY username LIMIT 30""", (me["id"],like,like,like,digits,digits+"%")).fetchall()
        rows = [r for r in rows if not blocked(c, me["id"], r["id"]) and (not r["is_private"] or c.execute("SELECT 1 FROM messages WHERE (sender_id=? AND receiver_id=?) OR (sender_id=? AND receiver_id=?) LIMIT 1", (me["id"],r["id"],r["id"],me["id"])).fetchone())]
    return {"users": [public(r) for r in rows]}


@app.get("/chats")
def chats(authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    mid = me["id"]
    with closing(db()) as c:
        rows = c.execute("""SELECT u.*,m.text AS last_text,m.media_url AS last_media,m.ts AS last_ts,m.sender_id AS last_sender
            FROM users u JOIN messages m ON m.id=(SELECT id FROM messages WHERE
            (sender_id=? AND receiver_id=u.id) OR (sender_id=u.id AND receiver_id=?) ORDER BY id DESC LIMIT 1)
            WHERE u.id != ? ORDER BY m.id DESC""", (mid,mid,mid)).fetchall()
    return {"chats": [{"user":public(r),"text":r["last_text"] or "📎 Media","media_url":r["last_media"],"ts":r["last_ts"],"mine":r["last_sender"]==mid} for r in rows]}


@app.get("/messages/{other_id}")
def messages(other_id: int, authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    with closing(db()) as c:
        if blocked(c, me["id"], other_id):
            raise HTTPException(403, "Bu foydalanuvchi bilan chat cheklangan")
        rows = c.execute("""SELECT * FROM (SELECT * FROM messages WHERE
            (sender_id=? AND receiver_id=?) OR (sender_id=? AND receiver_id=?) ORDER BY id DESC LIMIT 500) ORDER BY id""",
            (me["id"],other_id,other_id,me["id"])).fetchall()
    return {"messages":[msg_json(r) for r in rows]}


@app.post("/send")
async def send(data: SendIn, authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    text = data.text.strip()
    if not text and not data.media_url:
        raise HTTPException(400, "Xabar bo'sh")
    if len(text) > 4000:
        raise HTTPException(400, "Xabar juda uzun")
    with closing(db()) as c:
        if not c.execute("SELECT 1 FROM users WHERE id=?", (data.to,)).fetchone():
            raise HTTPException(404, "Foydalanuvchi topilmadi")
        if blocked(c, me["id"], data.to):
            raise HTTPException(403, "Xabar yuborib bo'lmaydi")
        cur = c.execute("INSERT INTO messages(sender_id,receiver_id,text,media_url,ts) VALUES(?,?,?,?,?)", (me["id"],data.to,text,data.media_url,int(time.time())))
        c.commit()
        row = c.execute("SELECT * FROM messages WHERE id=?", (cur.lastrowid,)).fetchone()
    msg = msg_json(row)
    await push([me["id"],data.to], {"type":"msg","message":msg})
    return {"message":msg}


@app.post("/messages/{message_id}/read")
async def mark_read(message_id: int, authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    now = int(time.time())
    with closing(db()) as c:
        row = c.execute("SELECT * FROM messages WHERE id=? AND receiver_id=?", (message_id,me["id"])).fetchone()
        if not row:
            raise HTTPException(404,"Xabar topilmadi")
        c.execute("UPDATE messages SET read_at=COALESCE(read_at,?) WHERE id=?",(now,message_id)); c.commit()
    await push([row["sender_id"]], {"type":"read","message_id":message_id,"read_at":now})
    return {"ok":True,"read_at":now}


@app.patch("/messages/{message_id}")
async def edit_message(message_id: int, data: GroupSendIn, authorization: Optional[str] = Header(None)):
    me = me_from_header(authorization)
    text = data.text.strip()
    if not text or len(text)>4000:
        raise HTTPException(400,"Matn 1-4000 belgi bo'lishi kerak")
    with closing(db()) as c:
        row=c.execute("SELECT * FROM messages WHERE id=? AND sender_id=?",(message_id,me["id"])).fetchone()
        if not row: raise HTTPException(404,"Xabar topilmadi yoki sizniki emas")
        c.execute("UPDATE messages SET text=?,edited_at=? WHERE id=?",(text,int(time.time()),message_id)); c.commit()
        updated=c.execute("SELECT * FROM messages WHERE id=?",(message_id,)).fetchone()
    msg=msg_json(updated); await push([row["sender_id"],row["receiver_id"]],{"type":"msg_edit","message":msg})
    return {"message":msg}


@app.delete("/messages/{message_id}")
async def delete_message(message_id: int, authorization: Optional[str] = Header(None)):
    me=me_from_header(authorization)
    with closing(db()) as c:
        row=c.execute("SELECT * FROM messages WHERE id=? AND sender_id=?",(message_id,me["id"])).fetchone()
        if not row: raise HTTPException(404,"Xabar topilmadi yoki sizniki emas")
        c.execute("UPDATE messages SET text='',media_url=NULL,deleted=1 WHERE id=?",(message_id,)); c.commit()
    await push([row["sender_id"],row["receiver_id"]],{"type":"msg_delete","message_id":message_id})
    return {"ok":True}


@app.post("/messages/{message_id}/forward/{to_user_id}")
async def forward_message(message_id:int,to_user_id:int,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    with closing(db()) as c:
        original=c.execute("SELECT * FROM messages WHERE id=?",(message_id,)).fetchone()
        if not original or original["deleted"]: raise HTTPException(404,"Xabar topilmadi")
        if not c.execute("SELECT 1 FROM users WHERE id=?",(to_user_id,)).fetchone(): raise HTTPException(404,"Foydalanuvchi topilmadi")
        if blocked(c,me["id"],to_user_id): raise HTTPException(403,"Xabar yuborib bo'lmaydi")
        cur=c.execute("INSERT INTO messages(sender_id,receiver_id,text,media_url,ts) VALUES(?,?,?,?,?)",(me["id"],to_user_id,original["text"],original["media_url"],int(time.time())))
        c.commit(); row=c.execute("SELECT * FROM messages WHERE id=?",(cur.lastrowid,)).fetchone()
    msg=msg_json(row); await push([me["id"],to_user_id],{"type":"msg","message":msg}); return {"message":msg}


@app.post("/upload")
async def upload(file: UploadFile = File(...), authorization: Optional[str] = Header(None)):
    me_from_header(authorization)
    allowed={"image/jpeg","image/png","image/webp","video/mp4","audio/mpeg","audio/ogg","audio/mp4","application/pdf","application/octet-stream"}
    if file.content_type not in allowed: raise HTTPException(415,"Bu fayl turi qo'llab-quvvatlanmaydi")
    data=await file.read(MAX_UPLOAD+1)
    if not data or len(data)>MAX_UPLOAD: raise HTTPException(413,"Fayl bo'sh yoki 20 MB dan katta")
    ext=Path(file.filename or "file").suffix.lower()[:10]
    name=f"{secrets.token_urlsafe(24)}{ext}"
    (MEDIA_DIR/name).write_bytes(data)
    return {"url":f"/media/{name}","name":file.filename or name,"size":len(data),"content_type":file.content_type}


@app.patch("/profile")
def update_profile(data:ProfileIn,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    changes={k:v for k,v in data.model_dump(exclude_unset=True).items() if v is not None}
    if "first_name" in changes and not changes["first_name"].strip(): raise HTTPException(400,"Ism bo'sh bo'lmasin")
    if "last_name" in changes and not changes["last_name"].strip(): raise HTTPException(400,"Familya bo'sh bo'lmasin")
    if "status" in changes and len(changes["status"])>140: raise HTTPException(400,"Status 140 belgidan oshmasin")
    if "avatar_url" in changes and not changes["avatar_url"].startswith("/media/"): raise HTTPException(400,"Avval rasm yuklang")
    fields={"first_name":"first_name","last_name":"last_name","status":"status","is_private":"is_private","avatar_url":"avatar_url"}
    with closing(db()) as c:
        for k,v in changes.items(): c.execute(f"UPDATE users SET {fields[k]}=? WHERE id=?",(int(v) if k=="is_private" else v,me["id"]))
        c.commit(); row=c.execute("SELECT * FROM users WHERE id=?",(me["id"],)).fetchone()
    return {"user":private(row)}


@app.post("/blocks/{user_id}")
def block_user(user_id:int,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    if user_id==me["id"]: raise HTTPException(400,"O'zingizni bloklay olmaysiz")
    with closing(db()) as c:
        if not c.execute("SELECT 1 FROM users WHERE id=?",(user_id,)).fetchone(): raise HTTPException(404,"Foydalanuvchi topilmadi")
        c.execute("INSERT OR IGNORE INTO blocks VALUES(?,?,?)",(me["id"],user_id,int(time.time()))); c.commit()
    return {"ok":True}


@app.delete("/blocks/{user_id}")
def unblock_user(user_id:int,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    with closing(db()) as c: c.execute("DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?",(me["id"],user_id)); c.commit()
    return {"ok":True}


@app.post("/reports")
def report_user(data:ReportIn,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization); reason=data.reason.strip()
    if not reason or len(reason)>1000: raise HTTPException(400,"Shikoyat sababini yozing (1000 belgigacha)")
    if data.user_id==me["id"]: raise HTTPException(400,"O'zingizni shikoyat qila olmaysiz")
    with closing(db()) as c:
        if not c.execute("SELECT 1 FROM users WHERE id=?",(data.user_id,)).fetchone(): raise HTTPException(404,"Foydalanuvchi topilmadi")
        c.execute("INSERT INTO reports(reporter_id,target_user_id,reason,created_at) VALUES(?,?,?,?)",(me["id"],data.user_id,reason,int(time.time()))); c.commit()
    return {"ok":True}


@app.post("/push-token")
def save_push_token(data:PushTokenIn,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    if not data.token.strip() or len(data.token)>4096: raise HTTPException(400,"Push token noto'g'ri")
    with closing(db()) as c: c.execute("INSERT OR REPLACE INTO push_tokens VALUES(?,?,?)",(me["id"],data.token.strip(),data.platform[:20])); c.commit()
    # FCM delivery requires Firebase Admin credentials; token registration alone does not send notifications.
    return {"ok":True,"delivery_configured":bool(os.getenv("FIREBASE_CREDENTIALS"))}


@app.post("/groups")
def create_group(data:GroupIn,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization); title=data.title.strip()
    if not title or len(title)>80 or data.kind not in ("group","channel"): raise HTTPException(400,"Nomi (1-80 belgi) yoki turi noto'g'ri")
    with closing(db()) as c:
        cur=c.execute("INSERT INTO groups(title,kind,owner_id,created_at) VALUES(?,?,?,?)",(title,data.kind,me["id"],int(time.time())))
        gid=cur.lastrowid; c.execute("INSERT INTO group_members VALUES(?,?,?,?)",(gid,me["id"],"owner",int(time.time()))); c.commit()
    return {"id":gid,"title":title,"kind":data.kind,"role":"owner"}


@app.get("/groups")
def list_groups(authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    with closing(db()) as c:
        rows=c.execute("SELECT g.*,m.role FROM groups g JOIN group_members m ON m.group_id=g.id WHERE m.user_id=? ORDER BY g.id DESC",(me["id"],)).fetchall()
    return {"groups":[{"id":r["id"],"title":r["title"],"kind":r["kind"],"role":r["role"]} for r in rows]}


@app.post("/groups/{group_id}/join")
def join_group(group_id:int,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    with closing(db()) as c:
        g=c.execute("SELECT * FROM groups WHERE id=?",(group_id,)).fetchone()
        if not g: raise HTTPException(404,"Guruh topilmadi")
        if g["kind"]=="channel" and g["owner_id"]!=me["id"]: raise HTTPException(403,"Kanalga admin qo'shishi kerak")
        c.execute("INSERT OR IGNORE INTO group_members VALUES(?,?,?,?)",(group_id,me["id"],"member",int(time.time()))); c.commit()
    return {"ok":True}


@app.get("/groups/{group_id}/messages")
def group_messages(group_id:int,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization)
    with closing(db()) as c:
        if not c.execute("SELECT 1 FROM group_members WHERE group_id=? AND user_id=?",(group_id,me["id"])).fetchone(): raise HTTPException(403,"Bu chat a'zosi emassiz")
        rows=c.execute("SELECT * FROM group_messages WHERE group_id=? ORDER BY id DESC LIMIT 500",(group_id,)).fetchall()
    return {"messages":[{"id":r["id"],"group_id":r["group_id"],"sender_id":r["sender_id"],"text":r["text"],"media_url":r["media_url"],"ts":r["ts"],"edited_at":r["edited_at"],"deleted":bool(r["deleted"])} for r in reversed(rows)]}


@app.post("/groups/{group_id}/messages")
async def send_group_message(group_id:int,data:GroupSendIn,authorization:Optional[str]=Header(None)):
    me=me_from_header(authorization); text=data.text.strip()
    if not text and not data.media_url: raise HTTPException(400,"Xabar bo'sh")
    with closing(db()) as c:
        member=c.execute("SELECT role FROM group_members WHERE group_id=? AND user_id=?",(group_id,me["id"])).fetchone()
        if not member: raise HTTPException(403,"Bu chat a'zosi emassiz")
        g=c.execute("SELECT kind FROM groups WHERE id=?",(group_id,)).fetchone()
        if g["kind"]=="channel" and member["role"] not in ("owner","admin"): raise HTTPException(403,"Faqat admin yozishi mumkin")
        cur=c.execute("INSERT INTO group_messages(group_id,sender_id,text,media_url,ts) VALUES(?,?,?,?,?)",(group_id,me["id"],text,data.media_url,int(time.time())))
        c.commit(); row=c.execute("SELECT * FROM group_messages WHERE id=?",(cur.lastrowid,)).fetchone()
        ids=[r[0] for r in c.execute("SELECT user_id FROM group_members WHERE group_id=?",(group_id,)).fetchall()]
    result={"id":row["id"],"group_id":group_id,"sender_id":me["id"],"text":text,"media_url":data.media_url,"ts":row["ts"],"edited_at":None,"deleted":False}
    await push(ids,{"type":"group_msg","message":result}); return {"message":result}


@app.get("/")
def root():
    return {"ok":True,"name":"DropGram API"}
