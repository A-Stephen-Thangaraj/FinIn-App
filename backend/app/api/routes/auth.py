from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.security.auth import verify_login, make_token, decode, load_user, current_user, audit

router = APIRouter(prefix="/auth", tags=["auth"])


class Login(BaseModel):
    email: str
    password: str


class Refresh(BaseModel):
    refresh_token: str


@router.post("/login")
def login(body: Login):
    user = verify_login(body.email, body.password)
    if not user:
        audit(body.email, "Login", "/auth/login", "Denied", "bad credentials")
        raise HTTPException(401, "Invalid email or password")
    audit(user["email"], "Login", "/auth/login")
    return {"access_token": make_token(user["id"]), "refresh_token": make_token(user["id"], "refresh"), "user": user}


@router.post("/refresh")
def refresh(body: Refresh):
    uid = decode(body.refresh_token, "refresh")
    if not uid or not load_user(uid):
        raise HTTPException(401, "Invalid refresh token")
    return {"access_token": make_token(uid)}


@router.post("/logout")
def logout(user=Depends(current_user)):
    audit(user["email"], "Logout", "/auth/logout")
    return {"ok": True}


@router.get("/me")
def me(user=Depends(current_user)):
    return user
