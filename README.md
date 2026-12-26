# CampusDrive Cloud

CampusDrive is a complete multi-tenant file storage dashboard built for the CampusDrive Cloud Hackathon 2026 Problem 3. It uses React + Vite on the frontend, Express on the backend, Supabase PostgreSQL for metadata, Supabase Storage for files, and JWT authentication.

##  Live Deployment

- **Frontend:** https://campusdrive-frontend-2p1vv6w7m-bhuvi-0d3d.vercel.app
- **Backend API:** https://campusdrive-1nkz.onrender.com
- **Health Check:** https://campusdrive-1nkz.onrender.com/health

The frontend is deployed on Vercel, the backend on Render, and the database and file storage are powered by Supabase.

## Features

- Email/password signup and login with JWT
- Workspaces (tenants) with owner and member roles
- Invitation codes with expiry and usage limits
- Strict tenant isolation on every protected API
- PDF, PNG, JPG/JPEG and DOCX uploads (15 MB per file)
- 15 MB physical storage quota per workspace
- SHA-256 deduplication (identical files share one Storage object)
- Latest 3 versions retained, with restore
- 10-minute share links
- Activity logs for uploads, downloads, shares, restores and deletions
- Storage usage dashboard and usage-by-type chart
- Inline PDF and image previews
- Responsive React dashboard
- Health endpoint, validation, error handling and tests

## Project structure

```text
CampusDrive/
├── backend/          Express API
├── frontend/         React + Vite app
├── database/         Complete PostgreSQL schema and RPC functions
├── docs/             API, architecture and deployment docs
├── README.md
└── .env.example
```

## Quick start

### 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a project.
2. Open **SQL Editor**, paste the contents of `database/schema.sql`, and run it.
3. Open **Storage**, create a private bucket named `files`.
4. Copy the project URL, the `service_role` key and the `anon` key from **Project Settings → API**.

> The `service_role` key must only be used by the backend. Never expose it in the frontend or commit it to Git.

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
# Edit .env with your Supabase URL, service role key and a long JWT secret
npm install
npm run dev
```

The API runs at `http://localhost:5000`. Verify it with:

```bash
curl http://localhost:5000/health
```

### 3. Configure the frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The app runs at `http://localhost:5173`.

### 4. Create sample accounts

You can use the UI, or run these requests after the backend is running:

```bash
# Owner account
curl -X POST http://localhost:5000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Aarav Owner","email":"owner@campusdrive.test","password":"Password123!"}'

# Member account
curl -X POST http://localhost:5000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Meera Member","email":"member@campusdrive.test","password":"Password123!"}'
```

Then log in as the owner, create a workspace, open **Workspace settings**, create an invitation code, log in as the member, and join using that code.

## Environment variables

### Backend (`backend/.env`)

| Variable | Description |
| --- | --- |
| `PORT` | API port, default `5000` |
| `NODE_ENV` | `development` or `production` |
| `FRONTEND_URL` | Frontend origin used for CORS and share links |
| `JWT_SECRET` | Long random string (32+ characters) |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `7d` |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role secret |
| `SUPABASE_STORAGE_BUCKET` | Private bucket name, default `files` |
| `TENANT_QUOTA_BYTES` | Quota per tenant, default `15728640` (15 MB) |
| `MAX_FILE_SIZE_MB` | Per-file limit, default `15` |

### Frontend (`frontend/.env`)

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Backend API base URL, e.g. `http://localhost:5000/api` |

## Available scripts

### Backend

```bash
npm run dev      # start with nodemon
npm start        # production start
npm test         # Vitest + Supertest
```

### Frontend

```bash
npm run dev      # Vite dev server
npm run build    # production build
npm run preview  # preview production build
npm test         # Vitest
```

## Deployment

### Backend on Render

1. Push the repository to GitHub.
2. In Render, choose **New → Web Service** and select the repo.
3. Set **Root Directory** to `backend`.
4. Build command: `npm install`
5. Start command: `npm start`
6. Add all backend environment variables. Set `FRONTEND_URL` to your Vercel URL.
7. Deploy and copy the Render URL.

### Frontend on Vercel

1. Import the repository in Vercel.
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Vite**.
4. Build command: `npm run build`
5. Output directory: `dist`
6. Add `VITE_API_URL=https://your-render-service.onrender.com/api`.
7. Deploy.

After Vercel gives you a domain, update `FRONTEND_URL` on Render and redeploy the backend so CORS and share links use the correct origin.

## How the tricky parts work

### Strict tenant isolation

Every protected route uses `authenticate` and `requireTenant`. `requireTenant` looks up a row in `tenant_members` for the JWT user and the `:tenantId` URL parameter. Every database query also includes `.eq('tenant_id', tenantId)`. The database has RLS enabled with no public policies, so the anon key cannot read these tables at all.

### Quota and concurrency

Quota changes happen inside PostgreSQL functions. The functions lock the tenant row with `SELECT ... FOR UPDATE`, recalculate physical usage, and reject uploads that exceed 15 MB. An advisory lock on `(tenant_id, SHA-256)` prevents two simultaneous deduplicated uploads from creating duplicate Storage objects.

### Versions

Each logical file has rows in `file_versions`. Only the newest three are kept. When a fourth version is added, the oldest version is removed and its Storage object reference count is decremented. If the reference count reaches zero, the physical object is deleted and quota is released.

### Deduplication

The backend computes SHA-256 before uploading. If the same hash and size already exist in the tenant, the existing Storage object is reused and no extra quota is charged. Reference counts keep the object alive until every logical file/version that uses it is gone.

## Testing notes

Backend tests use Vitest and Supertest. The health test does not need a database. Validation tests cover file type and password rules. Frontend tests cover formatting helpers. A real end-to-end test requires Supabase credentials and a configured `files` bucket; those are external configuration, not bundled secrets.

## API documentation

See [docs/API.md](docs/API.md). Architecture and diagrams are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Deployment details are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Security notes

- Keep `SUPABASE_SERVICE_ROLE_KEY` and `JWT_SECRET` in environment variables only.
- The Storage bucket is private. All file reads go through the API, which checks membership first.
- Share links are random, expire after 10 minutes and only expose one file.
- Passwords are hashed with bcrypt.
- Helmet, CORS allow-listing and rate limiting are enabled.
