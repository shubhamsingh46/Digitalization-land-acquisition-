# Database schema overview

MongoDB/Mongoose is the prototype system of record. Schemas use timestamps, explicit enums/limits and references. Binary documents are stored outside MongoDB; only metadata/checksum/storage key is persisted. Real personal information must not be loaded into this prototype.

## Entity overview

```mermaid
erDiagram
  USER ||--o{ SESSION : owns
  USER ||--o{ PROJECT : responsible_or_created
  PROJECT ||--o{ PARCEL : contains
  LANDOWNER }o--o{ PARCEL : related_by_ids
  PROJECT ||--|| WORKFLOW_CASE : tracks
  USER ||--o{ WORKFLOW_CASE : assigned_or_actor
  PROJECT ||--o{ COMPENSATION_CASE : has
  PARCEL ||--o{ COMPENSATION_CASE : assessed_for
  LANDOWNER ||--o{ COMPENSATION_CASE : beneficiary
  PROJECT ||--o{ DOCUMENT : references
  LANDOWNER ||--o{ DOCUMENT : may_reference
  USER ||--o{ NOTIFICATION : receives
  WORKFLOW_CASE ||--o{ AUDIT_RECORD : records
```

## Collections

| Collection                                                                                                                                                                    | Important fields and relationships                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `users`                                                                                                                                                                       | normalized unique email, display name, Argon2id hash (`select:false`), immutable role, account state, timestamps                        |
| `sessions`                                                                                                                                                                    | user reference, CSRF token, expiration/revocation; expiry index supports cleanup                                                        |
| `projects`                                                                                                                                                                    | unique identifier, type, geography strings, budget/required area, dates, status/stage, responsible/creator user refs, optional boundary |
| `parcels`                                                                                                                                                                     | project ref, project-scoped identifier, survey/location/classification/status, owner reference IDs, optional GeoJSON geometry           |
| `landowners`                                                                                                                                                                  | AES-256-GCM encrypted name/contact/address values, verification/doc metadata, parcel references; never returned as raw ciphertext       |
| `workflowcases`                                                                                                                                                               | project ref, configurable ordered stages, current state, assignment/decision/comment history                                            |
| `workflowaudits`                                                                                                                                                              | workflow actor, action, reason, request ID, timestamp; records workflow transitions/comments                                            |
| `compensations` / `compensationaudits`                                                                                                                                        | project/parcel/owner refs, assessment, approval/status and synthetic payment/action metadata                                            |
| `manageddocuments`                                                                                                                                                            | related entity, random storage key, size/type/hash, category/status/version group and reviewer metadata                                 |
| `notifications` / `notificationpreferences`                                                                                                                                   | recipient, category, safe message, related project, read state and preferences                                                          |
| Names are inferred from Mongoose model definitions; physical collection names follow Mongoose pluralization. Workflow audit records are not a comprehensive system audit log. |

Document-analysis output is returned synchronously and is not stored as an AI job/result collection in the current implementation.

## Indexes and query behavior

- User email unique; project identifier unique; parcel identifier unique within a project.
- Project compound indexes support archive/status/geography/type filters and start-date sorting; text search index supports project search.
- Parcel geometry has a `2dsphere` index and project/status/location indexes support the map/list routes.
- Session expiry is indexed for cleanup; unique and relationship indexes are declared in model schemas.
- Analytics are aggregation pipelines over operational collections. Measure these against representative, synthetic scale data before raising caps or adding workload; a MongoDB replica set and managed monitoring are not included.

## Data protection

Landowner PII is authenticated-encrypted in application code with a 256-bit key. Key rotation needs an explicit migration; encrypted data is unrecoverable if the key is lost. Backups must be encrypted and tested for restore. Document files are private on local disk/volume and downloaded through API authorization. Current broad role authorization is not equivalent to district/project row-level isolation; see [security findings](SECURITY.md).
