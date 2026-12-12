# Third-party notices

The application and original synthetic fixtures are Apache-2.0.
Dependencies retain their own licenses; this file does not replace their notices.

- Next.js / React / FastAPI / SQLAlchemy and other Python/JavaScript packages retain their upstream licenses.
  Installed distributions provide their exact license metadata.
- pypdfium2 uses permissive licenses; its bundled PDFium distribution includes BSD-style and third-party
  notices. Preserve those notices when redistributing installed binaries.
- IBM Plex Sans and IBM Plex Mono (via @fontsource) are bundled for the web interface under the
  SIL Open Font License 1.1. Copyright IBM Corp. The license text ships in node_modules/@fontsource/*/LICENSE.
- Pillow and Tesseract retain their upstream licenses. Tesseract language packs may have separate notices.
- PostgreSQL and pgvector retain PostgreSQL-style licenses.
- Redis 8.2 is an optional separate service, with upstream RSALv2, SSPLv1, or AGPLv3 licensing choices.
  It is not relicensed by this application. License overview: https://redis.io/legal/licenses/ .
- The supplied Compose profile uses a filesystem volume for document objects. If you add an
  external S3-compatible service, comply with that service's license and terms independently.
- Trained models are not bundled. Inspect each chosen model's license and model card before downloading
  or redistributing it. Defaults reference all-MiniLM-L6-v2 and ms-marco-MiniLM-L-6-v2; identifiers are
  configuration, not a blanket license for every alternate model.
