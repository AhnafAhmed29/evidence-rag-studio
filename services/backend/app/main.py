"""Application composition and privacy-conscious telemetry."""

import logging
import secrets
import threading
import time
import uuid
from collections import Counter
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app import __version__
from app.api.router import api_router
from app.core.body_limit import BodyLimitMiddleware
from app.core.config import Settings, get_settings
from app.core.security import RateLimiter
from app.db.session import Database
from app.documents.storage import create_storage
from app.ingestion.jobs import Dispatcher

logger = logging.getLogger("ers.http")


def create_application(settings: Settings | None = None) -> FastAPI:
    resolved = settings or get_settings()

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        database = Database(resolved)
        database.initialize()
        storage = create_storage(resolved)
        application.state.settings = resolved
        application.state.database = database
        application.state.storage = storage
        application.state.limiter = RateLimiter(
            resolved.redis_url if resolved.queue == "celery" else None
        )
        application.state.dispatcher = Dispatcher(resolved, database, storage)
        application.state.dispatcher.start()
        application.state.counts = Counter()
        application.state.metrics_lock = threading.Lock()
        try:
            yield
        finally:
            application.state.dispatcher.close()
            database.close()

    application = FastAPI(
        title=resolved.app_name,
        version=__version__,
        lifespan=lifespan,
        description="Private document ingestion, hybrid retrieval, and server-validated citations.",
    )
    application.state.settings = resolved
    application.include_router(api_router, prefix=resolved.api_v1_prefix)

    @application.middleware("http")
    async def safe_telemetry(request: Request, call_next: Any) -> Response:
        request_id = uuid.uuid4().hex
        started = time.perf_counter()
        maximum = resolved.max_upload_mb * 1048576 + 65536
        content_length = request.headers.get("content-length", "")
        if content_length and (not content_length.isdigit() or int(content_length) > maximum):
            return JSONResponse(
                {"detail": "Request body exceeds the configured limit."}, status_code=413
            )
        try:
            response: Response = await call_next(request)
        except Exception:
            logger.error("request_failed request_id=%s", request_id)
            response = JSONResponse(
                {"detail": "An internal error occurred.", "request_id": request_id}, status_code=500
            )
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "same-origin"
        if request.url.path.startswith(resolved.api_v1_prefix):
            response.headers["Cache-Control"] = "no-store"
        if hasattr(application.state, "counts"):
            with application.state.metrics_lock:
                application.state.counts[(request.method, response.status_code)] += 1
        # No body, query string, email, model content, token, or exception message is logged.
        logger.info(
            "request_complete request_id=%s method=%s status=%d duration_ms=%.2f",
            request_id,
            request.method,
            response.status_code,
            (time.perf_counter() - started) * 1000,
        )
        return response

    @application.get(resolved.api_v1_prefix + "/health/ready", tags=["health"])
    def readiness() -> JSONResponse:
        try:
            with application.state.database.engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            storage_ready = application.state.storage.check()
            if resolved.queue == "celery":
                application.state.limiter.redis.ping()
            if not storage_ready:
                raise RuntimeError("storage")
            return JSONResponse(
                {
                    "status": "ready",
                    "database": "available",
                    "storage": "available",
                    "queue": resolved.queue,
                }
            )
        except Exception:
            return JSONResponse({"status": "unavailable"}, status_code=503)

    @application.get("/metrics", include_in_schema=False)
    def metrics(request: Request) -> Response:
        if resolved.metrics_token and not secrets.compare_digest(
            request.headers.get("authorization", ""), "Bearer " + resolved.metrics_token
        ):
            raise HTTPException(401, "Metrics require an internal access token.")
        lines = [
            "# HELP ers_http_requests_total Completed HTTP requests.",
            "# TYPE ers_http_requests_total counter",
        ]
        with application.state.metrics_lock:
            counts = dict(application.state.counts)
        for (method, status), value in sorted(counts.items()):
            lines.append(f'ers_http_requests_total{{method="{method}",status="{status}"}} {value}')
        return Response("\n".join(lines) + "\n", media_type="text/plain")

    application.add_middleware(
        BodyLimitMiddleware, maximum=resolved.max_upload_mb * 1048576 + 65536
    )
    return application


app = create_application()
