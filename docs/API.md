# CampusDrive API Reference

Base URL (local): `http://localhost:5000`

All protected endpoints expect:

```http
Authorization: Bearer <jwt>
```

Tenant endpoints also include `:tenantId` in the URL. The API checks that the authenticated user is a member of that tenant before running any query.

## Common errors

| Status | Meaning |
| --- | --- |
| 400 | Validation failed or unsupported file |
| 401 | Missing, invalid or expired JWT |
| 403 | Not a member of this tenant, or owner-only action |
| 404 | Resource not found |
| 409 | Duplicate email or conflict |
| 410 | Invitation or share link expired |
| 413 | File or workspace quota exceeded |
| 500 | Unexpected server error |

Error body:

```json
{ "error": "Human readable message", "details": [{ "field": "email", "message": "..." }] }
```

---

## Health

### `GET /health`

Public. Checks that the API process is alive.

```json
{
  "status": "ok",
  "service": "campusdrive-api",
  "timestamp": "2026-12-25T08:40:00.000Z",
  "environment": "production"
}
```

---

## Authentication

### `POST /api/auth/signup`

```json
{
  "name": "Aarav Owner",
  "email": "owner@campusdrive.test",
  "password": "Password123!"
}
```

Response `201`:

```json
{
  "token": "jwt...",
  "user": { "id": "uuid", "name": "Aarav Owner", "email": "owner@campusdrive.test" }
}
```

### `POST /api/auth/login`

```json
{ "email": "owner@campusdrive.test", "password": "Password123!" }
```

Response `200`: same shape as signup.

### `GET /api/auth/me`

Protected. Returns the current user.

---

## Tenants / workspaces

### `POST /api/tenants`

Creates a workspace and makes the current user its owner.

```json
{ "name": "CSE Final Year Project" }
```

### `GET /api/tenants`

Lists all workspaces the current user belongs to, including their role.

```json
{
  "tenants": [
    { "id": "uuid", "name": "CSE Final Year Project", "role": "owner", "storage_used_bytes": 0, "storage_quota_bytes": 15728640 }
  ]
}
```

### `GET /api/tenants/:tenantId`

Returns workspace details and the current user's role.

### `GET /api/tenants/:tenantId/members`

Returns workspace members:

```json
{
  "members": [
    { "id": "uuid", "name": "Meera Member", "email": "member@campusdrive.test", "role": "member", "joinedAt": "..." }
  ]
}
```

### `POST /api/tenants/:tenantId/invitations`

Owner only.

```json
{ "maxUses": 10, "expiresInHours": 168 }
```

Response `201`:

```json
{
  "invitation": {
    "id": "uuid",
    "code": "CD-AB12CD34",
    "expires_at": "2027-01-01T12:00:00.000Z",
    "max_uses": 10,
    "uses": 0
  }
}
```

### `GET /api/tenants/:tenantId/invitations`

Owner only. Lists active invitation codes.

### `POST /api/tenants/accept-invitation`

Protected, but no tenant ID is needed because the code identifies the tenant.

```json
{ "code": "CD-AB12CD34" }
```

Response:

```json
{
  "tenant": { "id": "uuid", "name": "CSE Final Year Project", "role": "member" },
  "alreadyMember": false
}
```

---

## Files

Uploads use `multipart/form-data` with a field named `file`.

Allowed types: `.pdf`, `.png`, `.jpg`, `.jpeg`, `.docx`. Maximum 15 MB per file.

### `GET /api/tenants/:tenantId/files`

Returns all files in the workspace.

### `POST /api/tenants/:tenantId/files`

Uploads a new file and creates version 1.

```bash
curl -X POST http://localhost:5000/api/tenants/TENANT_ID/files \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@report.pdf"
```

Response `201`:

```json
{
  "file": { "id": "uuid", "name": "report.pdf", "current_version": 1, "size_bytes": 483920 },
  "version": { "id": "uuid", "version_number": 1 },
  "deduplicated": false
}
```

If the same SHA-256 and size already exist in the tenant, `deduplicated` is `true` and no extra quota is charged.

### `GET /api/tenants/:tenantId/files/:fileId/download`

Streams the current file with `Content-Disposition: attachment`. Logs a `download` activity.

### `GET /api/tenants/:tenantId/files/:fileId/preview`

Streams the current PDF or image inline. DOCX files are not previewable in the browser.

### `DELETE /api/tenants/:tenantId/files/:fileId`

Deletes the logical file and all versions. Orphaned Storage objects are removed and quota is released.

### `POST /api/tenants/:tenantId/files/:fileId/versions`

Uploads a new version of an existing file. Same file-type rules apply.

```bash
curl -X POST http://localhost:5000/api/tenants/TENANT_ID/files/FILE_ID/versions \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@report-v2.pdf"
```

Returns the new version. The oldest version beyond the latest three is pruned automatically.

### `GET /api/tenants/:tenantId/files/:fileId/versions`

Returns up to the latest three versions, newest first, with `isCurrent` flags.

### `POST /api/tenants/:tenantId/files/:fileId/versions/:versionId/restore`

Restores an older version by creating a new current version that points at the old content. This is safe because physical objects are reference-counted.

---

## Share links

### `POST /api/tenants/:tenantId/files/:fileId/share`

Creates a random link valid for 10 minutes.

```json
{
  "token": "random-token",
  "expiresAt": "2026-12-25T08:55:00.000Z",
  "shareUrl": "http://localhost:5173/share/random-token"
}
```

Logs a `share` activity.

### `GET /api/share/:token`

Public. Returns file metadata if the link is still valid.

```json
{
  "file": { "name": "report.pdf", "mimeType": "application/pdf", "sizeBytes": 483920, "version": 3 },
  "expiresAt": "2026-12-25T08:55:00.000Z",
  "downloadUrl": "/api/share/random-token/download"
}
```

Returns `410` after expiry and `404` for an unknown token.

### `GET /api/share/:token/download`

Public with a valid token. Streams the file and logs a `share_download` activity with no user ID.

---

## Storage dashboard

### `GET /api/tenants/:tenantId/storage`

```json
{
  "usedBytes": 3120000,
  "quotaBytes": 15728640,
  "remainingBytes": 12608640,
  "percentUsed": 19.8,
  "fileCount": 7,
  "byType": { "pdf": 2400000, "image": 500000, "docx": 220000 },
  "maxFileSizeBytes": 15728640
}
```

`usedBytes` is physical storage after deduplication, not the sum of logical file sizes.

---

## Activity logs

### `GET /api/tenants/:tenantId/activity?limit=50`

Returns newest events first. `limit` is capped at 100.

Actions: `upload`, `version_upload`, `download`, `share`, `share_download`, `restore`, `delete`, `invite`, `join`.

```json
{
  "activity": [
    {
      "id": "uuid",
      "action": "upload",
      "file_name": "report.pdf",
      "metadata": { "size": 483920, "deduplicated": false },
      "created_at": "2026-12-25T08:40:00.000Z",
      "user": { "id": "uuid", "name": "Aarav Owner", "email": "owner@campusdrive.test" }
    }
  ]
}
```
