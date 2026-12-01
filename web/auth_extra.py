from contextlib import closing
import hashlib
import re
import secrets
from typing import Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

import server

router = APIRouter(tags=["authentication"])

with closing(server.db()) as c:
    cols={r['name'] for r in c.execute('PRAGMA table_info(users)')}
    if 'password_hash' not in cols:
        c.execute('ALTER TABLE users ADD COLUMN password_hash TEXT')
    c.commit()

class RegisterIn(BaseModel):
    phone: str
    first_name: str
    last_name: str
    username: str
    password: str

class LoginIn(BaseModel):
    username: str
    password: str

def hash_password(password: str, salt: str) -> str:
    return hashlib.sha256((salt+password).encode()).hexdigest()

def make_password(password: str) -> str:
    salt=secrets.token_hex(16)
    return f'{salt}${hash_password(password,salt)}'

def check_password(password: str, encoded: Optional[str]) -> bool:
    if not encoded or '$' not in encoded:
        return False
    salt,digest=encoded.split('$',1)
    return secrets.compare_digest(hash_password(password,salt),digest)

@router.post('/auth/register')
def auth_register(data: RegisterIn):
    phone=server.clean_phone(data.phone)
    username=data.username.strip().lstrip('@').lower()
    first=data.first_name.strip(); last=data.last_name.strip()
    if not first or not last: raise HTTPException(400,'Ism va familya kerak')
    if not re.fullmatch(r'[a-z0-9_]{4,20}',username): raise HTTPException(400,"Username 4-20 ta lotin harf, raqam yoki _ bo'lsin")
    if len(data.password)<6 or len(data.password)>128: raise HTTPException(400,'Parol kamida 6 belgidan iborat bo‘lsin')
    with closing(server.db()) as c:
        if c.execute('SELECT 1 FROM users WHERE phone=?',(phone,)).fetchone(): raise HTTPException(409,'Bu telefon raqami band')
        if c.execute('SELECT 1 FROM users WHERE username=?',(username,)).fetchone(): raise HTTPException(409,'Bu username band')
        token=secrets.token_hex(32); password_hash=make_password(data.password)
        c.execute('INSERT INTO users(phone,first_name,last_name,username,token,password_hash) VALUES(?,?,?,?,?,?)',(phone,first,last,username,token,password_hash)); c.commit()
        row=c.execute('SELECT * FROM users WHERE phone=?',(phone,)).fetchone()
    return {'user':server.private(row)}

@router.post('/auth/login')
def auth_login(data: LoginIn):
    username=data.username.strip().lstrip('@').lower()
    with closing(server.db()) as c:
        row=c.execute('SELECT * FROM users WHERE username=?',(username,)).fetchone()
    if not row: raise HTTPException(404,'Username topilmadi')
    if not check_password(data.password,row['password_hash'] if 'password_hash' in row.keys() else None): raise HTTPException(401,"Username yoki parol noto'g'ri")
    return {'user':server.private(row)}
