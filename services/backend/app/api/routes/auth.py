"""Local accounts and revocable, rotating HTTP-only sessions."""

import ipaddress
import secrets
import time
from contextlib import suppress
from typing import Annotated, cast

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.api.dependencies import current_user
from app.core.security import (
    COOKIE,
    CSRF_COOKIE,
    check_origin,
    digest,
    hash_password,
    verify_password,
)
from app.db.models import AuthSession, User
from app.schemas.workspace import AccountInput, UserOut

router = APIRouter(prefix="/auth", tags=["accounts"])
DUMMY_HASH = hash_password("nonexistent-account-dummy-password")


def issue_session(request: Request, response: Response, user: User) -> None:
    settings = request.app.state.settings
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    seconds = settings.session_hours * 3600
    with request.app.state.database.session() as session:
        session.execute(delete(AuthSession).where(AuthSession.expires_at < time.time()))
        old = request.cookies.get(COOKIE)
        if old:
            session.execute(delete(AuthSession).where(AuthSession.token_hash == digest(old)))
        session.add(
            AuthSession(
                token_hash=digest(token),
                owner_id=user.id,
                csrf_hash=digest(csrf),
                expires_at=time.time() + seconds,
            )
        )
    response.set_cookie(
        COOKIE,
        token,
        max_age=seconds,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    response.set_cookie(
        CSRF_COOKIE,
        csrf,
        max_age=seconds,
        httponly=False,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    response.headers["Cache-Control"] = "no-store"


def auth_limit(request: Request, email: str) -> None:
    check_origin(request)
    address = request.client.host if request.client else "unknown"
    settings = request.app.state.settings
    trusted = {host.strip() for host in settings.trusted_proxy_hosts.split(",")}
    secret = request.headers.get("x-ers-proxy-secret", "")
    authenticated_proxy = bool(settings.proxy_secret) and secrets.compare_digest(
        secret, settings.proxy_secret
    )
    # The bundled Node server overwrites the client-address header with the TCP peer.
    # Development accepts loopback only. Other proxy peers always need a shared secret.
    if authenticated_proxy or (
        not settings.proxy_secret and settings.environment != "production" and address in trusted
    ):
        with suppress(ValueError):
            address = str(ipaddress.ip_address(request.headers.get("x-ers-client-ip", "")))
    request.app.state.limiter.check("auth:ip:" + address, 300)
    request.app.state.limiter.check("auth:email:" + digest(email), 10)


@router.post("/register", response_model=UserOut, status_code=201)
def register(payload: AccountInput, request: Request, response: Response) -> User:
    auth_limit(request, payload.email)
    try:
        with request.app.state.database.session() as session:
            user = User(
                email=payload.email,
                name=payload.name.strip() or "Researcher",
                password_hash=hash_password(payload.password),
            )
            session.add(user)
            session.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "An account with that email already exists.") from exc
    issue_session(request, response, user)
    return user


@router.post("/login", response_model=UserOut)
def login(payload: AccountInput, request: Request, response: Response) -> User:
    auth_limit(request, payload.email)
    with request.app.state.database.session() as session:
        user = session.scalar(select(User).where(User.email == payload.email))
        valid = verify_password(payload.password, user.password_hash if user else DUMMY_HASH)
        if user is None or not valid:
            raise HTTPException(401, "The email or password is incorrect.")
    issue_session(request, response, user)
    return cast(User, user)


@router.get("/me", response_model=UserOut)
def me(user: Annotated[User, Depends(current_user)]) -> User:
    return user


@router.post("/refresh", response_model=UserOut)
def refresh(
    request: Request, response: Response, user: Annotated[User, Depends(current_user)]
) -> User:
    issue_session(request, response, user)
    return user


@router.post("/logout", status_code=204)
def logout(
    request: Request, response: Response, _user: Annotated[User, Depends(current_user)]
) -> None:
    with request.app.state.database.session() as session:
        session.execute(
            delete(AuthSession).where(
                AuthSession.token_hash == digest(request.cookies.get(COOKIE, "")),
            )
        )
    response.delete_cookie(COOKIE, path="/")
    response.delete_cookie(CSRF_COOKIE, path="/")
