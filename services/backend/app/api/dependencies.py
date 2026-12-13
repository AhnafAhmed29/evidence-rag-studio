"""Authentication and CSRF are resolved before any private resource lookup."""

import hmac
import time

from fastapi import HTTPException, Request
from sqlalchemy import select

from app.core.security import COOKIE, check_origin, digest
from app.db.models import AuthSession, User
from app.db.session import Database


def current_user(request: Request) -> User:
    token = request.cookies.get(COOKIE, "")
    if not token:
        raise HTTPException(401, "Please sign in.")
    database: Database = request.app.state.database
    with database.session() as session:
        record = session.get(AuthSession, digest(token))
        if record is None or record.expires_at <= time.time():
            raise HTTPException(401, "Your session expired. Please sign in again.")
        user = session.scalar(select(User).where(User.id == record.owner_id))
        if user is None:
            raise HTTPException(401, "Please sign in.")
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            check_origin(request)
            supplied = request.headers.get("x-csrf-token", "")
            if not supplied or not hmac.compare_digest(digest(supplied), record.csrf_hash):
                raise HTTPException(403, "The security token is missing. Refresh and try again.")
    return user
