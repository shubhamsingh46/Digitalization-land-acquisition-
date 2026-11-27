# API overview

The API is an Express 5 modular monolith. JSON routes use `/api/v1`, camelCase request fields and the shared error envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check the submitted values and try again.",
    "requestId": "...",
    "details": []
  }
}
```

List responses generally wrap records and pagination metadata in `data`. Unexpected failures return a generic `500`; raw exceptions are not returned. Inputs are parsed with Zod schemas. Use `/api/v1/health/live` for process liveness and `/api/v1/health/ready` for Mongo readiness.

## Authentication

Authentication uses a signed JWT in an HttpOnly cookie plus a revocable Mongo session. Unsafe browser requests require the in-memory CSRF token in `X-CSRF-Token` and an exact configured Origin. The API never returns the JWT in JSON. See security notes for limitations of process-local limits and current row scope.

| Method   | Path                              | Purpose                                     |
| -------- | --------------------------------- | ------------------------------------------- |
| POST     | `/auth/register`                  | Create a pending Landowner account          |
| POST     | `/auth/login`                     | Start session                               |
| POST     | `/auth/logout`                    | Revoke current session                      |
| GET      | `/auth/me`                        | Current user and CSRF token                 |
| GET      | `/auth/csrf`                      | Refresh CSRF token                          |
| PATCH    | `/auth/profile`, `/auth/password` | Update own profile/password                 |
| GET/POST | `/auth/users`                     | List/create accounts, permission-controlled |
| PATCH    | `/auth/users/:userId/status`      | Change account status                       |

## Route groups

All routes below are prefixed by `/api/v1` and require authentication unless noted.

| Module                  | Main routes                                                                                                                           | Notes                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Projects/parcels/owners | `GET/POST /projects`, `GET/PUT /projects/:id`, `POST /projects/:id/archive`, `/projects/:id/parcels`, `/parcels`, `/landowners`       | Project lists support bounded filters/pagination; sensitive owners use role permission gates and encrypted fields. |
| Workflow                | `/projects/:id/workflow`, `/workflow/pending-approvals`, `/projects/:id/workflow/stages/:stageKey/{approve,reject,resubmit,comments}` | Explicit stage commands; roles and current stage validated server-side. Defaults are illustrative only.            |
| Compensation            | `/compensation`, `/compensation/:id/submit`, `/compensation/:id/decision`, `/compensation/:id/demo-payment`                           | Demo payment recording only.                                                                                       |
| Documents               | `GET/POST /documents`, `/documents/:id/download`, `/documents/:id/review`                                                             | Private storage, size/type checks and permission-checked download; no public URLs.                                 |
| Notifications           | `/notifications`, `/notifications/:id/read`, `/notifications/preferences`                                                             | Socket.IO sends user-scoped events; REST is authoritative.                                                         |
| AI                      | `/ai/delay-predictions`, `/ai/documents/:id/analyze`, `/ai/projects/:id/decision-support`                                             | Permission-checked, internal service token, timeout and process-local rate limit. Advisory only.                   |
| Analytics               | `/analytics/dashboard`, `/analytics/reports/{projects,compensation,districts,delay-risk}.csv`                                         | Mongo aggregation, bounded export size, permission check and export limiter.                                       |

## API conventions and constraints

- IDs are Mongo ObjectIds. Unknown request fields are rejected on sensitive writes.
- Project/parcel queries cap page sizes; geometry accepts GeoJSON Point and Polygon coordinates in WGS84 longitude/latitude order. Map queries cap the feature count.
- CSV exports are bounded and escape formula-leading cells. They are not PDF reports.
- `401` means unauthenticated; `403` permission/origin rejected; `409` domain conflict; `413` payload too large; `429` rate limited. Clients should use `requestId` when reporting an issue.
- No generated OpenAPI document exists yet. FastAPI has interactive docs at `/docs` when directly exposed in development; do not expose it publicly by default.
