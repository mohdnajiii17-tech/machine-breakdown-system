# Audit Report — Machine Breakdown System ("Factory Lock")

No files were changed during this audit. Everything below is read-only analysis.

---

## 1. Project structure

### Root
| Path | Purpose |
|---|---|
| `package.json` | ESM root package. Scripts: `start`/`dev:backend` (`node backend/server.js`), `dev:frontend`, `build:frontend`. Deps: `express`, `mongoose`, `cors`, `dotenv`, `jsonwebtoken`, `bcryptjs`, `serverless-http`. |
| `netlify.toml` | Netlify build/deploy config (see §3). |
| `netlify/functions/api.js` | The only Netlify Function: wraps the Express app with `serverless-http`. |
| `frontend/` | Vite + React SPA (dev port 3000, proxies `/api` → `localhost:5000`). Contains built `dist/`. |
| `backend/` | Express app, models, routes, services, config, seed data. |
| `.netlify/` | Local Netlify CLI state (`siteId`) and build artifacts. Gitignored. |
| `PROJECT_REPORT_FOR_PPT.md` | Presentation/source-of-truth doc describing intended behavior. |
| `.agent/rules/design.md` | Design guidance only. |

### Backend (`backend/`)
| File | Role |
|---|---|
| `app.js` | Creates Express app, enables `cors()` + `express.json()`, calls `connectDB()`, mounts routes, exposes `GET /api/health`. |
| `server.js` | `app.listen(PORT || 5000)` — local entry point only. |
| `config/db.js` | Mongoose connection to `MONGO_URI` (default `mongodb://127.0.0.1:27017/machine_breakdown_db`), 500 ms timeout. Exports `fallbackStore` (in-memory seeded arrays) and `isMongoActive()`. |
| `config/priorityConfig.js` | Tunable priority weights/scores/thresholds. |
| `data/seedData.js` | **Only seed data in the repo** — 5 users, 5 machines, 5 spare parts, 3 historical breakdowns. |
| `middleware/auth.js` | `generateToken` (JWT 24 h), `authenticateToken` (Bearer token **or** `x-demo-user-id`/`x-demo-role` headers), `requireRole` (ADMIN bypasses all). |
| `models/` | 6 Mongoose schemas: `User`, `Machine`, `Breakdown`, `JobCard`, `SparePart`, `AuditLog`. |
| `routes/` | 6 Express routers: auth, machines, breakdowns, job-cards, spare-parts, audit. |
| `services/` | `priorityCalculator`, `repeatedFailureDetector`, `technicianRecommender`, `historyRetriever`, `stateMachineGuard`. |

### Frontend (`frontend/src/`)
- `App.jsx` — role-gated tab layout (`WORKFLOW`, `HEALTH`, `AUDIT`, legal pages).
- `context/AuthContext.jsx` — holds current user + all entities (`machines`, `breakdowns`, `jobCards`, `spareParts`, `auditLogs`); `refreshData()` fetches everything.
- `api/client.js` — single `fetchApi()` helper, base `/api`, sends demo headers from `localStorage`.
- Components: `OperatorView`, `TechnicianView`, `SupervisorView`, `DualMachineLookup`, `QrScanner`, `TechnicianJobCard`, `SupervisorExceptionDashboard`, `MachineStatusBadge`, `StatusStrip`, `ActivityFeed`, `AuditLogView`, `MachineHealthSummary`, legal/404 views.
- No router library — navigation is tab state only (no URLs, no dedicated QR/history pages).

### Netlify folder
- `netlify/functions/api.js` imports `../../backend/app.js` and exports `serverless(app)`, plus a path-normalisation shim that rewrites `/.netlify/functions/api/...` → `/api/...`.
- `netlify.toml`: build `npm run build:frontend`, publish `frontend/dist`, functions `netlify/functions`, Node 20, esbuild, `included_files = ["backend/**"]`, redirect `/api/*` → `/.netlify/functions/api/:splat` (200), SPA fallback `/*` → `/index.html`.

---

## 2. Where data is stored now — and does it persist on Netlify?

**Two layers, chosen at runtime in `config/db.js`:**

1. **MongoDB (Mongoose)** — if `MONGO_URI` connects within 500 ms. Default is a **local** `mongodb://127.0.0.1:27017/machine_breakdown_db`.
2. **`fallbackStore`** — plain JavaScript arrays in process memory, seeded from `backend/data/seedData.js`. Used on any connection failure.

**No JSON files and no SQL database are used.** `backend/data/` contains only `seedData.js`.

**Persistence on Netlify: no, effectively.**
- Netlify cannot reach `localhost:27017`, so unless a cloud `MONGO_URI` is configured it always uses `fallbackStore`.
- `fallbackStore` lives in the Lambda process. On a cold start it re-seeds; across separate role-switch requests (separate invocations) state may or may not be reused, and it is never durable. **Reported breakdowns, locks, job cards, audit logs and stock changes can vanish or reset.**
- Even with a cloud Mongo URI, `connectDB()` is called at module load and **not awaited**, with a 500 ms timeout, and there is no connection caching for warm invocations — so requests can still hit the fallback.
- **No seeding into Mongo:** if a cloud Mongo connects to an empty database, `GET /api/machines` returns `[]`. Login still works only because `authRoutes` falls back to `fallbackStore.users`.

---

## 3. How the backend is deployed

**Yes — Express is wrapped as a Netlify Function.** `netlify/functions/api.js` does `serverless(app)` and Netlify redirects all `/api/*` traffic to `/.netlify/functions/api/:splat`. The same `backend/app.js` runs locally via `backend/server.js` on port 5000.

So it is **both**:
- **Local:** plain Express server (`npm start`).
- **Netlify:** serverless Express (one function, `serverless-http`), with the Express routes unchanged.

Deployment caveats:
- `connectDB()` runs per cold start and is not awaited → race with the first request.
- No `pg`/Supabase dependencies exist yet (`grep` found none).
- `bcryptjs` is installed but never used; login has no password.
- CORS is wide open (`cors()`), and `JWT_SECRET` has a hard-coded fallback.
- The `x-demo-user-id`/`x-demo-role` header path is accepted in all environments, so anyone can claim `SUPERVISOR`/`ADMIN`.

---

## 4. Existing routes, models, auth/middleware, features

### API routes (actual)
| Method | Path | Guard |
|---|---|---|
| GET | `/api/health` | none |
| GET | `/api/auth/demo-users` | none |
| POST | `/api/auth/login` | none (no password) |
| GET | `/api/machines` | authenticated |
| POST | `/api/machines` | OPERATOR/SUPERVISOR/ADMIN |
| GET | `/api/machines/lookup/:query` | authenticated |
| GET | `/api/machines/:machineId` | authenticated (returns machine + history + repeat analysis) |
| GET | `/api/breakdowns` | authenticated |
| POST | `/api/breakdowns` | OPERATOR/SUPERVISOR/ADMIN |
| GET | `/api/breakdowns/:breakdownId/recommended-technicians` | authenticated |
| GET | `/api/job-cards` | authenticated |
| POST | `/api/job-cards/assign` | SUPERVISOR/ADMIN |
| PUT | `/api/job-cards/:jobId/stage` | TECHNICIAN/SUPERVISOR/ADMIN |
| POST | `/api/job-cards/:jobId/spare-part` | TECHNICIAN/SUPERVISOR/ADMIN |
| POST | `/api/job-cards/:jobId/flag-unavailable-part` | TECHNICIAN/SUPERVISOR/ADMIN |
| POST | `/api/job-cards/:jobId/supervisor-inspection` | SUPERVISOR/ADMIN |
| GET | `/api/spare-parts` | authenticated |
| GET | `/api/audit` | authenticated (latest 100) |

There is **no** user-management route, no notification route, no history/export route, and no QR endpoint. `PROJECT_REPORT_FOR_PPT.md` documents `PUT /:id/inspect`, which does not match the actual `POST /supervisor-inspection`.

### Models
`User` (no password field), `Machine` (8-state status + lock fields), `Breakdown` (priority, repeated-failure, 8-status), `JobCard` (stages, checklist, parts, inspection), `SparePart`, `AuditLog` (action enum, actor, prev/new state).

### Auth / middleware
- JWT with role claims; `requireRole` with ADMIN universal access.
- **No password verification**, no user CRUD, no refresh/rotation, no rate limiting, no input validation library, no central Express error handler.
- Role checks are route-level only; they are **not** enforced inside the state machine.

### Feature checklist

| Feature | Status | Notes |
|---|---|---|
| **Roles** | ✅ Exists (partial) | `OPERATOR`, `TECHNICIAN`, `SUPERVISOR`, `ADMIN`. **No `INSPECTOR` role** — Supervisor both dispatches and approves. |
| **Machine lock on breakdown** | ✅ Exists (not atomic) | `POST /api/breakdowns` sets `MAINTENANCE_LOCKED`, `digitalLockActive=true`, `activeLockId`, timestamp. Persists only in Mongo mode. No guard against a second report on an already-locked machine. |
| **Technician assignment** | ✅ Exists | `POST /api/job-cards/assign` + `technicianRecommender` (skill/machine/availability/workload). |
| **Inspection approval** | ⚠️ Partial | `POST /supervisor-inspection`; pass → `AVAILABLE`, lock cleared; reject → `UNDER_MAINTENANCE`. But: no inspector role, no check that status is `INSPECTION_REQUIRED`, no completeness validation, and `supervisorPin` is **accepted and ignored** by the backend. |
| **Audit log** | ⚠️ Partial | Model + `GET /api/audit`; entries written for register/lock/assign/stage/parts/inspection. Not immutable, not guaranteed (no transaction/rollback if a later write fails), and lost with in-memory fallback. Some events aren't logged (e.g. a distinct `BREAKDOWN_REPORTED` entry). |
| **Notifications** | ❌ Missing | No model, route, service, or UI. "Supervisor notified" is only copy text; `ActivityFeed` is a passive audit view. |
| **History** | ⚠️ Partial | `historyRetriever` populates `JobCard.surfacedHistory` at assignment; Health view charts 90-day breakdowns; `/api/machines/:machineId` returns history but the frontend never calls it. No dedicated history page/export. |
| **QR page** | ⚠️ Partial | `QrScanner.jsx` + `DualMachineLookup.jsx` embedded in the operator form (scan / parse / register unknown machine). No standalone QR page/route, no QR generation/label printing, no server-side QR endpoint. |

---

## 5. What's missing or broken vs the goal

Goal: *operators report → machine locks automatically → technicians repair → only an inspector approves return to Running → audit trail and history.*

1. **No durable persistence (biggest blocker).** Netlify runs on `fallbackStore`; state resets per cold start. The whole workflow cannot be trusted across invocations.
2. **State machine is only partially enforced.** `stateMachineGuard` is called **only** in `POST /job-cards/assign`. Breakdown creation writes `MAINTENANCE_LOCKED` directly (skipping `BREAKDOWN_REPORTED`), job completion writes `INSPECTION_REQUIRED` directly (skipping `REPAIR_COMPLETED`), and inspection pass writes `AVAILABLE` directly (skipping `INSPECTION_APPROVED`). So the "no illegal jumps" guarantee is not real.
3. **"Only an inspector can approve" is not enforced.** Any `SUPERVISOR`/`ADMIN`, or any caller sending demo headers claiming that role, can approve. The PIN shown in the UI is never validated server-side.
4. **No separation of duties.** The same Supervisor dispatches and performs the inspection — contradicting "only an inspector".
5. **Duplicate/racy lock state.** Backend doesn't reject a breakdown report when the machine is already locked; frontend-only disable. Two concurrent requests can create two active tickets/locks.
6. **Audit not authoritative.** No transactions, no append-only constraint, no rollback; in-memory logs disappear. `AuditLog` documents are mutable.
7. **No notifications** (in-app, email, SMS, webhook).
8. **Data-source bugs in Mongo mode.** `machineRoutes GET /:machineId` reads `fallbackStore.spareParts`; `breakdownRoutes recommended-technicians` reads `fallbackStore.users` — so recommendations/staff use seed data, not the DB.
9. **No DB bootstrap/seed for a real database.** Connecting to an empty Mongo yields no machines/parts.
10. **Serverless DB handling is unsafe.** `connectDB()` not awaited, 500 ms timeout too short for a remote DB, no pooled/cached connection strategy.
11. **Security gaps.** Passwordless login, demo headers accepted in production, default JWT secret, open CORS, unescaped `RegExp` in machine lookup, no input validation/error middleware.
12. **Terminology mismatch.** UI calls `AVAILABLE` "Running"; the goal uses "Running". Harmless but worth aligning.
13. **No full history timeline/page**, no audit export, no pagination on list endpoints.

---

## 6. Recommended smallest plan — Supabase Postgres while reusing Express + routes + models

### Guiding principle
Keep `backend/app.js`, all `routes/*`, all `services/*`, the frontend, and the Netlify Function exactly as they are. Replace **only the persistence layer**. Today every route already has an `if (isMongoActive()) { … } else { … }` branch, so there is a natural seam: implement that branch as a Postgres-backed repository and leave the in-memory fallback for local/offline demo.

Add **one dependency: `pg`**. No ORM, no Prisma — raw SQL keeps this smallest and avoids rewriting models.

### Phase 0 — Supabase setup (no app code)
1. Create the Supabase project; copy the **connection pooler** string (serverless requires the pooler, not the direct 5432 host).
2. Add Netlify env vars: `DATABASE_URL` (pooler, `?sslmode=require`), `JWT_SECRET`, optional `DB_MODE=postgres`.
3. Create `backend/db/schema.sql` (tables below) and run it once in the Supabase SQL editor.

### Phase 1 — Schema (mirror the 6 Mongoose models)
Use text IDs as primary keys (matching current `userId`, `machineId`, `breakdownId`, `jobId`, `partId`, `logId`) and `JSONB` for nested objects so the existing object shapes are preserved with no route rewriting.

| Table | PK | Key columns / nested JSONB |
|---|---|---|
| `users` | `user_id` | `name`, `email`, `role` (incl. new `INSPECTOR`), `skills text[]`, `is_available`, `active_workload_count`, `assigned_machines text[]` |
| `machines` | `machine_id` | `name`, `category`, `line_location`, `criticality`, `status`, lock fields, `last_maintenance_date`, `total_breakdowns_count`, `health_score` |
| `breakdowns` | `breakdown_id` | `machine_id`, `reported_by`, symptom, `notes`, `photo_url`, priority fields, `priority_factors jsonb`, `status`, `assigned_technician_id`, `repeated_failure_flag`, `repeated_failure_details jsonb` |
| `job_cards` | `job_id` | refs, `job_stage`, `surfaced_history jsonb`, `checklist jsonb`, texts, `parts_used jsonb`, unavailable flags, `supervisor_inspection jsonb`, `start_time`, `completion_time` |
| `spare_parts` | `part_id` | name, category, stock, threshold, cost, `compatible_machine_categories text[]`, bin |
| `audit_logs` | `log_id` | timestamp, actor id/name/role, action type, machine/breakdown, prev/new state, details |

Constraints that fix real bugs (cheap, high value):
- `unique (machine_id) where status <> 'CLOSED'` on `breakdowns` → **one active ticket per machine**.
- FK from breakdown/job-card/audit → machines/users.
- `audit_logs`: trigger that raises on `UPDATE`/`DELETE` → **append-only**.
- `created_at`/`updated_at` defaults.

### Phase 2 — Data access layer (`pg`, no ORM)
1. `backend/config/pg.js`: a small pool (`max: 2–3` for serverless), `query()` and `withTransaction()` helpers, and `isPgActive()`.
2. `backend/repositories/`: one module per model with the handful of functions routes need, e.g.
   - `usersRepo`: `findAll`, `findByUserId`, `findByRole`, `incrementWorkload`
   - `machinesRepo`: `findAll`, `findByMachineId`, `findByQuery`, `insert`, `lockForBreakdown`, `update`
   - `breakdownsRepo`, `jobCardsRepo`, `sparePartsRepo`, `auditLogsRepo`
   - Each returns **camelCase plain objects** matching today's Mongoose `lean()` shape, so `historyRetriever`, `priorityCalculator`, `technicianRecommender`, and the frontend need **zero changes**.
3. Replace the `if (isMongoActive())` blocks in the 6 route files with `if (isPgActive()) { repo… } else { fallbackStore… }`. Keep the Mongoose imports removed or behind a flag.
4. Keep `serverless-http` as-is; `pg` bundles cleanly with esbuild.

### Phase 3 — Transactions for multi-write operations (required, not optional)
Wrap each write endpoint in a single transaction so a lock can never half-apply:
- report breakdown → insert breakdown + update machine + audit
- assign → job card + machine + breakdown + workload + audit
- stage/complete → job card + machine + breakdown + audit
- spare-part → job card + stock + audit
- inspection → job card + machine + breakdown + workload + audit

### Phase 4 — Enforce the workflow (small but essential fixes)
1. Call `isValidStateTransition()` on **every** machine status change; write canonical states (`MAINTENANCE_LOCKED → TECHNICIAN_ASSIGNED → UNDER_MAINTENANCE → REPAIR_COMPLETED → INSPECTION_REQUIRED → INSPECTION_APPROVED → AVAILABLE`).
2. Add `INSPECTOR` to the role enum and restrict `supervisor-inspection` to `INSPECTOR` (+ ADMIN if desired). Optionally rename the route to `/inspection`.
3. Validate `supervisorPin` server-side, and require all checklist items verified before `passed: true`.
4. Reject a breakdown report if the machine already has an active ticket/lock.
5. Fix Mongo-mode fallback reads in `machineRoutes` and `breakdownRoutes`.
6. Await `connectDB()`/pool init on first request (or warm-up), and remove the 500 ms Mongo timeout once on Postgres.

### Phase 5 — Seed + deploy
1. `backend/db/seed.sql` (idempotent, `ON CONFLICT DO NOTHING`) with the existing 5 users / 5 machines / 5 parts / 3 historical breakdowns.
2. Add `npm run db:init` (runs schema + seed via `pg`).
3. Set `DATABASE_URL` in Netlify, redeploy, verify `/api/health` and a full report → assign → repair → inspect cycle.

### What stays untouched
Frontend, React components, `AuthContext`, `services/*`, route URLs and response shapes, `serverless-http` wrapper, local fallback demo. **Estimated change surface:** ~1 new config file, ~6 repository files, 1 schema SQL, 1 seed SQL, edits inside the 6 existing route files, `package.json` (+`pg`), plus the small enforcement fixes in Phase 4.

### Deliberately deferred (not needed for the goal)
Notifications (would be a 7th table + route), standalone QR page / QR generation, full history timeline UI, password auth, audit export — all can follow once persistence and the inspection gate are solid.

---

**One decision before any edits:** the plan above is the recommended "Supabase + repository adapter" path. The only genuinely smaller alternative is pointing the existing `MONGO_URI` at a free MongoDB Atlas cluster (one env var, no code) — but it does **not** meet the Supabase/Postgres requirement and keeps the current Mongoose bugs.

Approve the Supabase Postgres plan as written (Phases 0–5), or start with a narrower slice (Phases 0–3 only, leaving role/enforcement changes for a second pass)?
