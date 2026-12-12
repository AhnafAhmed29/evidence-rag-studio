"""Provision a disposable CI runtime role, never a production database."""

import os
from urllib.parse import urlparse

import psycopg
from psycopg import sql

admin = os.environ["ERS_TEST_POSTGRES_ADMIN_URL"].replace("+psycopg", "")
runtime = urlparse(os.environ["ERS_TEST_POSTGRES_URL"])
if runtime.username != "ers_app" or not runtime.password:
    raise SystemExit(
        "The disposable test role must be ers_app with an explicit test password."
    )
with psycopg.connect(admin, autocommit=True) as connection:
    connection.execute(
        sql.SQL(
            "CREATE ROLE ers_app LOGIN PASSWORD {} NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE"
        ).format(sql.Literal(runtime.password))
    )
    connection.execute("GRANT USAGE ON SCHEMA public TO ers_app")
    connection.execute(
        "ALTER DEFAULT PRIVILEGES IN SCHEMA public "
        "GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ers_app"
    )
print("Disposable PostgreSQL test role is ready.")
