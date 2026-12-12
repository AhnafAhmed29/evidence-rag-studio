"""Add the review update's internal tokens without changing existing Compose credentials."""

import secrets
from contextlib import suppress
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = root / ".env.docker"
if not target.is_file():
    raise SystemExit("Run python scripts/configure_docker.py first.")
content = target.read_text("utf-8")
values = dict(
    line.split("=", 1)
    for line in content.splitlines()
    if "=" in line and not line.startswith("#")
)
missing = [
    key
    for key in ("ERS_PROXY_SECRET", "ERS_METRICS_TOKEN")
    if not values.get(key, "").strip()
]
if missing:
    with target.open("a", encoding="utf-8") as handle:
        handle.write(
            "\n" + "".join(f"{key}={secrets.token_urlsafe(32)}\n" for key in missing)
        )
    with suppress(OSError):
        target.chmod(0o600)
    print("Added missing internal tokens; existing credentials were preserved.")
else:
    print("Internal tokens already exist; no changes made.")
