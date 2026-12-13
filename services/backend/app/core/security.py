"""Password hashing, opaque sessions, origin checking, and bounded rate limits."""

import base64
import hashlib
import hmac
import secrets
import threading
import time
from collections import defaultdict, deque
from typing import Any

from fastapi import HTTPException, Request

COOKIE = "ers_session"
CSRF_COOKIE = "ers_csrf"


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    result = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1)
    return base64.b64encode(salt + result).decode()


def verify_password(password: str, encoded: str) -> bool:
    try:
        raw = base64.b64decode(encoded, validate=True)
        result = hashlib.scrypt(password.encode(), salt=raw[:16], n=16384, r=8, p=1)
        return hmac.compare_digest(result, raw[16:])
    except (ValueError, TypeError):
        return False


def check_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in request.app.state.settings.origins:
        raise HTTPException(403, "This request origin is not allowed.")


class RateLimiter:
    def __init__(self, redis_url: str | None = None):
        self.events: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()
        self.redis: Any = None
        if redis_url:
            from redis import Redis

            self.redis = Redis.from_url(redis_url)

    def check(self, key: str, maximum: int, seconds: int = 60) -> None:
        if self.redis is not None:
            bucket = f"ers:limit:{digest(key)}:{int(time.time()) // seconds}"
            count = self.redis.incr(bucket)
            if count == 1:
                self.redis.expire(bucket, seconds + 1)
            if count > maximum:
                raise HTTPException(429, "Too many requests. Please try again shortly.")
            return
        now = time.monotonic()
        with self.lock:
            if len(self.events) > 10000:
                self.events = defaultdict(
                    deque, {k: v for k, v in self.events.items() if v and v[-1] > now - seconds}
                )
            events = self.events[key]
            while events and events[0] <= now - seconds:
                events.popleft()
            if len(events) >= maximum:
                raise HTTPException(429, "Too many requests. Please try again shortly.")
            events.append(now)
