"""Verify that private and generated paths cannot be committed accidentally."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPOSITORY_ROOT = Path(__file__).resolve().parents[1]

MUST_BE_IGNORED = (
    ".env",
    ".env.local",
    ".env.docker",
    "services/backend/.env",
    "apps/web/.env.local",
    "private-backup.dump",
    "certificates/private.p12",
    "services/backend/.venv312/pyvenv.cfg",
    "data/objects/private-object",
    "data/evidence.db-wal",
    "evals/results/local/run.json",
    "uploads/private-document.pdf",
    "data/evidence-rag.db",
    "storage/originals/document.pdf",
    "models/embedding-model.safetensors",
    ".cache/model/file.bin",
    "services/backend/.venv/pyvenv.cfg",
    "services/backend/app/__pycache__/main.cpython-312.pyc",
    "apps/web/node_modules/next/package.json",
    "apps/web/.next/server/app.js",
)

MUST_BE_TRACKABLE = (".env.example",)


def ignored_paths(paths: tuple[str, ...]) -> set[str]:
    """Return paths matched by Git ignore rules without requiring files to exist."""

    if not (REPOSITORY_ROOT / ".git").exists():
        with tempfile.TemporaryDirectory(prefix="ers-hygiene-") as temporary:
            root = Path(temporary)
            subprocess.run(["git", "init", "--quiet", str(root)], check=True)
            shutil.copyfile(REPOSITORY_ROOT / ".gitignore", root / ".gitignore")
            return _check_ignore(paths, root)
    return _check_ignore(paths, REPOSITORY_ROOT)


def _check_ignore(paths: tuple[str, ...], root: Path) -> set[str]:
    result = subprocess.run(
        ["git", "check-ignore", "--no-index", "--stdin"],
        cwd=root,
        input="\n".join(paths),
        capture_output=True,
        check=False,
        text=True,
    )
    if result.returncode not in (0, 1):
        print(result.stderr, file=sys.stderr)
        raise SystemExit(result.returncode)
    return {line for line in result.stdout.splitlines() if line}


def main() -> int:
    """Fail when a sensitive path is trackable or a required example is ignored."""

    ignored = ignored_paths(MUST_BE_IGNORED + MUST_BE_TRACKABLE)
    missing = sorted(set(MUST_BE_IGNORED) - ignored)
    unexpected = sorted(set(MUST_BE_TRACKABLE) & ignored)

    if missing or unexpected:
        if missing:
            print("Expected these paths to be ignored:", *missing, sep="\n  - ")
        if unexpected:
            print(
                "Expected these paths to remain trackable:", *unexpected, sep="\n  - "
            )
        return 1

    print(
        f"Repository hygiene check passed for {len(MUST_BE_IGNORED)} protected paths."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
