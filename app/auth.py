import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .db import User, database

secret = os.environ["JWT_SECRET"]
if len(secret) < 32:
    raise RuntimeError("JWT_SECRET needs at least 32 characters")
router = APIRouter(prefix="/api/auth", tags=["Accounts"])
bearer = HTTPBearer(auto_error=False)

class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8,max_length=128)

def digest(password, salt):
    return hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=2**15,r=8,p=1,maxmem=64*1024*1024).hex()

def hash_password(password):
    salt = secrets.token_hex(16)
    return salt + "$" + digest(password,salt)

def token(user):
    expiry = datetime.now(timezone.utc) + timedelta(hours=2)
    return {"access_token":jwt.encode({"sub":str(user.id),"exp":expiry},secret,algorithm="HS256"),"token_type":"bearer","role":user.role}

@router.post("/register",status_code=201)
def register(data: Credentials,db: Session=Depends(database)):
    user = User(email=str(data.email).lower(),password_hash=hash_password(data.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,"Email already registered")
    return token(user)

@router.post("/login")
def login(data: Credentials,db: Session=Depends(database)):
    user = db.scalar(select(User).where(User.email==str(data.email).lower()))
    salt, expected = user.password_hash.split("$") if user else ("00"*16,"")
    if not hmac.compare_digest(digest(data.password,salt),expected) or not user:
        raise HTTPException(401,"Incorrect email or password")
    return token(user)

def customer(auth: HTTPAuthorizationCredentials=Depends(bearer),db: Session=Depends(database)):
    try:
        user_id = int(jwt.decode(auth.credentials if auth else "",secret,algorithms=["HS256"],options={"require":["sub","exp"]})["sub"])
    except (jwt.InvalidTokenError,ValueError):
        raise HTTPException(401,"Please sign in")
    user = db.get(User,user_id)
    if not user:
        raise HTTPException(401,"Please sign in")
    return user

def admin(user: User=Depends(customer)):
    if user.role != "admin":
        raise HTTPException(403,"Administrator access required")
    return user
