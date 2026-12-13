"""Extension, MIME, signature, and UTF-8 checks before invoking a parser."""

import re
from pathlib import PurePosixPath

from fastapi import HTTPException

FORMATS = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".md": "text/markdown",
    ".txt": "text/plain",
    ".html": "text/html",
    ".htm": "text/html",
}


def validate_upload(name: str, declared: str | None, data: bytes) -> tuple[str, str]:
    name = PurePosixPath(name.replace("\\", "/")).name
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()[:180]
    suffix = PurePosixPath(name).suffix.lower()
    mime = FORMATS.get(suffix)
    if not mime or not data:
        raise HTTPException(
            415, "Upload a non-empty PDF, PNG, JPEG, WebP, Markdown, HTML, or text file."
        )
    valid = True
    if mime == "application/pdf":
        valid = data.startswith(b"%PDF-")
    elif mime == "image/png":
        valid = data.startswith(b"\x89PNG\r\n\x1a\n")
    elif mime == "image/jpeg":
        valid = data.startswith(b"\xff\xd8\xff")
    elif mime == "image/webp":
        valid = data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    else:
        try:
            text = data.decode("utf-8")
            valid = "\x00" not in text
        except UnicodeDecodeError:
            valid = False
    permitted = {mime, "application/octet-stream"}
    if mime == "text/markdown":
        permitted.update({"text/plain", "text/x-markdown"})
    if declared and declared.split(";")[0].lower() not in permitted:
        valid = False
    if not valid:
        raise HTTPException(415, "The file content, extension, or MIME type does not match.")
    return name, mime
