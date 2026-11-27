# Security review and readiness report

This is a source-level engineering review and hardening pass, not an independent penetration test or legal/privacy certification. `npm audit --omit=dev --audit-level=high` and the pinned Python dependency audit are expected CI checks. The initial Node production dependency audit reported zero findings, but the final recheck could not reach `registry.npmjs.org` because DNS was unavailable. The local Python environment still has older vulnerable packages installed; the Python pins were upgraded to fixed/current releases, but installation and the final audit could not reach PyPI from this environment. These dependency checks remain unverified until CI or another online environment completes them.

## Controls present

- Argon2id password hashes; password field excluded by default; session JWT in HttpOnly cookie; revocable DB session; production `__Host-` Secure cookie; SameSite=Lax and CSRF token on unsafe cookie-authenticated operations.
- Zod validation at the API boundary; strict schemas for sensitive writes; Mongoose casting/schema validation; allowlisted sorts, bounded pagination, bounded JSON and upload sizes.
- Role/permission middleware; sensitive landowner endpoints require explicit permission; owner values are encrypted at rest at the application field layer, and parcel/map responses avoid owner names/contact data.
- Exact-origin credentialed CORS, mutation Origin check, Helmet, reduced server banner, production HTTPS-origin and TLS Mongo URI checks, secrets validation, configurable bounded proxy-hop trust.
- Upload file allowlist and signature inspection, server-generated storage names, private local storage, no public document URLs, authorized streaming downloads, request no-store policy.
- Login/registration IP limits and per-authenticated-user AI/upload/export limits; generic login failure for missing, inactive, or invalid credentials; dummy password hash reduces account-enumeration timing differences.
- Structured request logs omit query strings/IP and unexpected logs omit exception text. Error responses do not reveal stack traces, database errors or provider responses.
- Node API npm production audit and Python `pip-audit` in CI.

## Release blockers and remaining risk

1. **No row-level jurisdiction/project scope.** Government roles with landowner permission can access records across the prototype; RBAC does not enforce state, district, agency, or project assignments. Implement and test object-level scoping before real users or PII.
2. **Audit coverage is incomplete.** Workflow decisions and compensation history have domain records, but there is no append-only security audit stream covering login/session/account changes, sensitive owner reads/exports, document downloads, project edits, admin actions, and AI access. Add a policy-defined audit trail with access/retention controls.
3. **Rate limits are process-local.** They reset on restart and do not coordinate between replicas. Redis exists in Compose but is not wired as a shared limiter/socket adapter. Use a shared store, tune limits, and add abuse monitoring before horizontal deployment.
4. **Document storage is local.** No managed encrypted object storage, malware scanning/quarantine, retention workflow, storage backup/restore, or disaster recovery test. Use private encrypted storage with scanning and short-lived authorized delivery before handling sensitive documents.
5. **CSRF/Cookie deployment assumptions.** SameSite=Lax plus Origin and CSRF checks are suitable for the same-site UI/API proxy pattern. Reassess for cross-site deployment, alternate clients, custom domains, proxies, and load balancers. Set `TRUST_PROXY_HOPS` to the exact trusted proxy count only.
6. **Logging/observability/audit retention** need operational policies, centralized secret-aware log collection, alerting and retention configuration. Verify no request/body logging is added by the host proxy.
7. **No external assurance.** No third-party penetration test, threat model sign-off, dependency container scan, privacy impact assessment, disaster-recovery drill, or load test was run here.
8. **AI governance.** Model is trained on synthetic targets; no real-world accuracy claim is supported. External LLM provider mode can transmit extracted text and remains disabled by default.

## Areas checked

| Area                             | Review result                                                                                                                                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication/passwords/cookies | Secure primitives present; generic error and dummy hash added. Login rate limiter is memory-only.                                                                                               |
| Authorization/landowner privacy  | Role permissions and encrypted owner values exist; jurisdiction/project data scope is a release blocker.                                                                                        |
| Validation/injection/XSS         | Zod and Mongoose models bound inputs; no raw HTML rendering identified in source scan. Continue to treat text/AI output as untrusted.                                                           |
| CORS/CSRF                        | Exact configured origin, unsafe-method Origin check, CSRF token and secure production cookie configuration. Same-site deployment required unless reviewed.                                      |
| Uploads                          | Type/signature and size limits, private generated names; local-only persistence and no malware scanner remain.                                                                                  |
| Secrets/data exposure            | Environment validation and safe error handling; operator must supply unique secrets. Logs deliberately avoid query values and raw exception text.                                               |
| Audit                            | Workflow-specific audit only; complete security/business audit event coverage missing.                                                                                                          |
| Performance                      | Bounded project pages, map feature count, report row count and selected compound/geospatial indexes. No load benchmark run.                                                                     |
| UI                               | Removed inert global search/module overview controls, a permanent unread dot and a static “Operational” claim; labeled the workspace as DEMO. Full assistive-tech and device matrix not tested. |

## Go/no-go

Suitable for an academic demonstration with synthetic data after checks pass. **Not ready for production or real landowner documents/PII** until blockers 1–4 and required organizational/privacy/security reviews are closed.
