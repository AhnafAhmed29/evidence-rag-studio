# Security

This application defaults to localhost development. Do not expose it publicly without a deployment review.

Passwords use scrypt with per-password salts. Sessions are opaque, stored as hashes, rotated/revoked, and
expire. Authenticated mutations require a stored CSRF digest match and allowed-origin checks.
Private resources always require ownership; the PostgreSQL profile additionally enables forced row policies
with a separate runtime role. SQLite does not provide those row policies.

Uploads have body/file/page/text/pixel bounds, signature/MIME checks, opaque keys, subprocess parsing,
timeouts, and a sanitized parser environment. HTML is extracted as text. Private originals, images, and
crops are only available through authorized API routes. Do not add a static mount for data/.

Provider credentials remain in the backend environment. The web launcher imports only the local
backend URL and proxy secret from the root dotenv file; the Compose web service receives no provider
credentials. Choosing a cloud answer provider sends retrieved
excerpts and the question to that provider. Model output is untrusted and locally validated. Citation
location checks are not an entailment guarantee or prompt-injection immunity claim.

Production also requires `ERS_METRICS_TOKEN`; `/metrics` requires `Authorization: Bearer <token>` when configured.
Compose generates a token automatically. The Next private-data proxy does not expose `/metrics`.

Production requires HTTPS, ERS_ENVIRONMENT=production, ERS_COOKIE_SECURE=true, a restricted origin,
separate runtime/migration roles, appropriate filesystem/object policies, dependency review, backups,
and a hardened document-processing environment. No public deployment is included in this release.

CI checks the full npm and Python locks, including development and optional dependencies.
Use `npm audit --package-lock-only`, `npm audit --package-lock-only --omit=dev` and
`uv audit --locked` (from `services/backend`) to repeat these checks. Dependabot is configured
for scheduled updates. Keep both lockfiles checked in. Advisory counts do not prove exploitability
or account for container OS or native components inside a package. Audit deployed images separately.

Report a suspected issue privately to the repository maintainer. Do not open public issues containing
documents, credentials, tokens, source excerpts, personal information, or raw environment files.


Authentication is limited by both normalized email digest and client address. The bundled Node wrapper
unconditionally replaces client-address headers with the socket peer. Non-loopback API proxies authenticate
using `ERS_PROXY_SECRET`; do not expose that secret to browser code. Development trusts only the configured
loopback peers when no secret is set. Incoming `X-Forwarded-For` values are not used by the app limiter.
Registration intentionally returns 409 for an existing email; there is no account recovery or email verification.
Public hosting also needs registration controls, bounded parser workers with no access to API
secrets, enforced storage/compute limits, and spending controls for external providers.

Deletion records object keys in an owner-scoped cleanup queue in the same transaction that removes references.
Storage failure can delay physical removal; authorized download/page/citation routes already return 404.
