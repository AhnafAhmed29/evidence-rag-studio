"""Connections and Alembic migrations, with PostgreSQL RLS context per transaction."""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.orm import Session

from app.core.config import Settings

PROTECTED_TABLES = (
    "documents",
    "document_versions",
    "ingestion_jobs",
    "pages",
    "passages",
    "answer_runs",
    "citations",
    "feedback",
    "evaluation_runs",
    "audit_events",
    "answer_documents",
    "object_deletions",
)


def install_rls(connection: Connection) -> None:
    if connection.dialect.name != "postgresql":
        return
    for table in PROTECTED_TABLES:
        # Table names are a fixed internal allowlist, never request input.
        connection.exec_driver_sql(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        connection.exec_driver_sql(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
        connection.exec_driver_sql(
            f"CREATE POLICY owner_isolation ON {table} "
            "USING (owner_id = current_setting('ers.owner_id', true)) "
            "WITH CHECK (owner_id = current_setting('ers.owner_id', true))"
        )


class Database:
    def __init__(self, settings: Settings):
        from app.retrieval.cache import CorpusCache

        self.retrieval_cache = CorpusCache()
        self.settings = settings
        settings.data_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        options: dict[str, Any] = {}
        if settings.db_url.startswith("sqlite"):
            options["connect_args"] = {"check_same_thread": False, "timeout": 30}
        self.engine = create_engine(settings.db_url, pool_pre_ping=True, **options)
        if self.engine.dialect.name == "sqlite":
            event.listen(self.engine, "connect", self._sqlite_setup)

    @staticmethod
    def _sqlite_setup(connection: Any, _record: Any) -> None:
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA journal_mode=WAL")

    def initialize(self) -> None:
        if not self.settings.auto_migrate:
            with self.engine.connect() as connection:
                connection.execute(text("SELECT version_num FROM alembic_version"))
            return
        migration_engine: Engine = self.engine
        if self.settings.migration_database_url:
            migration_engine = create_engine(self.settings.migration_database_url)
        config = Config()
        config.set_main_option("script_location", str(Path(__file__).parents[2] / "migrations"))
        with migration_engine.begin() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
        if migration_engine is not self.engine:
            migration_engine.dispose()

    @contextmanager
    def session(self, owner_id: str = "") -> Iterator[Session]:
        with Session(self.engine, expire_on_commit=False) as session:
            session.info["retrieval_cache"] = self.retrieval_cache
            if self.engine.dialect.name == "postgresql":
                session.execute(
                    text("SELECT set_config('ers.owner_id', :owner, true)"), {"owner": owner_id}
                )

                # Reapply context after commits that start another transaction.
                @event.listens_for(session, "after_begin")
                def set_owner(_session: Session, _transaction: Any, conn: Connection) -> None:
                    conn.execute(
                        text("SELECT set_config('ers.owner_id', :owner, true)"), {"owner": owner_id}
                    )

            try:
                yield session
                session.commit()
            except Exception:
                session.rollback()
                raise

    def close(self) -> None:
        self.engine.dispose()
