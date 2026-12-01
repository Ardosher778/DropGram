from contextlib import closing
import time
from typing import Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

import server

router = APIRouter()
REACTIONS = {"👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🎉"}

with closing(server.db()) as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS message_reactions(
      message_id INTEGER NOT NULL, user_id INTEGER NOT NULL, emoji TEXT NOT NULL,
      created_at INTEGER NOT NULL, PRIMARY KEY(message_id,user_id,emoji));
    CREATE TABLE IF NOT EXISTS archived_chats(
      user_id INTEGER NOT NULL, other_user_id INTEGER NOT NULL, archived_at INTEGER NOT NULL,
      PRIMARY KEY(user_id,other_user_id));
    CREATE TABLE IF NOT EXISTS stories(
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '',
      media_url TEXT, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS story_views(
      story_id INTEGER NOT NULL, viewer_id INTEGER NOT NULL, viewed_at INTEGER NOT NULL,
      PRIMARY KEY(story_id,viewer_id));
    CREATE INDEX IF NOT EXISTS idx_stories_expiry ON stories(expires_at);
    """)
    c.commit()


class ReactionIn(BaseModel):
    emoji: str

class StoryIn(BaseModel):
    text: str = ""
    media_url: Optional[str] = None
    hours: int = 24


def reaction_list(c, message_id: int):
    rows = c.execute("""SELECT r.emoji,u.id,u.first_name,u.last_name,u.username,u.avatar_url,u.status
      FROM message_reactions r JOIN users u ON u.id=r.user_id
      WHERE r.message_id=? ORDER BY r.created_at""", (message_id,)).fetchall()
    result = {}
    for r in rows:
        item = result.setdefault(r["emoji"], {"emoji": r["emoji"], "count": 0, "users": []})
        item["count"] += 1
        item["users"].append({"id":r["id"],"first_name":r["first_name"],"last_name":r["last_name"],"username":r["username"],"avatar_url":r["avatar_url"],"status":r["status"]})
    return list(result.values())


@router.post("/messages/{message_id}/reactions")
def toggle_reaction(message_id: int, data: ReactionIn, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    if data.emoji not in REACTIONS:
        raise HTTPException(400, "Bu reaksiya qo'llab-quvvatlanmaydi")
    with closing(server.db()) as c:
        msg = c.execute("SELECT sender_id,receiver_id FROM messages WHERE id=?", (message_id,)).fetchone()
        if not msg or me["id"] not in (msg["sender_id"], msg["receiver_id"]):
            raise HTTPException(404, "Xabar topilmadi")
        found = c.execute("SELECT 1 FROM message_reactions WHERE message_id=? AND user_id=? AND emoji=?", (message_id,me["id"],data.emoji)).fetchone()
        if found:
            c.execute("DELETE FROM message_reactions WHERE message_id=? AND user_id=? AND emoji=?", (message_id,me["id"],data.emoji))
            added = False
        else:
            c.execute("INSERT INTO message_reactions VALUES(?,?,?,?)", (message_id,me["id"],data.emoji,int(time.time())))
            added = True
        c.commit()
        reactions = reaction_list(c, message_id)
    return {"added":added,"reactions":reactions}


@router.get("/messages/{message_id}/reactions")
def get_reactions(message_id: int, authorization: Optional[str] = Header(None)):
    me = server.me_from_header(authorization)
    with closing(server.db()) as c:
        msg=c.execute("SELECT sender_id,receiver_id FROM messages WHERE id=?",(message_id,)).fetchone()
        if not msg or me["id"] not in (msg["sender_id"],msg["receiver_id"]): raise HTTPException(404,"Xabar topilmadi")
        return {"reactions":reaction_list(c,message_id)}


@router.get("/chats/archived")
def archived_chats(authorization: Optional[str] = Header(None)):
    me=server.me_from_header(authorization)
    with closing(server.db()) as c:
        ids=[r[0] for r in c.execute("SELECT other_user_id FROM archived_chats WHERE user_id=? ORDER BY archived_at DESC",(me["id"],)).fetchall()]
    return {"user_ids":ids}


@router.post("/chats/{other_user_id}/archive")
def archive_chat(other_user_id: int, authorization: Optional[str] = Header(None)):
    me=server.me_from_header(authorization)
    if other_user_id==me["id"]: raise HTTPException(400,"Chat noto'g'ri")
    with closing(server.db()) as c:
        if not c.execute("SELECT 1 FROM users WHERE id=?",(other_user_id,)).fetchone(): raise HTTPException(404,"Foydalanuvchi topilmadi")
        c.execute("INSERT OR REPLACE INTO archived_chats VALUES(?,?,?)",(me["id"],other_user_id,int(time.time()))); c.commit()
    return {"ok":True}


@router.delete("/chats/{other_user_id}/archive")
def unarchive_chat(other_user_id: int, authorization: Optional[str] = Header(None)):
    me=server.me_from_header(authorization)
    with closing(server.db()) as c:
        c.execute("DELETE FROM archived_chats WHERE user_id=? AND other_user_id=?",(me["id"],other_user_id)); c.commit()
    return {"ok":True}


@router.post("/stories")
def create_story(data: StoryIn, authorization: Optional[str] = Header(None)):
    me=server.me_from_header(authorization)
    text=data.text.strip()
    if not text and not data.media_url: raise HTTPException(400,"Hikoyaga matn yoki media qo'shing")
    if len(text)>1000: raise HTTPException(400,"Hikoya matni juda uzun")
    if data.hours not in (6,12,24,48): raise HTTPException(400,"Hikoya muddati 6, 12, 24 yoki 48 soat bo'lishi mumkin")
    if data.media_url and not data.media_url.startswith("/media/"): raise HTTPException(400,"Avval media yuklang")
    now=int(time.time())
    with closing(server.db()) as c:
        cur=c.execute("INSERT INTO stories(user_id,text,media_url,created_at,expires_at) VALUES(?,?,?,?,?)",(me["id"],text,data.media_url,now,now+data.hours*3600)); c.commit()
    return {"story":{"id":cur.lastrowid,"user":server.public(me),"text":text,"media_url":data.media_url,"created_at":now,"expires_at":now+data.hours*3600,"views":0,"viewed":False}}


@router.get("/stories")
def list_stories(authorization: Optional[str] = Header(None)):
    me=server.me_from_header(authorization); now=int(time.time())
    with closing(server.db()) as c:
        rows=c.execute("""SELECT s.*,u.id AS uid,u.first_name,u.last_name,u.username,u.avatar_url,u.status,
          (SELECT COUNT(*) FROM story_views v WHERE v.story_id=s.id) AS views,
          EXISTS(SELECT 1 FROM story_views v WHERE v.story_id=s.id AND v.viewer_id=?) AS viewed
          FROM stories s JOIN users u ON u.id=s.user_id WHERE s.expires_at>? ORDER BY s.created_at DESC LIMIT 200""",(me["id"],now)).fetchall()
    stories=[{"id":r["id"],"user":{"id":r["uid"],"first_name":r["first_name"],"last_name":r["last_name"],"username":r["username"],"avatar_url":r["avatar_url"],"status":r["status"]},"text":r["text"],"media_url":r["media_url"],"created_at":r["created_at"],"expires_at":r["expires_at"],"views":r["views"],"viewed":bool(r["viewed"])} for r in rows]
    return {"stories":stories}


@router.post("/stories/{story_id}/view")
def view_story(story_id: int, authorization: Optional[str] = Header(None)):
    me=server.me_from_header(authorization); now=int(time.time())
    with closing(server.db()) as c:
        story=c.execute("SELECT * FROM stories WHERE id=? AND expires_at>?",(story_id,now)).fetchone()
        if not story: raise HTTPException(404,"Hikoya topilmadi yoki muddati o'tgan")
        if story["user_id"]!=me["id"]: c.execute("INSERT OR IGNORE INTO story_views VALUES(?,?,?)",(story_id,me["id"],now)); c.commit()
        views=c.execute("SELECT COUNT(*) FROM story_views WHERE story_id=?",(story_id,)).fetchone()[0]
    return {"ok":True,"views":views}
