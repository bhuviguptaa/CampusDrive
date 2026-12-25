# Deployment Guide

## Prerequisites

- Supabase project
- Render account for the API
- Vercel account for the frontend
- GitHub repository containing this project

## 1. Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run the full `database/schema.sql`.
3. In **Storage**, create a private bucket named `files`.
4. In **Project Settings → API**, copy:
   - Project URL
   - `service_role` key (backend only)
   - `anon` key (not needed by this app, but safe to keep)
5. Do not create public Storage policies. All access is through the API.

## 2. Backend on Render

1. Push the project to GitHub.
2. In Render: **New → Web Service**, connect the repository.
3. Root Directory: `backend`
4. Runtime: Node
5. Build Command: `npm install`
6. Start Command: `npm start`
7. Health Check Path: `/health`
8. Add environment variables:

```text
NODE_ENV=production
PORT=5000
FRONTEND_URL=https://your-app.vercel.app
JWT_SECRET=<64 random characters>
JWT_EXPIRES_IN=7d
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service role key>
SUPABASE_STORAGE_BUCKET=files
TENANT_QUOTA_BYTES=15728640
MAX_FILE_SIZE_MB=15
```

9. Deploy and test `https://your-service.onrender.com/health`.

## 3. Frontend on Vercel

1. Import the same repository.
2. Root Directory: `frontend`
3. Framework Preset: Vite
4. Build Command: `npm run build`
5. Output Directory: `dist`
6. Environment variable:

```text
VITE_API_URL=https://your-service.onrender.com/api
```

7. Deploy.

## 4. CORS and share links

After Vercel gives you a domain:

1. Set `FRONTEND_URL` on Render to the Vercel URL.
2. Redeploy the backend.

This value is used for CORS and for generated share links.

## 5. Post-deployment checks

- `GET /health` returns `status: ok`.
- Sign up creates an account.
- Create a workspace.
- Upload a PDF under 15 MB.
- Download it and confirm the activity log.
- Upload 4 versions and confirm only 3 remain.
- Restore an older version.
- Create a share link and open it in a private window.
- Wait 10 minutes and confirm the link returns `410`.
- Invite a second account and confirm it cannot access a different workspace.

## Local production build

```bash
cd frontend
npm ci
npm run build
npm run preview

cd ../backend
npm ci
npm start
```

The backend never writes permanent files to local disk. Multer uses memory storage, and all file bytes live in the Supabase Storage bucket.
