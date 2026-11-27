<<<<<<< HEAD
# National Land Acquisition & Management System

An Odisha-focused academic prototype for digital monitoring and decision support across illustrative land-acquisition workflows. Use synthetic demonstration records only. This repository does not connect to government identity, land-record, cadastral, payment, or other government systems; its workflow defaults are not legal guidance.

## Project health

The repository contains a React/Vite web app, Express/Mongoose API, separate FastAPI advisory service, test suites, and local Docker/CI configuration. It is **not certified or represented as production-ready**. Production use is blocked until organizational/project-level authorization scopes, durable shared rate limiting, comprehensive audit coverage, managed document storage and scanning, and a threat/privacy review are completed. Current security controls and known limitations are in [Security and readiness](docs/SECURITY.md).

## Architecture

```mermaid
flowchart LR
  Browser[Browser: React SPA] -->|HTTPS + HttpOnly session cookie + CSRF token| API[Express REST API]
  Browser <-->|Authenticated Socket.IO| API
  API --> Mongo[(MongoDB system of record)]
  API --> Files[Private document storage]
  API -->|Internal token; bounded timeout| AI[FastAPI OCR and advisory service]
  API -. future distributed limits / realtime adapter .-> Redis[(Redis)]
```

The core business API is a modular monolith. Python AI dependencies and model lifecycle stay in a separate service. MongoDB stores structured data; uploaded documents are stored privately by random key and served through permission-checked API routes. Redis is present in local Compose but is not yet connected to application rate limiting or Socket.IO. See [architecture](ARCHITECTURE.md), [API overview](docs/API.md), and [database schema](docs/DATABASE.md).

## Repository layout

```text
apps/web/                 React, Vite, TypeScript SPA
apps/api/                 Express, TypeScript, Mongoose API
services/ai/              FastAPI OCR and ML advisory service
docs/                     API, schema, AI, security and deployment guides
.github/workflows/ci.yml  CI build, type, tests and dependency audits
docker-compose.yml        Local MongoDB/Redis and optional app stack
```

## Prerequisites

- Node.js 24 and npm 10+ (the workspace declares supported Node versions).
- Python 3.13+ for the AI service and its tests.
- Docker Desktop with Docker Compose v2 for local MongoDB/Redis or full-stack containers.
- Tesseract OCR for local PNG/JPEG extraction; the AI container installs it. PDF text extraction works through pypdf; scanned-PDF OCR is not implemented.

## Local installation (host processes)

1. Copy `.env.example` to `.env`. Set MongoDB local credentials (use URL-safe characters for the local Compose URI), a unique JWT secret, a 64-hex-character PII encryption key, and one shared AI token. Do not commit `.env`.

   PowerShell examples:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   Copy-Item .env.example .env
   ```

   Use the base64url output for `AUTH_JWT_SECRET` and `AI_SERVICE_TOKEN` / `AI_INTERNAL_SERVICE_TOKEN` (the two AI values must match), and the hex output for `PII_ENCRYPTION_KEY`. Changing the PII key without a planned re-encryption makes existing encrypted owner records unreadable.

2. Install JavaScript packages: `npm ci`.
3. Start local infrastructure: `docker compose up -d mongo redis`.
4. In separate terminals, run `npm run dev:api` and `npm run dev:web`.
5. Set up the AI service if using its features:

   ```powershell
   py -3.13 -m venv services/ai/.venv
   services/ai/.venv/Scripts/python -m pip install -r services/ai/requirements-dev.txt
   cd services/ai
   .venv\Scripts\python -m app.ml.train
   .venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
   ```

   The trainer generates synthetic data, a model artifact and an evaluation report locally; these artifacts are ignored by Git.

6. To provision the first Super Admin in a development environment, set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` and optional `BOOTSTRAP_ADMIN_NAME` in `.env`, then run `npm run bootstrap:admin`. The command is disabled outside `NODE_ENV=development`, creates an account only when no Super Admin exists, refuses an email already used by another account, and hashes the password with Argon2id. Remove bootstrap values after use. This is an operator-controlled local command, not government identity integration.

Local URLs: web `http://localhost:5173`, API liveness `http://localhost:4000/api/v1/health/live`, API readiness `http://localhost:4000/api/v1/health/ready`, AI liveness `http://localhost:8000/health/live`. The web static health file is `/health.json`.

## Full-stack local containers

After configuring `.env` and ensuring the Mongo password is URL-safe, build and run all application services:

```sh
docker compose --profile app up --build -d
```

Open `http://localhost:8080`. MongoDB, Redis, API, and AI ports are bound to loopback for local development; the browser reaches API and Socket.IO through Nginx. The API persists private documents in a named local volume. Stop with `docker compose --profile app down`; `docker compose down -v` also deletes local database/document volumes.

## Checks

```sh
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run build
npm test
cd services/ai
python -m pip install -r requirements-dev.txt
python -m app.ml.train
python -m pytest
pip-audit -r requirements-dev.txt
```

Mongo integration tests are opt-in and destructive to a specifically named disposable database. See [testing and deployment](docs/DEPLOYMENT.md) before setting `MONGODB_GIS_TEST_URI` or `MONGODB_ANALYTICS_TEST_URI`. These checks do not replace threat modeling, data-protection review, external penetration testing, backup restoration drills, or operational acceptance.

## Documentation

- [Architecture and module boundaries](ARCHITECTURE.md)
- [API overview and conventions](docs/API.md)
- [Database entities and indexes](docs/DATABASE.md)
- [AI model, OCR and limits](docs/AI_MODEL.md)
- [Security review and known blockers](docs/SECURITY.md)
- [Environment variables, testing and deployment](docs/DEPLOYMENT.md)

## Prototype boundaries

- All data and model targets are synthetic demonstration data; no real cadastral coordinates or landowner records are supplied.
- AI estimates and extracted fields can be wrong; a human must review them. AI does not decide legal eligibility or approve decisions.
- Demo compensation records do not show verified payments.
- District/state/project-level data scopes, full audit-event coverage, external object storage, malware scanning, shared distributed limits, backup automation, and a complete browser-driven E2E suite remain future work.
- Detailed limitations are maintained in [security/readiness](docs/SECURITY.md), [database](docs/DATABASE.md), and [AI model documentation](docs/AI_MODEL.md).
=======
# Digitalization-land-acquisition-
>>>>>>> 8508b87c1c115276b1c5fd8ba3048d92a88320ec
