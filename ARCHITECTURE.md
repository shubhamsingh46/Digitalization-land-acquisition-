# National Land Acquisition & Management System — Architecture

**Project:** Real-Time National Land Acquisition & Management System for End-to-End Digital Monitoring and Decision Support  
**Initial scope:** Odisha-focused academic prototype using clearly labeled demonstration data. This document began as a proposed architecture and now records the approved Phase 2–9 implementation baseline, including the separate AI advisory service and MongoDB-backed analytics.

## 1. Repository inspection and assumptions

The initial repository contained only Git metadata. The current codebase now includes the React/Vite UI, Express/Mongoose API, cookie/JWT authentication, RBAC, project/parcel/protected landowner management, and a configurable illustrative workflow engine.

Assumptions for the first build:

- One Odisha-focused deployment using synthetic data entered through the prototype; no demo accounts or records are seeded automatically. District/project scoping can be added as the domain modules mature.
- A modular monolith for the core Node.js API keeps development, deployment, and academic demonstration manageable. AI inference is a separate Python service because its dependencies and lifecycle differ.
- MongoDB is the system of record. Redis, object storage, and Socket.IO are optional infrastructure components with local development substitutes.
- Map layers and boundaries use user-provided/sample GeoJSON. No live government GIS, land records, payment rails, identity provider, or other government API is assumed.
- AI outputs are advisory, carry model/version and confidence metadata, and never approve/reject an acquisition or determine compensation automatically.

## 2. Proposed monorepo structure 

```text
land-acquisition-system/
├── apps/
│   ├── web/                         # React + Vite + TypeScript SPA
│   │   ├── public/
│   │   └── src/
│   │       ├── app/                 # Router, providers, app shell
│   │       ├── components/          # Shared UI and layout components
│   │       ├── features/            # Feature-owned pages, hooks, schemas, API calls
│   │       ├── lib/                 # HTTP client, query client, utilities
│   │       ├── routes/
│   │       └── types/
│   └── api/                         # Express + TypeScript modular monolith
│       └── src/
│           ├── config/              # Environment parsing and service configuration
│           ├── middleware/          # Auth, validation, errors, request context
│           ├── modules/             # Domain modules (routes/controllers/services/repos)
│           ├── shared/              # Cross-module primitives, errors, logger
│           ├── jobs/                # Scheduled/background work
│           ├── realtime/            # Socket.IO setup and event authorization
│           └── server.ts
├── services/
│   └── ai/                          # FastAPI + Python inference service
│       ├── app/                     # Routes, schemas, services, model adapters
│       ├── models/                   # Model metadata; large weights kept outside Git
│       └── tests/
├── packages/
│   ├── contracts/                   # Shared API/event schemas and generated types
│   ├── eslint-config/               # Shared lint rules (only if needed)
│   └── tsconfig/                    # Shared TypeScript configuration
├── database/
│   ├── seeds/                       # Clearly marked synthetic/demo records
│   └── indexes/                     # Index definitions and operational notes
├── infra/
│   ├── docker/                      # Dockerfiles and compose configuration
│   └── ci/                           # CI configuration when introduced
├── docs/                            # User, API, and operational documentation
├── .env.example                     # Names and safe local defaults only
├── package.json                     # Workspace scripts
└── README.md
```

Use a workspace package manager (npm workspaces is sufficient initially). Keep feature code grouped by domain in both frontend and backend. Avoid a shared package for business logic: the browser and server have different trust boundaries. Share only stable contracts and validation schemas that can safely run in both environments.

## 3. System architecture

```mermaid
flowchart LR
  U[Government / project users] -->|HTTPS| WEB[React SPA]
  WEB -->|REST JSON + secure session cookie| API[Express API modular monolith]
  WEB <-->|Socket.IO over authenticated connection| API
  API --> DB[(MongoDB)]
  API -->|private file operations| FILES[Private local storage; managed object storage planned]
  API -. optional cache, rate limits, job coordination .-> REDIS[(Redis)]
  API -->|internal authenticated request| AI[FastAPI AI service]
  AI -->|model inputs and results| API
  API --> LOG[Structured logs / audit records]
```

### Responsibilities and trust boundaries

| Component          | Responsibilities                                                                                                                           | Must not own                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Web SPA            | Dashboards, forms, map visualization, client-side input feedback, query/cache state                                                        | Authorization decisions, authoritative workflow state, secrets, direct database/storage access   |
| Express API        | Authentication, authorization, validation, business rules, workflow transitions, audit trail, file authorization, REST and realtime events | ML training/inference internals; those belong behind the AI service contract                     |
| FastAPI AI service | Document extraction/classification and delay-risk inference behind versioned internal endpoints                                            | User sessions, project workflow decisions, direct user-facing access, authoritative project data |
| MongoDB            | Application records and references, indexes, audit metadata                                                                                | Large document binaries or model weights                                                         |
| Object storage     | Private document binaries and derived files                                                                                                | Publicly addressable sensitive records                                                           |
| Redis (optional)   | Short-lived cache, rate-limit counters, job coordination/pub-sub where needed                                                              | Durable business records or audit history                                                        |

Start with synchronous REST for ordinary work. Use background jobs for OCR, report generation, and other long operations; persist job status so the UI can recover after a reload. Socket.IO should announce authorized changes or job completion, while REST remains the source for loading current state.

## 4. Authentication and authorization

### Authentication

- The Phase 3 API verifies credentials using Argon2id and issues a time-limited HS256 JWT in an HttpOnly, SameSite=Lax cookie. Production uses a Secure `__Host-` cookie; local development uses a localhost-compatible cookie. The JWT secret is validated from environment configuration.
- Each login creates a MongoDB session record with expiry, CSRF token, and revocation timestamp. Every authenticated request verifies the JWT, live session, and active user. Logout, password changes, and account deactivation revoke sessions. The current design does not implement refresh tokens; users sign in again after expiry.
- Cookie-authenticated writes require a same-origin check and a session-bound CSRF token. CORS is restricted to the configured web origin. Never keep session credentials or CSRF tokens in localStorage.
- The browser-provided role is never authoritative. Role and account status are reloaded from MongoDB for each request. Resource-level district/project assignment checks must be added as domain modules are implemented.
- Login and registration are rate limited with per-process memory counters. A shared Redis-backed limiter is required before horizontally scaling the API. Production deployment must enforce HTTPS.
- Public registration creates only a pending Landowner. Administrative roles require authenticated provisioning. A one-time CLI bootstrap can create the initial Super Admin only while the user collection is empty; no credentials or users are seeded by default.

### Authorization

Use deny-by-default, server-enforced RBAC with project and district scope checks. Roles are starting policy groups, not hard-coded UI visibility rules:

| Role                          | Typical scope and permissions                                                   |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `super_admin`                 | System-wide account and administration access                                   |
| `central_government_officer`  | Cross-state oversight and defined user status administration                    |
| `state_government_officer`    | State-scoped oversight (resource scope to be added with domain modules)         |
| `district_collector`          | District-scoped review (resource scope to be added with domain modules)         |
| `land_acquisition_officer`    | Acquisition operations (resource scope to be added with domain modules)         |
| `field_officer`               | Field data capture (resource scope to be added with domain modules)             |
| `project_implementing_agency` | Assigned project participation (resource scope to be added with domain modules) |
| `landowner`                   | Own account and future own parcel/case access                                   |

The current authorization map is intentionally conservative: only explicitly granted account-management permissions are available, and project/district object-level scope is a follow-on requirement before those modules expose real records.

Every request must pass authentication, permission/action check, and resource-scope check. Sensitive actions (approval, compensation status changes, role changes, document access) need an audit record. Approval rules should require an authorized actor, valid current state, and any configured separation-of-duties rule; do not let a client-provided role or status bypass these checks.

## 5. Application modules and dependency direction

| Module                        | Main responsibility                                                               | Depends on                                                            |
| ----------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Identity & access             | Users, sessions, roles, assignments, authorization policy                         | Shared config, audit                                                  |
| Administration & settings     | Organization/district reference data, workflow configuration                      | Identity, audit                                                       |
| Projects                      | Acquisition project metadata, scope, schedule, status                             | Identity, administration, audit                                       |
| Parcels & landowners          | Parcel geometry/identifiers, ownership interests, affected people                 | Projects, identity, documents, audit                                  |
| GIS                           | Spatial query, GeoJSON validation, map-ready features and overlays                | Projects, parcels; MongoDB geospatial indexes                         |
| Workflow & approvals          | Stage transitions, assignments, review comments, decision history                 | Projects, parcels, identity, notifications, audit                     |
| Compensation                  | Valuation inputs, entitlement breakdown, approval and disbursement status         | Parcels/landowners, workflow, documents, identity, audit              |
| Rehabilitation & resettlement | Household/case plans, benefits, milestones, case status                           | Parcels/landowners, projects, workflow, documents, audit              |
| Documents                     | Metadata, private object storage, upload/download authorization, OCR job status   | Identity, projects/parcels, AI, audit                                 |
| AI analysis                   | Extraction/classification requests, model runs, delay-risk forecasts and feedback | Documents or projects, AI service, audit                              |
| Notifications                 | In-app notifications and delivery preferences                                     | Identity, workflow, jobs, realtime                                    |
| Analytics & reports           | Aggregations, export jobs, operational indicators                                 | Projects, workflow, parcels, compensation, R&R; permission filters    |
| Audit                         | Append-only business/security event history                                       | All modules emit events; audit does not call back into domain modules |

Dependency rule: modules call another module through its service interface or an application event, not by importing its database model and mutating it directly. Keep shared code limited to primitives (IDs, errors, logging, contracts). Start as one API deployment; split modules into services only when scale or team ownership justifies the operational cost.

## 6. Land acquisition lifecycle

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted: submit proposal
  Submitted --> UnderReview: assign reviewers
  UnderReview --> Returned: request corrections
  Returned --> Draft: revise and resubmit
  UnderReview --> Approved: required approvals complete
  UnderReview --> Rejected: reason recorded
  Approved --> SurveyAndVerification: initiate parcel survey
  SurveyAndVerification --> Valuation: parcels and interests verified
  Valuation --> CompensationReview: prepare entitlements
  CompensationReview --> CompensationApproved: authorized approval
  CompensationReview --> Valuation: correction requested
  CompensationApproved --> Disbursement: record payment progress
  Disbursement --> RehabilitationAndResettlement: applicable cases opened
  Disbursement --> ClosureReview: no R&R cases remain
  RehabilitationAndResettlement --> ClosureReview: cases and obligations completed
  ClosureReview --> Closed: authorized closure
  Rejected --> [*]
  Closed --> [*]
```

Treat this as an initial configurable workflow, not a statement of statutory procedure. Each transition should be an explicit command validated on the server, recorded with actor/time/reason, and versioned. Track project stage separately from parcel, compensation, and R&R case statuses because they can progress independently. Reopen/cancel paths should be explicit and auditable when introduced.

## 7. Data model and entity relationships

Store document metadata and structured records in MongoDB; keep binary files in private storage. The prototype uses a local private filesystem adapter; managed object storage is a deployment requirement before real documents. Use MongoDB ObjectIds, timestamps, schema validation, references for cross-record links, and denormalized read fields only where query needs justify them. Include `stateCode`/`districtId` and `projectId` on operational records where useful for scoped queries and indexes.

The ER diagram is a conceptual target model for extensibility. It includes planned entities that are not implemented as collections today.

```mermaid
erDiagram
  ORGANIZATION ||--o{ USER_ASSIGNMENT : grants
  USER ||--o{ USER_ASSIGNMENT : receives
  USER ||--o{ SESSION : has
  DISTRICT ||--o{ PROJECT : contains
  PROJECT ||--o{ PARCEL : includes
  LANDOWNER }o--o{ PARCEL : owns
  PROJECT ||--o{ WORKFLOW_CASE : tracks
  WORKFLOW_CASE ||--o{ APPROVAL : requires
  USER ||--o{ APPROVAL : acts
  PARCEL ||--o{ COMPENSATION_CASE : may_have
  LANDOWNER ||--o{ COMPENSATION_CASE : receives
  COMPENSATION_CASE ||--o{ PAYMENT_EVENT : tracks
  PARCEL ||--o{ R_AND_R_CASE : may_affect
  LANDOWNER ||--o{ R_AND_R_CASE : household_or_beneficiary
  PROJECT ||--o{ DOCUMENT : references
  DOCUMENT ||--o{ AI_JOB : analyzes
  PROJECT ||--o{ AUDIT_EVENT : changes
  USER ||--o{ AUDIT_EVENT : performs
  USER ||--o{ NOTIFICATION : receives
```

### Implemented collections

| Collection                                  | Key fields / notes                                                                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                                     | normalized email, display name, Argon2id password hash, one of the supported roles, account status; no plain-text credentials                                         |
| `sessions`                                  | JWT session reference, CSRF token, expiry, and revocation metadata; current phase has no refresh token                                                                |
| `projects`                                  | name, unique identifier, type/description, state/district/village, agency, budget/area, schedule, stage/status, responsible officer, soft-archive timestamp           |
| `parcels`                                   | unique identifier within project, survey/village/district, area/classification, landowner references, acquisition/compensation status, optional GeoJSON Point/Polygon |
| `landowners`                                | AES-256-GCM encrypted name/contact/address, parcel relationships, verification status and document metadata; binary uploads are handled by the document module        |
| `workflowcases` / `workflowaudits`          | configurable stage list and embedded decisions/comments; workflow-specific audit history                                                                              |
| `compensations` / `compensationaudits`      | project/parcel/owner reference, assessment, approval and synthetic payment metadata/action records                                                                    |
| `manageddocuments`                          | metadata, random storage key, version group, digest and review state; files stay in private local storage                                                             |
| `notifications` / `notificationpreferences` | recipient-scoped message/read state and category preferences                                                                                                          |

Analytics uses MongoDB aggregation and is not a stored collection. AI document-analysis results are returned synchronously and are not retained as job records. Current indexes include unique normalized user email; unique project identifier; unique parcel identifier within its project; parcel GeoJSON `2dsphere`; project/location/status compounds; landowner related parcel references; and session expiry TTL.

### Planned entities

District/organization reference data, separate R&R cases, durable AI job/result records, and a comprehensive append-only security/business audit stream are not implemented collections. Add them only with explicit requirements and retention/access policies. District/project assignment scoping is a production release requirement; the prototype still has role-wide access in several modules.

## 8. REST API conventions

- Prefix versioned routes with `/api/v1`; JSON request/response bodies use `camelCase`.
- Use nouns and resource nesting only where it adds clear ownership, e.g. `/projects/{projectId}/parcels`; avoid deeply nested routes.
- Standard operations use `GET`, `POST`, `PATCH`, and `DELETE` only where deletion is appropriate. State changes are explicit commands such as `POST /projects/{id}/submit` and `POST /workflow-cases/{id}/decisions` rather than arbitrary status patches.
- List endpoints support bounded `page`/`limit` or cursor pagination, stable sorting, documented filters, and permission-scoped results. Cap page size and export size.
- Validate params, query, and body at the edge with Zod (or an equivalent shared contract); reject unknown fields for sensitive writes. Publish OpenAPI from route schemas when API implementation begins.
- Use `201 Created` for creation, `200`/`204` for successful operations, `400` for malformed input, `401` unauthenticated, `403` unauthorized, `404` for absent/out-of-scope resources as policy requires, `409` for invalid state/version conflicts, `413` for oversized uploads, `429` for limits, and `5xx` for unexpected failures.
- Return a stable error envelope: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "requestId": "...", "details": [...] } }`. Never return stack traces, secrets, storage keys, or sensitive internal details.
- Support optimistic concurrency (`version`/ETag) on records where concurrent review edits could overwrite each other. Use idempotency keys for retryable external side effects if such integrations are later added.
- Socket.IO event names should be versioned and scoped (e.g. `project.updated.v1`); send minimal payloads and require REST fetch for authoritative details.

Suggested route groups: `/auth`, `/users`, `/admin`, `/districts`, `/projects`, `/projects/:id/parcels`, `/landowners`, `/workflow-cases`, `/compensation-cases`, `/rr-cases`, `/documents`, `/ai-jobs`, `/notifications`, `/analytics`, `/reports`, `/audit-events`, and `/health`.

## 9. Error handling, observability, and audit

- Use one Express error boundary and typed domain errors. Convert known validation, authorization, conflict, and dependency failures into stable API codes; unexpected errors become generic 500 responses.
- Generate a request/correlation ID at ingress and propagate it to MongoDB operations, background jobs, AI requests, logs, and Socket.IO events where applicable.
- Emit structured JSON logs with timestamp, level, request ID, route, actor ID (not credentials), outcome, and duration. Redact cookies, authorization headers, passwords, document contents, tokens, and sensitive PII.
- Separate operational logs from audit events. Logs explain system behavior and rotate by retention policy; audit records capture security-relevant/business actions and use append-only application permissions.
- Add health and readiness checks for API dependencies, but do not disclose configuration or sensitive dependency details publicly. Track API errors/latency, queue/job failures, AI latency/failure rate, and storage errors.
- Give background jobs bounded retries with backoff, a terminal failure state, and a safe way for an authorized user to retry. Avoid silently dropping documents or workflow notifications.

## 10. Security and privacy baseline

- Parse environment variables at startup and fail on missing required secrets. Commit only `.env.example` with placeholders; rotate any exposed credentials.
- Use TLS in deployment, secure cookie flags, strict CORS, Helmet/security headers, request body limits, upload size/type limits, and rate limits on exposed endpoints.
- Enforce authentication, RBAC, scope, and object-level authorization on every read/write; UI hiding is not a security control. Minimize PII in list endpoints, analytics, logs, and AI prompts.
- Validate uploads by size, MIME plus file signature where feasible; generate storage keys server-side, quarantine/scan uploads when possible, and serve private files through short-lived authorized downloads. Never trust a submitted path or public URL.
- Use least-privilege database, storage, and service credentials. Keep AI service private to the application network and authenticate service-to-service calls. Do not send user documents to an external LLM provider unless a later, explicit configuration and data policy permits it.
- Encrypt storage and backups at rest in deployment. Define retention/deletion rules for documents, sessions, PII, AI artifacts, and audit records before using real personal data. Prototype fixtures must be synthetic or safely anonymized.
- Apply CSRF protection for cookie-authenticated writes, prevent mass assignment, use allowlisted sort/filter fields, and ensure exports apply the same row-level permissions as normal screens.
- Treat AI output as untrusted input: schema-validate it, store provenance/model version, show uncertainty, and require a human decision for consequential action.

## 11. Development roadmap

Each milestone is a separate approval/checkpoint; do not automatically start the next phase.

| Milestone                      | Deliverable                                                                                            | Exit condition                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| 0. Architecture approval       | This architecture and scope                                                                            | User approves or revises architecture                                      |
| 1. Foundation                  | Workspace, TypeScript configs, lint/format, environment validation, local Docker services, CI skeleton | Web/API/AI skeletons start locally; health checks work                     |
| 2. Identity and access         | Login/session/logout, roles, assignments, protected app shell, audit baseline                          | Role and project/district scope checks verified                            |
| 3. Project and parcel core     | Project CRUD, parcel/landowner records, synthetic data entry, GeoJSON validation                       | Role-protected list/detail/create/update/archive flows and validation pass |
| 4. Acquisition workflow        | Configured stages, review assignment, transition/approval history, notifications                       | Invalid/unauthorized transitions rejected and audited                      |
| 5. Compensation and R&R        | Case records, entitlements, approval/payment progress, R&R plans                                       | Linked parcel/person cases and status history are usable                   |
| 6. Document management         | Private upload/download, metadata, access control, background processing status                        | Authorized users manage demo documents safely                              |
| 7. AI service                  | FastAPI contracts, OCR/extraction baseline, delay-risk model baseline and evaluation                   | Results versioned, measured, advisory, and human-reviewed                  |
| 8. Analytics and reports       | Permission-aware dashboards, bounded exports, operational indicators                                   | Metrics reconcile with source records and respect scope                    |
| 9. Hardening and demonstration | Accessibility/responsive pass, security review, backup/restore notes, deployment docs, demo script     | Build and agreed checks pass; known limitations documented                 |

## 12. Risks and decisions to revisit

- **Workflow validity:** exact legal/administrative stages, authority, and required approvals must be reviewed with domain stakeholders. The prototype workflow is illustrative.
- **Sensitive data:** landowner records and documents may contain personal information. Keep demo data synthetic and establish privacy/retention requirements before any real data.
- **Map accuracy:** demonstration GeoJSON is not a cadastral source of truth. Document coordinate systems, geometry precision, and provenance.
- **AI usefulness:** delay prediction depends on representative historical data that may not exist. A transparent baseline may be more appropriate than claiming predictive accuracy; report limitations and metrics.
- **Scale:** begin with a single modular API and indexes/aggregation discipline. Nationwide scale may later require tenant partitioning, regional deployment, queue infrastructure, and data residency planning.
- **Availability:** Socket.IO and Redis are optional for local development; the application must remain usable via REST if realtime transport is disconnected.
- **Storage and deployment:** choose an S3-compatible provider and retention controls when deployment needs are known; do not claim an AWS or government integration before it is configured and verified.

## 13. Current implementation and Phase 10 disposition

The implemented repository is in `apps/web`, `apps/api`, and `services/ai`; the proposed `packages/`, `database/`, and `infra/` folders remain design options rather than existing directories. Implemented modules include identity/RBAC, projects/parcels/landowners, workflow, GIS, compensation, private local document handling, in-app/realtime notifications, AI advisory, and Mongo-backed analytics/CSV reporting. Rehabilitation case management, complete security audit events, organization/jurisdiction reference data, and object storage are not complete modules.

Dockerfiles, local full-stack Compose profile, CI checks, environment docs, and readiness/security documentation are now included. This architecture is suitable as a final-year prototype design but is not production approval: project/district row-level authorization, distributed rate limiting, complete audit coverage, managed scanned document storage, and external security/privacy reviews remain release requirements. See `docs/SECURITY.md` and `docs/DEPLOYMENT.md` for findings and rollout requirements.
