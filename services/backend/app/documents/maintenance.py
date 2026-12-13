"""Delete objects only after their references are durably removed from the database."""

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ObjectDeletion, Page
from app.db.session import Database
from app.documents.storage import Storage

logger = logging.getLogger("ers.storage")


def queue_object(session: Session, owner: str, key: str) -> None:
    if session.get(ObjectDeletion, key) is None:
        session.add(ObjectDeletion(owner_id=owner, object_key=key))


def invalidate_renders(session: Session, owner: str, versions: list[str]) -> None:
    for page in session.scalars(
        select(Page).where(Page.owner_id == owner, Page.version_id.in_(versions))
    ):
        if page.render_key:
            queue_object(session, owner, page.render_key)
            page.render_key = None


def cleanup_objects(owner: str, database: Database, storage: Storage) -> None:
    with database.session(owner) as session:
        keys = list(
            session.scalars(
                select(ObjectDeletion.object_key).where(ObjectDeletion.owner_id == owner).limit(100)
            )
        )
    for key in keys:
        try:
            storage.delete(key)
            with database.session(owner) as session:
                record = session.get(ObjectDeletion, key)
                if record is not None and record.owner_id == owner:
                    session.delete(record)
        except Exception:
            # Queue row survives, including when object deletion succeeds but the commit fails.
            logger.warning("object_cleanup_deferred")
