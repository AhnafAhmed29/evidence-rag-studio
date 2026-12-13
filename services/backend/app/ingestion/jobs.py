"""Database-authoritative jobs. Local executor and Celery use the same idempotent processor."""

import hashlib
import json
import logging
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from sqlalchemy import delete, select, update

from app.core.config import ROOT, Settings
from app.db.models import DocumentVersion, IngestionJob, Page, Passage, User, new_id
from app.db.session import Database
from app.documents.storage import Storage, create_storage
from app.retrieval.config import retrieval_config
from app.retrieval.engine import embed, tokens

logger = logging.getLogger("ers.jobs")


def parser_environment() -> dict[str, str]:
    # Parsers do not inherit API keys, passwords, database URLs, or cloud credentials.
    keys = {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "LANG", "TESSDATA_PREFIX"}
    environment = {k: v for k, v in os.environ.items() if k.upper() in keys}
    environment.update(OMP_NUM_THREADS="1", OPENBLAS_NUM_THREADS="1", MKL_NUM_THREADS="1")
    return environment


def run_parser(
    data: bytes, mime: str, settings: Settings, render_page: int = 0, page_text: str = ""
) -> Any:
    with tempfile.TemporaryDirectory(prefix="ers-parser-") as directory:
        root = Path(directory)
        original = root / "input"
        original.write_bytes(data)
        args = [
            sys.executable,
            "-m",
            "app.ingestion.extract",
            "--input",
            str(original),
            "--mime",
            mime,
            "--max-pages",
            str(settings.max_pages),
            "--characters",
            str(settings.max_characters),
            "--language",
            settings.ocr_language,
            "--tesseract",
            settings.tesseract_cmd,
        ]
        if render_page:
            (root / "text").write_text(page_text, "utf-8")
            args += [
                "--render",
                str(render_page),
                "--page-text",
                str(root / "text"),
                "--output",
                str(root / "page.png"),
            ]
        try:
            result = subprocess.run(
                args,
                capture_output=True,
                timeout=settings.parse_timeout,
                check=False,
                cwd=ROOT / "services/backend",
                env=parser_environment(),
            )
        except subprocess.TimeoutExpired as exc:
            raise ValueError("The parser timed out. Try a smaller document.") from exc
        if result.returncode:
            try:
                error = json.loads(result.stdout).get("error", "Document parsing failed.")
            except (ValueError, TypeError):
                error = "Document parsing failed."
            raise ValueError(str(error)[:240])
        if render_page:
            return (root / "page.png").read_bytes()
        return json.loads(result.stdout)["pages"]


def chunks(text: str, size: int, overlap: int) -> list[tuple[int, int]]:
    result = []
    start = 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            sentences = list(re.finditer(r"[.!?](?=\s)", text[start + size // 2 : end]))
            boundary = (
                (start + size // 2 + sentences[-1].end())
                if sentences
                else text.rfind(" ", start + size // 2, end)
            )
            if boundary > start:
                end = boundary
        if text[start:end].strip():
            result.append((start, end))
        if end == len(text):
            break
        start = max(start + 1, end - overlap)
        next_space = text.find(" ", start, end)
        if next_space >= 0:
            start = next_space + 1
    return result


def process_job(
    job_id: str,
    owner: str,
    database: Database,
    storage: Storage,
    settings: Settings,
    identity_seed: str | None = None,
) -> None:
    now = time.time()
    with database.session(owner) as session:
        record = session.scalar(
            select(IngestionJob).where(
                IngestionJob.id == job_id,
                IngestionJob.owner_id == owner,
            )
        )
        if record is None:
            return
        # All version-changing operations lock the version before the job.
        version = session.scalar(
            select(DocumentVersion)
            .where(
                DocumentVersion.id == record.version_id,
                DocumentVersion.owner_id == owner,
            )
            .with_for_update()
        )
        if version is None:
            return
        if version.state == "superseded":
            record.state, record.lease_until = "cancelled", 0
            return
        claimed = session.execute(
            update(IngestionJob)
            .where(
                IngestionJob.id == job_id,
                IngestionJob.owner_id == owner,
                IngestionJob.state.in_(["pending", "processing"]),
                IngestionJob.lease_until < now,
            )
            .values(
                state="processing",
                attempts=IngestionJob.attempts + 1,
                lease_until=now + settings.parse_timeout + 300,
                updated_at=now,
            )
        )
        if claimed.rowcount != 1:  # type: ignore[attr-defined]
            return
        job = session.get(IngestionJob, job_id)
        if job is None:
            return
        version.state, version.error = "processing", None
        attempt = job.attempts
        key, mime, version_id = version.object_key, version.mime, version.id
    try:
        pages = run_parser(storage.get(key), mime, settings)
        config = retrieval_config()
        records: list[tuple[dict[str, Any], list[tuple[int, int]]]] = [
            (p, chunks(p["text"], config.passage_characters, config.overlap_characters))
            for p in pages
        ]
        texts = [p["text"][start:end] for p, ranges in records for start, end in ranges]
        embeddings = iter(embed(texts, settings))
        term_counts = [Counter(tokens(text)) for text in texts]
        df: Counter[str] = Counter()
        for terms in term_counts:
            df.update(terms.keys())
        stats = {
            "count": len(texts),
            "total": sum(sum(t.values()) for t in term_counts),
            "df": dict(df),
        }
        counts = iter(term_counts)
        with database.session(owner) as session:
            # Serialize deletion, retry, and completion on the owning version.
            version = session.scalar(
                select(DocumentVersion)
                .where(
                    DocumentVersion.id == version_id,
                    DocumentVersion.owner_id == owner,
                )
                .with_for_update()
            )
            job = session.get(IngestionJob, job_id)
            if (
                version is None
                or job is None
                or job.state != "processing"
                or version.state != "processing"
                or job.attempts != attempt
            ):
                return
            from app.documents.maintenance import invalidate_renders

            invalidate_renders(session, owner, [version_id])
            session.execute(
                delete(Page).where(Page.version_id == version_id, Page.owner_id == owner)
            )
            ordinal = 0
            for page_data, ranges in records:
                page_id = (
                    hashlib.sha256(
                        f"{identity_seed}:page:{page_data['number']}".encode()
                    ).hexdigest()[:32]
                    if identity_seed
                    else new_id()
                )
                page = Page(id=page_id, owner_id=owner, version_id=version_id, **page_data)
                session.add(page)
                session.flush()
                for start, end in ranges:
                    session.add(
                        Passage(
                            id=hashlib.sha256(
                                f"{identity_seed}:passage:{ordinal}".encode()
                            ).hexdigest()[:32]
                            if identity_seed
                            else new_id(),
                            owner_id=owner,
                            version_id=version_id,
                            page_id=page.id,
                            ordinal=ordinal,
                            start=start,
                            end=end,
                            text=page.text[start:end],
                            embedding=next(embeddings),
                            embedding_id=settings.embedding_id,
                            term_counts=dict(next(counts)),
                        )
                    )
                    ordinal += 1
            version.state, version.page_count, version.error = "ready", len(pages), None
            version.index_revision = new_id()
            version.lexical_stats = stats
            version.warnings = [
                f"Page {p['number']}: OCR unavailable or no readable OCR text. "
                "This page may be missing from search. Install/check Tesseract and retry."
                for p in pages
                if p["provenance"] == "OCR_UNAVAILABLE"
            ]
            database.retrieval_cache.invalidate(owner, [version_id])
            job.state, job.lease_until, job.updated_at = "ready", 0, time.time()
    except Exception as exc:
        message = (
            str(exc)[:240]
            if isinstance(exc, ValueError)
            else ("Ingestion failed. Check OCR/model configuration and retry.")
        )
        logger.warning("ingestion_failed", extra={"error_code": type(exc).__name__})
        with database.session(owner) as session:
            version = session.get(DocumentVersion, version_id)
            job = session.get(IngestionJob, job_id)
            if (
                version is not None
                and job is not None
                and version.state != "superseded"
                and job.attempts == attempt
            ):
                version.state, version.error = "failed", message
                job.state, job.lease_until, job.updated_at = "failed", 0, time.time()


class Dispatcher:
    def __init__(self, settings: Settings, database: Database, storage: Storage):
        self.settings, self.database, self.storage = settings, database, storage
        self.executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="ers-ingest")
        self.pending: set[str] = set()
        self.pending_lock = threading.Lock()
        self.celery: Any = None
        self.stopping = threading.Event()
        self.maintenance_thread: threading.Thread | None = None
        if settings.queue == "celery":
            from celery import Celery

            self.celery = Celery("ers", broker=settings.redis_url, backend=settings.redis_url)
            self.celery.conf.update(broker_connection_timeout=3, task_publish_retry=False)

    def start(self) -> None:
        def sweep() -> None:
            while not self.stopping.is_set():
                try:
                    # Each protected query still runs in its owner's RLS scope.
                    with self.database.session() as session:
                        owners = list(session.scalars(select(User.id)))
                    from app.documents.maintenance import cleanup_objects
                    from app.evaluation.tasks import recover_evaluations

                    for owner in owners:
                        if self.stopping.is_set():
                            break
                        self.recover(owner)
                        cleanup_objects(owner, self.database, self.storage)
                        recover_evaluations(owner, self)
                except Exception:
                    logger.warning("maintenance_unavailable")
                self.stopping.wait(self.settings.maintenance_seconds)

        self.maintenance_thread = threading.Thread(
            target=sweep, daemon=True, name="ers-maintenance"
        )
        self.maintenance_thread.start()

    def submit(self, job_id: str, owner: str) -> None:
        if self.celery is not None:
            self.celery.send_task("ers.ingest", args=[job_id, owner])
        else:
            with self.pending_lock:
                if job_id in self.pending:
                    return
                self.pending.add(job_id)
            try:
                future = self.executor.submit(
                    process_job, job_id, owner, self.database, self.storage, self.settings
                )
            except Exception:
                with self.pending_lock:
                    self.pending.discard(job_id)
                raise

            def finished(_future: Any) -> None:
                with self.pending_lock:
                    self.pending.discard(job_id)

            future.add_done_callback(finished)

    def submit_evaluation(self, identifier: str, owner: str) -> None:
        from app.evaluation.tasks import process_evaluation

        if self.celery is not None:
            self.celery.send_task("ers.evaluate", args=[identifier, owner])
            return
        key = "evaluation:" + identifier
        with self.pending_lock:
            if key in self.pending:
                return
            self.pending.add(key)
        try:
            future = self.executor.submit(
                process_evaluation, identifier, owner, self.database, self.settings
            )
        except Exception:
            with self.pending_lock:
                self.pending.discard(key)
            raise

        def finished(_future: Any) -> None:
            with self.pending_lock:
                self.pending.discard(key)

        future.add_done_callback(finished)

    def recover(self, owner: str) -> None:
        with self.database.session(owner) as session:
            jobs = list(
                session.scalars(
                    select(IngestionJob).where(
                        IngestionJob.owner_id == owner,
                        IngestionJob.state.in_(["pending", "processing"]),
                        IngestionJob.lease_until < time.time(),
                    )
                )
            )
        for job in jobs:
            try:
                self.submit(job.id, owner)
            except Exception:
                logger.warning("job_dispatch_unavailable")

    def close(self) -> None:
        self.stopping.set()
        if self.maintenance_thread is not None:
            self.maintenance_thread.join()
        self.executor.shutdown(wait=True)


def make_worker() -> Any:
    from celery import Celery

    settings = Settings()
    celery_app = Celery("ers", broker=settings.redis_url, backend=settings.redis_url)
    celery_app.conf.update(
        task_acks_late=True,
        task_reject_on_worker_lost=True,
        worker_prefetch_multiplier=1,
        broker_connection_retry_on_startup=True,
        result_expires=300,
    )

    @celery_app.task(  # type: ignore[untyped-decorator]
        name="ers.ingest", autoretry_for=(ConnectionError,), retry_backoff=True, max_retries=3
    )
    def ingest(job_id: str, owner: str) -> None:
        database = Database(settings)
        try:
            process_job(job_id, owner, database, create_storage(settings), settings)
        finally:
            database.close()

    @celery_app.task(name="ers.evaluate")  # type: ignore[untyped-decorator]
    def evaluate(identifier: str, owner: str) -> None:
        from app.evaluation.tasks import process_evaluation

        database = Database(settings)
        try:
            process_evaluation(identifier, owner, database, settings)
        finally:
            database.close()

    @celery_app.task(name="ers.smoke")  # type: ignore[untyped-decorator]
    def smoke(value: str) -> dict[str, str]:
        return {"status": "ok", "value": value}

    return celery_app
