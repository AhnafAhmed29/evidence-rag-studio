"""Create the configured private bucket once for local Compose."""

from botocore.exceptions import ClientError

from app.core.config import Settings
from app.documents.storage import S3Storage

storage = S3Storage(Settings())
try:
    storage.client.head_bucket(Bucket=storage.bucket)
except ClientError as error:
    if error.response.get("Error", {}).get("Code") not in {"404", "NoSuchBucket", "NotFound"}:
        raise
    storage.client.create_bucket(Bucket=storage.bucket)
print("Private object bucket is ready.")
