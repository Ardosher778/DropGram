from contextlib import closing
import hashlib
import re
import secrets
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import server

router = APIRouter(tags=["Username authentication"])

with closing(server.db()) as c:
    columns = {row["name"] for row in c.execute("PRAGMA table_info(users)")}
    if "password_hash" not in columns:
        c.execute("ALTER TABLE users ADD COLUMN password_hash TEXT")
    c.commit()


class AuthIn(BaseModel):
    username: str
    password: str


def hash_password(password: str, salt: str) -> str:
    return hashlib.sha256((salt + password).encode("utf-8")).hexdigest()


def make_password(password: str) -> str:
    salt = secrets.token_hex(16)
    return f"{salt}${hash_password(password, salt)}"


def check_password(password: str, encoded: Optional[str]) -> bool:
    if not encoded or "$" not in encoded:
        return False
    salt, digest = encoded.split("$", 1)
    return secrets.compare_digest(hash_password(password, salt), digest)


@router.post("/auth/register")
def register(data: AuthIn):
    username = data.username.strip().lstrip("@").lower()
    if not re.fullmatch(r"[a-z0-9_]{4,20}", username):
        raise HTTPException(400, "Username 4-20 ta lotin harf, raqam yoki _ bo‘lsin")
    if len(data.password) < 6 or len(data.password) > 128:
        raise HTTPException(400, "Parol kamida 6 belgidan iborat bo‘lsin")

    password_hash = make_password(data.password)
    token = secrets.token_hex(32)
    internal_phone = "dg-" + secrets.token_hex(12)
    with closing(server.db()) as c:
        if c.execute("SELECT 1 FROM users WHERE username=?", (username,)).fetchone():
            raise HTTPException(409, "Bu username band")
        try:
            # username is the account's required unique identifier. Do not insert an empty value here.
            c.execute(
                """INSERT INTO users(phone, first_name, last_name, username, token, password_hash)
                   VALUES(?,?,?,?,?,?)""",
                (internal_phone, username, "", username, token, password_hash),
            )
            c.commit()
        except Exception:
            c.rollback()
            raise
        row = c.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
    return {"user": server.private(row)}


@router.post("/auth/login")
def login(data: AuthIn):
    username = data.username.strip().lstrip("@").lower()
    with closing(server.db()) as c:
        row = c.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
    if not row:
        raise HTTPException(404, "Username topilmadi")
    encoded = row["password_hash"] if "password_hash" in row.keys() else None
    if not check_password(data.password, encoded):
        raise HTTPException(401, "Username yoki parol noto‘g‘ri")
    return {"user": server.private(row)}
