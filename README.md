# Factory Lock — Smart Machine Breakdown & Maintenance Coordination

A full-stack maintenance-control system for factory equipment. Operators report a
breakdown, the machine is digitally locked, a supervisor dispatches a technician,
the technician repairs it, and an independent safety inspector releases the lock
after a 5-point pre-restart inspection.

The API persists to PostgreSQL (Supabase-compatible) and keeps an in-memory demo
store for local development when no database is configured.

## Workflow

```
Operator report
   -> machine MAINTENANCE_LOCKED + breakdown LOCKED
Supervisor assigns technician
   -> machine TECHNICIAN_ASSIGNED + job card START
Technician starts / repairs / completes
   -> machine UNDER_MAINTENANCE -> INSPECTION_REQUIRED
Inspector passes or rejects
   -> pass: INSPECTION_APPROVED -> AVAILABLE, breakdown CLOSED
   -> reject: UNDER_MAINTENANCE, job card returns to ACTION
```

A machine can only have one non-CLOSED breakdown at a time. Duplicate reports are
rejected by both the application state machine and a PostgreSQL partial unique
index.

## Roles

| Role | Responsibilities |
| --- | --- |
| `OPERATOR` | Report breakdowns, view machine history |
| `TECHNICIAN` | Work assigned job cards, log spare parts, complete repairs |
| `SUPERVISOR` | Dispatch/assign technicians, monitor delays, audit and history |
| `INSPECTOR` | Pass or reject pre-restart safety inspections |
| `ADMIN` | Universal access |

Only `INSPECTOR` and `ADMIN` can pass or reject an inspection, and the technician
who performed the repair can never approve their own work.

## Local quick start (in-memory demo)

```powershell
npm run install:all
npm run dev:backend
```

In a second terminal:

```powershell
npm run dev:frontend
```

Open <http://localhost:3000>. The Vite dev server proxies `/api` to
`http://localhost:5000`.

Without `DATABASE_URL`, the API uses an in-memory seed store. Password login still
works, but data resets when the server restarts.

### Demo accounts

Every seeded account uses the password `Demo@1234`.

| Role | Email |
| --- | --- |
| Operator | `alex.operator@factory.com` |
| Technician | `david.vance@factory.com` |
| Supervisor | `marcus.supervisor@factory.com` |
| Inspector | `priya.inspector@factory.com` |
| Admin | `admin@factory.com` |

Change a password after seeding:

```powershell
npm run db:set-password -- USR-OP-01 "NewStrongPassword"
```

### Optional demo role switcher

Set `DEMO_MODE=true` in `.env` **for local development only**. This enables the
top-bar role switcher and accepts `x-demo-user-id` / `x-demo-role` headers. It is
always disabled when the API runs in production, even if the variable is set.

## PostgreSQL / Supabase setup

1. Create a Supabase project.
2. Open **SQL Editor** in the Supabase dashboard.
3. Run `backend/db/schema.sql`.
4. Run `backend/db/seed.sql`.

Both files are idempotent and safe to re-run.

Or apply them from the terminal:

```powershell
# Put DATABASE_URL in .env first (see below), then:
npm run db:init
```

`npm run db:init` applies the schema and seed, then prints the demo password
reminder. For this command, use the direct Postgres connection or the Session
pooler (not the transaction pooler), because it runs multi-statement DDL.

### Environment variables

Copy `.env.example` to `.env` and fill in the values:

```dotenv
DATABASE_URL=postgresql://postgres:YOUR-PASSWORD@db.YOUR-PROJECT.supabase.co:5432/postgres?sslmode=require
JWT_SECRET=replace-with-a-long-random-string
DEMO_MODE=false
CORS_ORIGIN=https://your-site.netlify.app
INSPECTION_PIN=1910
PG_POOL_MAX=3
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Production | PostgreSQL/Supabase connection string. Missing in dev falls back to memory; missing or unreachable in production fails startup. |
| `JWT_SECRET` | Production | Signs 24-hour login tokens. Production fails startup if unset. |
| `DEMO_MODE` | No | `true` enables demo headers/role switcher in development only. |
| `CORS_ORIGIN` | No | Comma-separated allowed origins. Same-origin Netlify deployments do not need it. |
| `INSPECTION_PIN` | Production | PIN required to release a machine lock. Development defaults to `1910`; production inspects return `503` if unset. |
| `PG_POOL_MAX` | No | Postgres pool size, default `3`. |

Supabase requires TLS. Local Postgres can opt out with `?sslmode=disable` in the
connection string.

## Netlify deployment

The repository includes `netlify.toml`:

- Build command: `npm run build:frontend`
- Publish directory: `frontend/dist`
- Functions directory: `netlify/functions`
- `pg` is externalized for the esbuild function bundle

Set these variables in **Site settings -> Environment variables**:

```
DATABASE_URL=...
JWT_SECRET=...
INSPECTION_PIN=...
CORS_ORIGIN=https://your-site.netlify.app
DEMO_MODE=false
```

Production startup fails fast when `JWT_SECRET` is missing or `DATABASE_URL` is
missing/unreachable, so the deployed API never silently serves demo data.

## API overview

| Method | Endpoint | Access |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Public — email/user ID + password + selected role |
| `GET` | `/api/auth/config` | Public — runtime flags |
| `GET` | `/api/machines` | Authenticated |
| `GET` | `/api/machines/:machineId/history` | Authenticated |
| `POST` | `/api/machines` | Operator, Supervisor, Admin |
| `POST` | `/api/breakdowns` | Operator, Supervisor, Admin |
| `GET` | `/api/breakdowns/:breakdownId/recommended-technicians` | Authenticated |
| `POST` | `/api/job-cards/assign` | Supervisor, Admin |
| `PUT` | `/api/job-cards/:jobId/stage` | Assigned Technician, Supervisor, Admin |
| `POST` | `/api/job-cards/:jobId/spare-part` | Assigned Technician, Supervisor, Admin |
| `POST` | `/api/job-cards/:jobId/inspection` | Inspector, Admin |
| `GET` | `/api/notifications` | Authenticated (own notifications) |
| `PUT` | `/api/notifications/:id/read` | Authenticated (own notifications) |
| `GET` | `/api/audit` | Authenticated |
| `GET` | `/api/health` | Public — DB and demo-mode status |

## Tests

### In-memory fallback (no database)

```powershell
npm run test:cycle
```

This covers password login, demo-header rejection, report/lock, duplicate
rejection, assignment authorization, repair stages, inspector-only approvals,
self-approval denial, rejection/rework/pass, notifications, audit actions, and
machine history.

### PostgreSQL

With `DATABASE_URL` set and the schema applied:

```powershell
npm run db:init
npm run test:cycle
npm run test:audit
```

`npm run test:audit` proves that `UPDATE` and `DELETE` on `audit_logs` are rejected
by the database trigger.

## Security properties

- Passwords are hashed with bcrypt (10 rounds); no plaintext passwords are stored.
- Login issues a 24-hour JWT; API routes require `Authorization: Bearer <token>`.
- Demo headers are accepted only when `DEMO_MODE=true` and never in production.
- Production fails startup if `JWT_SECRET` is missing or the database is not
  reachable.
- CORS is restricted with `CORS_ORIGIN`; same-origin Netlify requests need no
  CORS headers.
- Audit logs are append-only via the `trg_audit_logs_append_only` trigger.
- One active breakdown per machine is enforced by
  `uq_breakdowns_active_machine`.
- Report and assignment operations use transactions and row locks to prevent
  double locking or double dispatch.
- Inspections require `INSPECTION_PIN` and are limited to `INSPECTOR`/`ADMIN`.
- A repairing technician cannot approve their own work.

## Project structure

```
backend/
  app.js                 Express app, CORS, startup, error handling
  config/                env, Postgres pool, in-memory seed store
  db/                    idempotent schema.sql, seed.sql, init/password scripts
  middleware/auth.js     JWT + demo-mode authentication and role gates
  repositories/          Postgres/fallback data access with camelCase mapping
  routes/                auth, machines, breakdowns, job cards, parts, audit, notifications
  services/              priority, repeated-failure, history, technician recommendation
  tests/                 full-cycle and audit-immutability tests
frontend/
  src/api/client.js      Bearer token / demo header API client
  src/context/           auth, session, and shared state
  src/components/        role views, login, notifications, machine history
  src/App.jsx            auth gating and role-based navigation
netlify/functions/api.js Serverless entry point
```
