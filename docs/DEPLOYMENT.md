# Environment, testing and deployment

## Environment variables

`.env.example` documents the local variable names. Keep secrets in a secret manager in deployment; never bake them into images or `VITE_*` variables.

| Variable                                                                                  | Required / default         | Purpose                                                                                                    |
| ----------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                                | development                | API mode. Production requires HTTPS UI origin, non-placeholder secrets and Mongo TLS.                      |
| `API_PORT`                                                                                | 4000                       | API listen port.                                                                                           |
| `MONGODB_URI`                                                                             | required                   | Mongo connection. Production requires `mongodb+srv://` or explicit TLS; use a least-privilege app user.    |
| `WEB_ORIGIN`                                                                              | `http://localhost:5173`    | Exact browser origin; production must be HTTPS and a bare origin.                                          |
| `AUTH_JWT_SECRET`                                                                         | required, 32+ chars        | JWT signing secret. Set a unique random value.                                                             |
| `PII_ENCRYPTION_KEY`                                                                      | required, 64 hex           | AES-256-GCM field encryption key; back it up separately and plan rotation.                                 |
| `PRIVATE_DOCUMENTS_DIR`                                                                   | `data/private-documents`   | Private upload storage; persistent private volume in local Compose.                                        |
| `AI_SERVICE_URL`                                                                          | `http://127.0.0.1:8000`    | API-to-AI internal address.                                                                                |
| `AI_SERVICE_TOKEN`, `AI_INTERNAL_SERVICE_TOKEN`                                           | required for AI; 32+ chars | Shared backend-only service credential; values must match.                                                 |
| `AI_SERVICE_TIMEOUT_MS`                                                                   | 12000                      | Bounded Node client timeout, 1000–60000.                                                                   |
| `TRUST_PROXY_HOPS`                                                                        | 0                          | Number of known trusted reverse proxies; do not trust arbitrary forwarded headers.                         |
| `LOG_LEVEL`                                                                               | info                       | Pino level. Avoid debug/trace in production unless reviewed.                                               |
| `SESSION_TTL_HOURS`                                                                       | 8                          | Session lifetime, 1–24 hours.                                                                              |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME`               | optional                   | One-time CLI Super Admin bootstrap; remove after use.                                                      |
| `MONGO_ROOT_USERNAME`, `MONGO_ROOT_PASSWORD`                                              | local Compose only         | Local Mongo initialization; not application credentials. Use URL-safe password for this local Compose URI. |
| `AI_DELAY_MODEL_PATH`                                                                     | AI service                 | Model artifact path. Container image trains its bundled synthetic demo model.                              |
| `AI_OCR_PROVIDER`, `TESSERACT_CMD`                                                        | `tesseract`, optional path | OCR engine toggle and local executable path.                                                               |
| `AI_LLM_PROVIDER`                                                                         | disabled                   | `disabled` or `openai_compatible`; enabling can transmit extracted text.                                   |
| `AI_LLM_CHAT_COMPLETIONS_URL`, `AI_LLM_MODEL`, `AI_LLM_API_KEY`, `AI_LLM_TIMEOUT_SECONDS` | only if LLM enabled        | Provider settings/secret and timeout. Keep the key server-side.                                            |
| `VITE_MAP_TILE_URL`                                                                       | OSM tile URL               | Browser tile provider; check provider terms, capacity and attribution.                                     |

## Tests and checks

Root checks: `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, `npm test`. Python checks: install `services/ai/requirements-dev.txt`, run `python -m app.ml.train`, `python -m pytest`, and `pip-audit -r services/ai/requirements-dev.txt` from repository root (or `pip-audit -r requirements-dev.txt` from `services/ai`).

The GIS and analytics Mongo integration tests are skipped unless their URI variables are supplied. They drop the named database, so only point them at disposable local/test databases: `MONGODB_GIS_TEST_URI` must end in `land_acquisition_gis_test`; `MONGODB_ANALYTICS_TEST_URI` must end in `land_acquisition_analytics_test`. Do not use production URIs. The regular suite has unit/domain tests; this repository does not yet have a browser-driven E2E suite or complete end-to-end journey coverage.

GitHub Actions runs Node type, lint, formatting, build, tests and production dependency audit; AI model training, pytest and Python dependency audit. Mongo-backed test jobs are not configured because no test database service is included in CI.

## Containers and local Compose

Dockerfiles exist for API, web (Nginx SPA/proxy), and AI. Local dependencies start with `docker compose up -d mongo redis`. Full demonstration stack uses `docker compose --profile app up --build -d`. Compose binds ports to loopback. Container images run Node as non-root and AI as a dedicated non-root user; Nginx serves static assets. Production deployment should use immutable image digests and a supported security-update process.

## Production deployment outline

1. Build and scan images in CI, pin deployment images by digest, and store secrets in a managed secret store.
2. Provision private networked MongoDB with TLS, a least-privilege application account, encrypted backups and tested restore. Use a replica set for managed operational reliability. Do not use the local root account.
3. Provision private encrypted object storage for documents with malware scanning/quarantine, lifecycle/retention policies and restore procedures. Current API storage adapter is local filesystem; this deployment substitution is a required engineering change before real documents.
4. Place API and AI on a private network. Expose the web application through TLS termination/WAF/reverse proxy. Restrict AI ingress to API workloads, keep `/docs` private, set exact `WEB_ORIGIN`, and configure `TRUST_PROXY_HOPS` to the trusted chain.
5. Configure durable shared rate limiting and Socket.IO adapter before multiple API replicas. Establish key rotation, log/audit retention, on-call alerts, capacity limits and incident response.
6. Run migrations/index verification, synthetic smoke tests and an authorized restore test. Roll out gradually; monitor readiness, latency, 4xx/5xx, queue failures, storage and model errors.
7. Do not load actual owner data until row-level scope, complete audit, retention/privacy basis, threat review and external security review are signed off.

There is no production Kubernetes/CloudFormation/Terraform manifest or automatic deploy workflow in this project. CI validates code and dependencies; it does not deploy.

The bundled Nginx content security policy permits the default OpenStreetMap tile hostname. If `VITE_MAP_TILE_URL` changes to another host, add only the required tile/image host to `img-src` and review the policy before deployment.

## Database backup considerations

Back up MongoDB and document storage consistently. Encrypt backups, segregate backup credentials, define retention and deletion policies, keep the PII encryption key in separately protected recovery storage, and perform scheduled restore drills. A Mongo-only backup is insufficient because document binaries are stored separately. Local Docker volumes are not backups.
