# MACHINE BREAKDOWN & MAINTENANCE COORDINATION SYSTEM — Full Project Report for PPT
**Project Name:** Smart Machine Breakdown and Maintenance Coordination System (aka “Factory Lock”)
**Repo:** machine-breakdown-system | **Version:** 1.0.0 | **Date:** Oct 2026
**Purpose of this document:** Single source of truth to build a 12–15 slide presentation (title, problem, demo, architecture, data, algorithms, UI, safety, deployment, future).

---
## 1. EXECUTIVE SUMMARY (Use for Slide 1-2)
- Industrial web platform that digitizes **Lockout/Tagout (LOTO – OSHA 1910.147)** + breakdown workflow.
- Operator reports fault in 1-tap (QR/manual) → system **auto-calculates priority, flags repeated failures, engages digital maintenance lock** → Supervisor sees exception dashboard + **rule-based technician recommendations** → assigns **ready-made Job Card** with history, checklist → Technician logs findings/actions/parts (5 stages) → Supervisor does **5-point pre-restart safety inspection (with PIN + notes)** → lock released, machine AVAILABLE, full **audit trail**.
- Stack: **React 18 + Vite + Tailwind + Recharts + html5-qrcode + lucide-react** (frontend, port 3000) + **Node Express 4 + Mongoose 8 + JWT + serverless-http** (backend, port 5000) + **MongoDB (with in-memory fallbackStore for demo)** + **Netlify serverless deployment**.
- Design language: **Industrial control-panel + lockout-tag look** — bg #0E0F11, surface #17191C, accent safety-yellow #FFC400, status-only colors (locked #E5322D, repair amber, inspect blue #3D8BFD, running #2FBF71). Fonts: Barlow Condensed/IBM Plex Sans/IBM Plex Mono. 1px borders, radius ≤4px, hazard stripes on locked banners, mobile-first 375px, 56px tap targets.

## 2. PROBLEM STATEMENT (Slide 3)
- Paper/phone breakdown reporting = delays, lost history, wrong priority.
- No formal software lock → risk of restart during repair (safety violation).
- Technician assignment by gut-feel, not skills/workload/history.
- No spare-part linkage → repeat visits, downtime.
- No pre-restart inspection enforcement → audit failures.
- No centralized audit/MTTR analytics for preventive maintenance.
- Target users: Operators (line), Technicians (mech/elect/hydraulic/PLC), Supervisors/EHS, Admin.

## 3. OBJECTIVES & SCOPE
**Objectives:**
1. <60-sec breakdown report via QR/manual.
2. Deterministic auto-prioritization (0-100 score → CRITICAL/HIGH/MEDIUM/LOW).
3. Enforce 8-state safety state-machine, no illegal jumps.
4. Auto-surface history + repeated-failure (3+ in 90 days) + technician ranking.
5. Structured Job-Card execution with parts deduction.
6. Mandatory 5-point inspection before unlock.
7. Immutable audit log (15 action types) + health dashboard.
**In-scope:** 5 machines, 5 users, 5 parts, breakdown/job-card/spare/audit modules, QR register, health charts, dark/light theme.
**Out-of-scope (future):** IoT sensor auto-trigger, predictive ML, ERP/SAP sync, native mobile, multi-plant.
---
## 4. SYSTEM ARCHITECTURE (Slide 4)
- Frontend React SPA (Vite :3000, proxy /api to :5000) talks via central fetchApi with demo headers.
- Backend Express app.js mounts /api/auth, /machines, /breakdowns, /job-cards, /spare-parts, /audit, /health.
- Services: priorityCalculator, repeatedFailureDetector, technicianRecommender, historyRetriever, stateMachineGuard.
- DB: Mongoose MongoDB with fallbackStore (seed users/machines/parts/history) on 500ms timeout fail.
- Netlify: publish frontend/dist, serverless function wraps app.js, rewrites /.netlify path to /api, SPA fallback.
- Globals: AuthContext holds machines/breakdowns/jobs/parts/logs + 1-click role switcher. App.jsx gates tabs by role.
---
## 5. USER ROLES & WORKFLOW (Slide 5)
- OPERATOR Alex Rivera USR-OP-01: DualMachineLookup (QR/manual/quick-select) + SymptomPicker (7 symptoms) + notes + confirm modal -> POST /breakdowns -> LOTO lock. Guard OPERATOR/SUPERVISOR/ADMIN, must be AVAILABLE.
- SUPERVISOR Marcus Brody USR-SUP-01: live table + StatusStrip + ActivityFeed, assign via GET recommended-technicians -> POST /job-cards/assign (JOB-id + history + checklist), 5-point inspection modal (5 toggles + notes + PIN) -> PUT inspect.
- TECHNICIAN David Vance MECH/HYD + Elena Rostova ELEC/PLC: work-order tabs -> START/FINDING/ACTION/PARTS_USED/COMPLETED, log parts deduct stock or flag missing.
- ADMIN System Admin: universal access bypass.
- State chain: AVAILABLE->BREAKDOWN_REPORTED->MAINTENANCE_LOCKED->TECHNICIAN_ASSIGNED->UNDER_MAINTENANCE->REPAIR_COMPLETED->INSPECTION_REQUIRED->INSPECTION_APPROVED->AVAILABLE.

---
## 6. DATA MODELS (Slide 6)
- User: userId, name, email, role OPERATOR/TECHNICIAN/SUPERVISOR/ADMIN, skills MECH/ELEC/HYD/PLC, isAvailable, workloadCount, assignedMachines.
- Machine: machineId CNC-07 etc, name, category, lineLocation, criticality HIGH/MED/LOW, status 8-state, digitalLockActive, activeLockId LOTO-KEY, timestamps, totalBreakdownsCount, healthScore.
- Breakdown: breakdownId BKD, machineId, reportedBy, symptom enum 7 + label, notes/photoUrl, score 0-100, tier CRITICAL/HIGH/MED/LOW, factors, status 8-state REPORTED..CLOSED, techId, repeatedFlag+details.
- JobCard: jobId JOB, breakdown/machine/tech/supervisor refs, stage START/FINDING/ACTION/PARTS_USED/COMPLETED, surfacedHistory, checklist 5 items, findings/action text, partsUsed, missingFlag, inspection object, start/completion time.
- SparePart: partId, name, category, stock, minThreshold, unitCost, compatibleCategories, binLocation.
- AuditLog: logId AUD, timestamp, actor id/name/role, actionType 15-enum, machineId, breakdownId, prev/new state, details.
- Seeds: 5 users, 5 machines (CNC-07 HIGH 78, PRESS-02 HIGH 65, ROBOT-01 HIGH 92, CONVEYOR-04 MED 84, MOLDING-09 LOW 88), 5 parts (Bearing 8, Seal 2 LOW, PLC 5, Fuse 25, Belt 0 OUT), 3 history breakdowns.
---
## 7. INTELLIGENCE ENGINES (Slide 7)
- Priority: cScore HIGH100 MED60 LOW30 (w0.4) + sScore STOPPED100 ELEC90 OVERHEAT85 LEAK75 VIB65 NOISE50 OTHER40 (w0.4) + hScore 0fails20 1fail40 2fails70 3+fails100 (w0.2) = round total. Tiers CRITICAL>=80 HIGH>=60 MED>=40 else LOW. Config in priorityConfig.js, no code change to retune.
- Repeated failure: 3+ incidents same machine in 90 days -> flag + RCA recommendation text.
- Technician rank: +40 skill match, +30 prior machine history, +20 available, -15 per active job. Sort desc with reasons. Skill map ELEC->ELECTRICAL, NOISE/VIB/OTHER->MECH, OVERHEAT/LEAK->HYD, STOPPED->PLC.
- History surfacer: total incidents, last 5, completed jobs, avg MTTR (default 45m), most frequent symptom, recent parts.
- State guard: ALLOWED_TRANSITIONS map enforces 8 steps, same-state idempotent, INSPECTION_REQUIRED can approve or loop to UNDER_MAINTENANCE. Middleware returns 400 INVALID_STATE_TRANSITION.
---
## 8. FRONTEND SCREENS (Slide 8-9)
- Navbar: telemetry strip (clock, theme Sun/Moon, 1-click role switch OP/TECH/SUP/ADMIN, badge), Factory Lock identity, locked-out count chip, role tabs (OP: Report, TECH: Work orders+Health, SUP/ADMIN: Dispatch+Health+Audit).
- OperatorView: StatusStrip, header + Refresh, DualMachineLookup, symptom form with machine card + status badge, danger Report and lock out, success panel with ticket id + priority + state + lock code + LOTO banner.
- DualMachineLookup: manual search via GET /machines/lookup/:query, QR scan modal (240px box 10fps env camera, parses raw/JSON/URL), register form (name/category/location/criticality) POST /machines, quick-select chips green/red dot.
- Supervisor: header Refresh dispatch, StatusStrip, ExceptionDashboard (4 groups: unassigned LOCKED/REPORTED, pending COMPLETED no pass, missing-part flags, repeated tickets; assign modal with ranked techs + reasons + score; inspection modal 5 items I-01..I-05 toggles + notes required + PIN + Approve needs all verified or Reject rework), live machine table (Machine/Location/Status/Fault/Priority/Lock), ActivityFeed 10.
- Technician: header Refresh, empty state if none, horizontal job tabs with stage chip, TechnicianJobCard (LOTO banner, status badge, history panel, checklist toggles, findings/action textareas, stage buttons, parts deduct select+qty+Deduct + used list + missing flag inline input, Complete button + confirm modal).
- Health: bar list breakdowns per machine 90d + cards (health score color >=80 green >=65 amber else red, total, criticality, MTTR, status badge, last date, repeated alert).
- AuditLogView: table of 100 latest with actor/action/prev-new/details. Others: MachineStatusBadge, SoftwareLotoBanner hazard stripes, SymptomPicker, QrScanner, ConfirmationModal, ActivityFeed, StatusStrip, NotFound, Privacy, Terms.
- Styling: tokens.css vars dark #0E0F11/#17191C/#1C1F23/#0A0B0D/#2A2D31 ink #E8E6E1 muted #8A8D91 accent #FFC400 locked #E5322D repair #EAA83A inspect #3D8BFD running #2FBF71 + light paper mode. Tailwind maps vars. index.css panel/panel-h/btn/field/chip/label/meta. SEO index.html title/meta/OG/JSON-LD/fonts Plex.




---
## 9. API REFERENCE (Slide 10)
- GET /api/health -> status ONLINE, system name, env Netlify/Node, timestamp.
- GET /api/auth/demo-users, POST /api/auth/login {userId|role} -> token+user.
- GET /api/machines (auth), POST /api/machines {machineId,name,category,lineLocation,criticality} 201/409, GET /api/machines/lookup/:query, GET /api/machines/:machineId -> machine+history+repeated.
- GET /api/breakdowns, POST /api/breakdowns {machineId,reportedSymptom,notes,photoUrl} 201 + lock, GET /api/breakdowns/:id/recommended-technicians -> requiredSkill+ranked list.
- GET /api/job-cards, POST /api/job-cards/assign {breakdownId,technicianId}, PUT /api/job-cards/:id/stage {stage,findings,action,checklist}, POST /:id/spare-part {partId,qty}, POST /:id/flag-unavailable-part {notes}, PUT /:id/inspect {passed,notes,checklistResults}.
- Auth: Bearer JWT 24h or x-demo-user-id + x-demo-role headers. Errors: 400 MISSING_FIELDS/INVALID_STATE_TRANSITION, 401 UNAUTHORIZED, 403 FORBIDDEN_ROLE/INVALID_TOKEN, 404 MACHINE_NOT_FOUND/USER_NOT_FOUND, 409 MACHINE_EXISTS.
---
## 10. FILE INVENTORY (Appendix slide)
- Root: package.json (module, scripts start/dev/build/install:all, deps bcryptjs cors dotenv express jsonwebtoken mongoose serverless-http), netlify.toml, .gitignore.
- Backend 26 files: app.js, server.js, config/db.js + priorityConfig.js, data/seedData.js, middleware/auth.js, models 6, routes 6, services 5, netlify/functions/api.js.
- Frontend: index.html (SEO/OG/JSON-LD/fonts), vite.config.js (proxy :5000), tailwind/postcss, src/main.jsx/App.jsx/index.css, api/client.js, context/AuthContext.jsx, styles/tokens.css, components 19 listed above.

---
## 11. DEPLOYMENT & RUN (Slide 11)
- Local: npm run install:all, set MONGO_URI + JWT_SECRET (default local mongodb 127.0.0.1 machine_breakdown_db + hackathon secret), npm run dev:backend (:5000) + dev:frontend (:3000).
- Netlify: base ., command npm run build:frontend, publish frontend/dist, functions netlify/functions, Node20, esbuild, included backend/**, redirects /api/* to function 200 + /* to /index.html 200.
- Fallback demo mode works with no Mongo: all routes read/write fallbackStore arrays.
- Endpoints also include GET /api/spare-parts and GET /api/audit (100 latest).
---
## 12. DEMO SCRIPT 5 MIN (Slide 12)
- 0:00 Role switch OP Alex, Health shows 5 machines.
- 0:30 OP scans/enters PRESS-02 + LEAKAGE + notes -> Confirm Engage lock -> show BKD id + CRITICAL score + LOTO-KEY banner.
- 1:30 Switch SUP Marcus -> Dispatch shows 1 locked, repeated flag, missing Belt 0 stock alert.
- 2:15 Open ticket -> recommended Elena vs David with scores/reasons -> Assign -> JOB card created.
- 3:00 Switch TECH -> open JOB, checklist, findings/action, deduct Fuse, Complete.
- 4:00 Switch SUP -> inspect 5 items + notes + PIN -> Approve -> AVAILABLE, audit log entry.
- 4:45 Audit tab shows full chain, Health MTTR updated.
---
## 13. SAFETY & COMPLIANCE (Slide 13)
- Digital LOTO mirrors OSHA 1910.147: lock code LOTO-KEY, banner with hazard stripes, no restart without inspection pass, reject loops to UNDER_MAINTENANCE.
- 5-point checklist I-01 guards/covers, I-02 tools cleared, I-03 zero-energy verified, I-04 hazard zone clear, I-05 jog test. Each needs toggle + written note + supervisor PIN.
- Audit immutability: every transition logs actor/prev/new/details. State guard blocks AVAILABLE->AVAILABLE bypass or LOCKED->AVAILABLE jump.
- Mobile 56px targets + confirm modals prevent accidental lock/release.
---
## 14. METRICS TO SHOW (Slide 14)
- Total machines 5, breakdowns (3 seed + live), locked count chip, health scores 65-92, MTTR avg per machine, repeated flags, stock alerts (Seal LOW, Belt OUT), audit count, priority distribution.
- Example calc: PRESS-02 HIGH (100*0.4=40) + LEAKAGE 75*0.4=30 + 1 prior 40*0.2=8 = 78 HIGH. CNC STOPPED HIGH + 2 priors = 40+40+14=94 CRITICAL.
---
## 15. FUTURE ROADMAP (Slide 15)
- Phase2: barcode label print, photo upload S3, push/SMS alerts, spare auto-reorder, MTTR/MTBF charts Recharts, export CSV/PDF audit.
- Phase3: IoT vibration/temp triggers, ML failure prediction from history, SAP/ERP sync, multi-plant RBAC, offline PWA sync.
---
## 16. SUGGESTED PPT OUTLINE (Copy-paste)
1 Title: Factory Lock + tagline Digitizing LOTO + team/date. 2 Executive summary + stats. 3 Problem (5 pains). 4 Architecture diagram. 5 Swimlane workflow + state machine. 6 ER diagram 6 tables + seed counts. 7 Algorithms (formulas + example 78/94). 8 Operator + QR screenshots. 9 Supervisor dispatch + Technician job card + Health. 10 API table + auth. 11 Deployment Netlify + fallback. 12 Live demo storyboard 5 min. 13 Safety OSHA mapping. 14 Metrics dashboard mock. 15 Roadmap + Thank you + Q&A. Appendix: file list, risks.
---
## 17. TALKING POINTS (30-sec each)
- LOTO digitization saves lives, not just time. State guard = code-enforced safety.
- Priority is explainable: show 3 factors, tunable weights, no black box.
- Technician ranking balances skill + familiarity + availability, penalizes overload.
- Job card carries history to the floor, reduces repeat diagnosis.
- Inspection gate with PIN + notes = accountability for unlock.
- Fallback store = demo never fails without Mongo; Netlify serverless = zero-ops.

