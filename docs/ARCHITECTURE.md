# Architecture

CampusDrive is a three-tier application: a React SPA, an Express API, and Supabase for both PostgreSQL metadata and private object storage.

![CampusDrive architecture](./architecture.svg)

```mermaid
flowchart LR
  subgraph Browser
    U[Student / Owner]
    FE[React + Vite SPA<br/>Vercel]
  end

  subgraph Render
    API[Express API<br/>JWT + tenant middleware]
    RPC[PostgreSQL RPC functions]
  end

  subgraph Supabase
    DB[(PostgreSQL<br/>metadata + quota + versions)]
    ST[(Private Storage bucket<br/>actual PDF/PNG/JPG/DOCX)]
  end

  U --> FE
  FE -->|HTTPS + JWT| API
  API -->|service role| DB
  API -->|service role| ST
  API -->|atomic RPC| RPC
  RPC --> DB
  FE -->|public expiring token| API
```

## Request flow

1. The user logs in and receives a JWT signed by the backend.
2. Every protected request includes the JWT and a `tenantId`.
3. `authenticate` verifies the token and loads the user.
4. `requireTenant` checks `tenant_members` for `(tenantId, userId)`.
5. Every query also includes `.eq('tenant_id', tenantId)`.
6. File bytes only move through the backend or a short-lived public share token. The Storage bucket is private.

## Why the backend owns all Storage access

The browser never receives the Supabase service-role key. Uploads are buffered in memory (never written to the server's disk), validated, hashed, uploaded to Storage, then registered in PostgreSQL. Downloads are streamed through Express after the membership check.

## Data model

- `users`: account and bcrypt password hash.
- `tenants`: workspace, owner, 15 MB quota, physical bytes used.
- `tenant_members`: `(tenant, user)` membership and `owner`/`member` role.
- `invitations`: code, expiry, max uses, current uses.
- `storage_objects`: one row per unique physical object in a tenant, keyed by `(tenant_id, sha256, size_bytes)`, with a `ref_count`.
- `files`: logical file and its current version metadata.
- `file_versions`: latest three versions, each pointing at a `storage_object`.
- `share_links`: random token and expiry.
- `activity_logs`: immutable audit trail.

## Atomic quota and version control

Quota updates are not done with read-then-write logic in JavaScript. They happen inside `register_file`, `register_version`, `restore_version` and `delete_file` PostgreSQL functions:

- `SELECT ... FOR UPDATE` on the tenant row serialises competing quota changes.
- A transaction-scoped advisory lock on `(tenant_id, sha256)` makes deduplication race-safe.
- New physical objects increment `storage_used_bytes`; deduplicated objects only increment `ref_count`.
- Deleting/pruning decrements `ref_count`; when it reaches zero the object is removed, quota is released, and the backend deletes the Storage path.

This gives safe concurrency without a separate job queue.

## Version pruning

When a fourth version is uploaded, the oldest is deleted in the same transaction. The response includes any orphaned Storage paths so the backend can remove them from Supabase Storage after the transaction commits. Restoring a version creates a new version number that references the old physical object, so history is never rewritten.

## Tenant isolation and RLS

RLS is enabled on all tables with no anon policies. The backend uses the service-role key, which bypasses RLS but is protected by `authenticate` + `requireTenant` and tenant-scoped queries. Even if someone obtains the public anon key, they cannot query the tables directly.

## Main folders

```text
backend/
  src/app.js                 Express app and route mounting
  src/middleware/auth.js     JWT, tenant membership, owner checks
  src/controllers/           Auth, tenant, file, share, activity logic
  src/services/storage.js    Supabase Storage wrapper
  database/schema.sql        Tables, indexes, RPC functions, RLS
frontend/
  src/context/               Auth, tenant and toast state
  src/pages/                 Dashboard, Files, Activity, Workspace, Share
  src/api/client.js          Fetch wrapper with JWT and binary downloads
```
