"""Create local-only random Compose credentials without printing them."""

import os
import secrets
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = root / ".env.docker"
if target.exists():
    raise SystemExit(".env.docker already exists; keeping its credentials unchanged.")
if not (root / ".env").exists():
    (root / ".env").write_bytes((root / ".env.example").read_bytes())
values = {
    "ERS_PROXY_SECRET": secrets.token_urlsafe(32),
    "ERS_METRICS_TOKEN": secrets.token_urlsafe(32),
    "ERS_DB_ADMIN_PASSWORD": secrets.token_urlsafe(32),
    "ERS_DB_APP_PASSWORD": secrets.token_urlsafe(32),
}
try:
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
except FileExistsError:
    raise SystemExit(".env.docker already exists; keeping its credentials unchanged.") from None
with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
    handle.write("".join(f"{key}={value}\n" for key, value in values.items()))
print("Created .env.docker with random local credentials. It is ignored by Git.")
