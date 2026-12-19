# OLQInsight — Production Deployment & Rollback Checklist (20–50 Candidate Private Beta)

This checklist covers deploying **OLQInsight** across **MongoDB Atlas**, **Render** (Node.js/Express backend), and **Vercel** (Vite/React frontend), along with post-deploy smoke verification and emergency rollback steps.

---

## 1. Pre-Deployment Verification

### A. Automated Verification (Run Locally / in CI Before Promoting)
- [ ] Backend mocked unit suite passes: `npm test --prefix server`
- [ ] Backend real MongoDB integration, process-restart recovery, controlled AI, and 10/25/50 load suite passes: `npm run test:integration --prefix server`
- [ ] Frontend production bundle compiles cleanly: `npm run build --prefix client`
- [ ] Root lint passes with zero errors: `npm run lint`

### B. MongoDB Atlas Configuration
- [ ] Dedicated Atlas cluster provisioned (M0 for early smoke, **M10+ recommended** for 20–50 concurrent beta candidates to avoid shared IOPS throttling).
- [ ] Automated daily snapshots / backups enabled on Atlas (verify restore point exists before rollout).
- [ ] Least-privilege database user (`readWrite` on the `olqinsight` database only).
- [ ] Network Access allowlist configured for Render outbound IPs (or VPC peering if on paid Render + Atlas).
- [ ] Verify production indexes exist after initial deploy (`User.email`, `User.googleId`, `Interview.sessionId`, `Interview.expiresAt` TTL, `InterviewPreparation { user, isLatest, updatedAt }`, `InterviewPreparation { user, piqHash, isLatest }`, `InterviewPreparation { user, generationKey }` sparse unique, `PPDTReport { user, attemptNumber }`, `OIRAttempt { user, submissionId }`).

### C. Render Backend Environment Variables
Verify every variable below in Render → Environment (no secrets committed to git):
- [ ] `NODE_ENV=production`
- [ ] `MONGODB_URI=mongodb+srv://...` (valid Atlas SRV URI with retryWrites=true)
- [ ] `JWT_SECRET` — **>= 32 random characters** (generate via `openssl rand -hex 32`; startup will fail fast on short or placeholder secrets)
- [ ] `JWT_EXPIRES_IN=7d`
- [ ] `ALLOWED_ORIGINS` — exact comma-separated frontend origins (e.g. `https://olqinsight.vercel.app`, no trailing slashes, no wildcards)
- [ ] `GOOGLE_CLIENT_ID` — matches Vercel `VITE_GOOGLE_CLIENT_ID`
- [ ] `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3-flash-preview`
- [ ] `GROQ_API_KEY`, `GROQ_TEXT_MODEL=llama-3.3-70b-versatile`, `GROQ_VISION_MODEL=meta-llama/llama-4-scout-17b-16e-instruct`, `GROQ_WHISPER_MODEL=whisper-large-v3-turbo`
- [ ] Concurrency & queue guardrails tuned for beta tier:
  - `AI_MAX_CONCURRENCY=8` (or `10`–`12` depending on Gemini/Groq tier RPM)
  - `AI_MAX_QUEUE_SIZE=40`
  - `AI_QUEUE_TIMEOUT_MS=15000`
- [ ] `AI_STUDIO_SERVE_CLIENT` unset or `false` (frontend is served by Vercel, not Render).

### D. Vercel Frontend Environment Variables
- [ ] `VITE_API_URL` — exact Render backend origin (e.g. `https://olqinsight-api.onrender.com`, no trailing slash)
- [ ] `VITE_GOOGLE_CLIENT_ID` — matches Render `GOOGLE_CLIENT_ID`
- [ ] `VITE_ENABLE_LIVE_INTERVIEW=false` (optional; set `true` only to expose the preserved experimental 1-v-1 live interview entry buttons on `/piq`)
- [ ] Build Command: `npm run build`, Output Directory: `dist`, Root Directory: `client`.

---

## 2. Deployment Sequence

1. **Database First (MongoDB Atlas)**
   - Confirm Atlas cluster health, backup snapshot taken, and IP allowlist ready.
   - Verify no breaking index conflicts on existing `ppdt_reports` or `oir_attempts` collections before deploying unique `{ user, attemptNumber }` / `{ user, submissionId }` indexes.
2. **Backend (Render)**
   - Root Directory: `server` | Build Command: `npm install` | Start Command: `npm start`
   - Health Check Path: `/ready` (fallback `/health`)
   - Deploy release commit on Render and watch startup logs for:
     - `✅ MongoDB Connected`
     - `Server running on http://0.0.0.0:...`
     - No `JWT_SECRET` or `MONGODB_URI` startup exceptions.
3. **Frontend (Vercel)**
   - Deploy matching release commit on Vercel after Render `/ready` returns HTTP `200`.

---

## 3. Post-Deployment Smoke Checks (Required Before Opening Beta)

Run against production URLs with a dedicated test candidate account (clean up or keep as QA account, never alter real candidate data):

- [ ] **Liveness**: `GET https://<render-url>/health` → `200 { "status": "ok" }`
- [ ] **Readiness**: `GET https://<render-url>/ready` → `200 { "status": "ready", "checks": { "database": { "connected": true }, "auth": { "ready": true }, "ai": { "ready": true } } }`
- [ ] **CORS Enforcement**:
  - Allowed Vercel origin receives `Access-Control-Allow-Origin: https://olqinsight.vercel.app`.
  - Disallowed origin receives `403 CORS_FORBIDDEN`.
- [ ] **Auth Flow**: Register / Login / Google Sign-In / `/api/auth/me` restore / Logout (`tokenVersion` revocation).
- [ ] **Live AI Interview + Restart Resume**:
  - Start interview from PIQ → verify personalized AI question generated.
  - Submit 1 spoken (Whisper) + 1 typed answer → verify deep-dive question triggers cleanly.
  - Refresh browser → verify active interview resumes from MongoDB.
  - End interview → verify OLQ report (`overallScore` + all 9 OLQs) saves cleanly.
- [ ] **PPDT**: Upload real handwritten story JPEG/PNG → verify OCR transcription + 9 OLQ scores + `attemptNumber` incremented.
- [ ] **OIR**: Start 100-question `Hard` test → verify 100 unique questions load and report submits cleanly.

---

## 4. Beta Monitoring & Capacity Guardrails

Monitor during the 20–50 candidate beta:
- **Render Metrics**: Memory usage (< 75% of plan limit), CPU spikes, `HTTP 502/503/504` rates.
- **Logs to watch**:
  - `[AI Fallback]`: Elevated Gemini fallbacks indicate quota/latency issues on Gemini.
  - `AI_OVERLOADED` (`503`): Increase `AI_MAX_CONCURRENCY` slightly only if upstream Gemini/Groq RPM limits allow; otherwise throttle invitations.
  - `[Database Unavailable]` (`503 DB_UNAVAILABLE`): Check Atlas connections/CPU immediately.
- **Rate Limits**:
  - `authLimiter`: 15 auth attempts / 15 min per IP (note: if all 50 beta candidates sit behind one shared campus/institution NAT IP at the exact same moment, login/register rate limit may trigger; pre-check IP diversity or raise `authLimiter` carefully if running a synchronized cohort hall).
  - `authRouteLimiter`: 400 requests / 15 min per authenticated user.

---

## 5. Rollback Checklist

Trigger rollback immediately if `/ready` fails, error rate on core modules exceeds 5%, auth fails, or data corruption is detected:

### Step 1: Roll Back Frontend (Vercel) — ~30 seconds
1. Open Vercel Dashboard → Project → **Deployments**.
2. Locate the last known-good production deployment.
3. Click `...` → **Promote to Production** (Instant Rollback).
4. Verify frontend loads cleanly and points to the active backend API.

### Step 2: Roll Back Backend (Render) — ~1–2 minutes
1. Open Render Dashboard → Service → **Events / Deploys**.
2. Select the previous known-good deploy → click **Rollback to this deploy** (or redeploy prior release commit).
3. Watch Render logs for `✅ MongoDB Connected` and verify `GET /ready` returns `200`.

### Step 3: Database & Schema Safety Verification
- **Forward/Backward Compatibility**:
  - Added fields (`User.ppdtAttemptSeq`, `PPDTReport.provider`, `Interview.evaluation.provider`) are optional/additive; prior backend code ignores unknown fields safely.
  - If a rollback is triggered due to duplicate `{ user, attemptNumber }` index creation errors on legacy pre-beta rows, inspect `ppdt_reports` duplicates before recreating the unique index.
- **Data Restore (Only if data corruption occurred)**:
  1. Put backend in maintenance or scale Render instances to `0` briefly to stop writes.
  2. Restore MongoDB Atlas from the pre-deployment snapshot into a staging cluster first to verify integrity, then promote/restore per Atlas point-in-time recovery.
  3. Bring Render back up and run `/ready` + auth smoke checks.

### Step 4: Emergency Secret / Token Revocation (If `JWT_SECRET` Compromised)
1. Generate a brand-new 32+ byte secret (`openssl rand -hex 32`) and update `JWT_SECRET` in Render.
2. Redeploy Render — all existing JWTs immediately invalidate (candidates re-login seamlessly via login page).
3. If targeting individual compromised accounts without global sign-out, increment `tokenVersion` on the affected `User` document(s) in MongoDB.
