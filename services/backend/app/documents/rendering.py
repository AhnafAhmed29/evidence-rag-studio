"""Private page cache shared by full-page renders and citation crops."""

from fastapi import HTTPException
from sqlalchemy import select

from app.core.config import Settings
from app.db.models import DocumentVersion, Page, new_id
from app.db.session import Database
from app.documents.storage import Storage
from app.ingestion.jobs import run_parser


def page_png(
    owner: str,
    version_id: str,
    number: int,
    database: Database,
    storage: Storage,
    settings: Settings,
) -> bytes:
    with database.session(owner) as session:
        version = session.scalar(
            select(DocumentVersion).where(
                DocumentVersion.id == version_id, DocumentVersion.owner_id == owner
            )
        )
        page = session.scalar(
            select(Page).where(
                Page.version_id == version_id, Page.owner_id == owner, Page.number == number
            )
        )
        if version is None or page is None or version.state != "ready":
            raise HTTPException(404, "Page not found.")
        identity, key, mime, text, revision = (
            page.id,
            version.object_key,
            version.mime,
            page.text,
            version.index_revision,
        )
        if page.render_key:
            return storage.get(page.render_key)
    try:
        png: bytes = run_parser(storage.get(key), mime, settings, number, text)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    new_key = new_id()
    written = False
    try:
        with database.session(owner) as session:
            version = session.scalar(
                select(DocumentVersion)
                .where(DocumentVersion.id == version_id, DocumentVersion.owner_id == owner)
                .with_for_update()
            )
            page = session.get(Page, identity)
            if (
                version is None
                or page is None
                or page.owner_id != owner
                or version.state != "ready"
                or version.index_revision != revision
            ):
                raise HTTPException(409, "The source changed while rendering. Open it again.")
            if page.render_key:
                return storage.get(page.render_key)
            storage.put(new_key, png)
            written = True
            page.render_key = new_key
    except Exception:
        if written:
            storage.delete(new_key)
        raise
    return png
