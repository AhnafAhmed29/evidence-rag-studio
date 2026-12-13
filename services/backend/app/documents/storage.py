"""Opaque-key object storage; private files are never served statically."""

import io
import tempfile
from pathlib import Path
from typing import Any, Protocol

from app.core.config import Settings


class Storage(Protocol):
    def put(self, key: str, data: bytes) -> None: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...
    def check(self) -> bool: ...


class LocalStorage:
    def __init__(self, root: Path):
        self.root = root.resolve()
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)

    def _path(self, key: str) -> Path:
        if not key.isalnum() or len(key) != 32:
            raise ValueError("Invalid object key.")
        return self.root / key

    def put(self, key: str, data: bytes) -> None:
        path = self._path(key)
        temp: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(dir=self.root, prefix=key, delete=False) as handle:
                temp = Path(handle.name)
                handle.write(data)
            assert temp is not None
            temp.replace(path)
        finally:
            if temp is not None:
                temp.unlink(missing_ok=True)

    def get(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    def check(self) -> bool:
        return self.root.is_dir()


class S3Storage:
    def __init__(self, settings: Settings):
        import boto3

        self.bucket = settings.s3_bucket
        self.client: Any = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint,
            aws_access_key_id=settings.s3_access_key,
            aws_secret_access_key=settings.s3_secret_key,
        )

    def put(self, key: str, data: bytes) -> None:
        self.client.upload_fileobj(io.BytesIO(data), self.bucket, key)

    def get(self, key: str) -> bytes:
        return bytes(self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read())

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def check(self) -> bool:
        self.client.head_bucket(Bucket=self.bucket)
        return True


def create_storage(settings: Settings) -> Storage:
    if settings.storage == "s3":
        return S3Storage(settings)
    return LocalStorage(settings.data_dir / "objects")
