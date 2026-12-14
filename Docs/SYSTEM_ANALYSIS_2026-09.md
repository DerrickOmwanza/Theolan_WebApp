# The Olan Alum-int Ltd — System Analysis & Production-Readiness Review

**Prepared:** 8 September 2026
**Scope:** Full review of workflow, logic, architecture, design and launch readiness
**Audience:** Project manager + delivery team
**Sources:** live codebase, `Docs/AUDIT_LOG.md` (70 numbered items — the project's memory),
`Docs/HANDOVER_OPERATIONS.md`, `CLAUDE.md`, deployment configs

> This document supersedes `archive/superseded/FULL_SYSTEM_ANALYSIS_REPORT.md` (June 2026), which is
> now stale in several respects (it names Railway, SendGrid and an active Redis
> tier that are no longer accurate).

---

## 1. Executive summary

**What this is.** A customer-facing web application for an aluminium-fabrication
business in Nairobi. Customers browse products, get an instant price estimate,
request an official quote, book a site visit, track their order and pay a
deposit. Staff run all of it from an admin dashboard (orders, bookings,
calendar, technicians, products, gallery, analytics, settings, admin accounts).

**Engineering state — good.** The application is feature-complete against the
client's brief and has been through an unusually thorough bug-hunt: 70 audited
findings, most fixed and independently verified. The money path in particular
has been hardened against concurrency (row locks, atomic claim-then-apply,
transactions). Security fundamentals are solid (Helmet, CORS allow-list, Joi on
every endpoint, parameterised queries, bcrypt, JWT with refresh, rate limiting,
log redaction). Code is consistently structured (routes → controllers →
services → models) and well-commented.

**Launch state — not yet.** Nothing in the *code* blocks launch. What blocks it
is **infrastructure and third-party onboarding**, all of which need the client's
company documents, bank details and DNS access:

| Blocker | Owner | Effect until resolved |
|---|---|---|
| Backend + DB on **free tiers** | us + client (cost decision) | ~50 s cold starts, missed payment callbacks, no redundancy |
| **Domain** `theolanalumint.co.ke` not live | client (DNS) | No brand address; SEO/link-previews/branded email all dormant |
| **M-Pesa Paybill + Daraja go-live** | client | Real deposits cannot be taken (sandbox only) |
| **Branded SMS sender ID** | client (KES 8,700) | SMS never reaches Safaricom (~⅔ of market); email rescue mitigates |
| Real **technician phone numbers** | client | Customers see placeholder numbers |

**The single most important technical recommendation:** move the backend and
database off free tiers and run the backend as **≥2 instances behind Render's
load balancer with health checks**, so deploys are zero-downtime and one crash
does not take the site down. Details in §7–§8.

---

## 2. Business context and goals

- **Company:** The Olan Alum-int Ltd — windows, doors, curtain walls, partitions,
  balustrades, shopfronts, shower cubicles, gypsum, architectural glazing.
- **Market:** Nairobi / Kenya. Mobile-first (most customers on phones,
  most on Safaricom). Payments culturally M-Pesa-first.
- **Commercial model (confirmed by client, 30 July):** customer may request a
  quote online *if they have their own measurements*, but the **official price
  comes from the business after a site visit**. Deposit **40 %** up front,
  balance in stages. Payment by M-Pesa, bank deposit, cheque or paybill.
- **The PM's stated launch goals:** own domain; backend + DB hosted so they are
  fast and lag-free; no downtime; able to serve many concurrent users with
  requests "well distributed and handled systematically". This review is written
  against those goals — see §7 and §8.

---

## 3. Architecture (current state)

### 3.1 Shape

```
                    ┌──────────────────────┐
   Customers /      │  Vercel (global CDN) │   React 18 + Vite SPA
   phones + web ───▶│  frontend static     │   Tailwind, React Query v5,
                    └──────────┬───────────┘   React Hook Form + Zod, RR6
                               │ HTTPS / REST-JSON  (VITE_API_BASE_URL)
                               ▼
                    ┌──────────────────────┐
                    │  Render (1 instance) │   Node 20 + Express 4 (ESM)
                    │  free web service    │   Knex, Joi, JWT, Helmet,
                    │  olan-backend-*.     │   Winston, Sentry, Morgan
                    │  onrender.com        │   express-rate-limit (in-memory)
                    └───┬─────────┬────────┘
                        │         │
         ┌──────────────┘         └───────────────┐
         ▼                                        ▼
┌──────────────────┐                   ┌──────────────────────┐
│ Neon PostgreSQL  │                   │ External services    │
│ free tier,       │                   │ • Cloudinary (media) │
│ Singapore region │                   │ • Africa's Talking   │
│ 19 migrations    │                   │   (SMS)              │
│ knex pool 2–20   │                   │ • Brevo SMTP :2525   │
└──────────────────┘                   │   (email, 300/day)   │
                                       │ • Safaricom Daraja   │
                                       │   (M-Pesa STK, sandbox)│
                                       └──────────────────────┘
```

- **Redis is coded but disabled.** `config/redis.js` only instantiates a client
  when `REDIS_HOST` is set; it is not set in production. So today: rate-limit
  counters live in process memory, refresh tokens live in Postgres, nothing is
  cached. This is fine for one instance and becomes a correctness issue the
  moment there are two (see §8).
- **No cron anywhere — deliberate.** Render's free tier sleeps, so scheduled
  jobs may never fire. Three maintenance tasks are instead done opportunistically
  on normal request paths:
  - booking slot horizon (`ensureSlotCoverage`, rolling 84-day window) extends on
    every availability lookup;
  - expired OTP / refresh-token pruning runs fire-and-forget on login, throttled
    to once/day/instance;
  - orphaned-payment reconciliation runs when an admin opens Orders, throttled to
    once / 10 min / instance.
  These are sound patterns for a single sleepy instance; note they are all
  *per-instance* and become slightly redundant (not wrong) under multi-instance.

### 3.2 Backend layering

`server.js` → `routes/*` → `controllers/*` (HTTP + Joi validation) →
`services/*` (business logic) → `models/*` (Knex data access). Cross-cutting:
`middlewares/` (auth, error handler, request logger, upload), `utils/`
(`auth.js` JWT/phone, `redact.js` log masking, `validate.js`).

Consistent and easy to navigate. Services own the interesting logic; models are
thin query builders. A few notable shared choke-points, all intentional:

- **`notificationService.notifyClient`** — every customer notification (bookings,
  payments, reversals, installation) routes through one channel-aware function
  with an email rescue when SMS is refused. Calling `sendSMS` directly is the
  bug that recurred twice; now there is one path.
- **`paymentService.applyPaymentToOrder` / `derivePaymentStatus`** — M-Pesa and
  manual payments share one credit path and one status calculation, inside a
  transaction with `SELECT … FOR UPDATE` on the order row.

### 3.3 Frontend

- Single-page React app, three layouts (`Public`, `Auth`, `Client`, `Admin`).
  Admin pages + admin layout + the two legal pages are `React.lazy`; everything
  customer-facing is eager. One vendor chunk. First load ≈ 535 kB / 155 kB
  gzipped — framework-heavy, not page-heavy; further splitting would gain little.
- **Client-rendered only (no SSR/prerender).** Google executes JS and will read
  the per-page `<title>`/OG tags; **WhatsApp / Facebook / LinkedIn will not** —
  they see only static `index.html`, so every shared link shows the same generic
  preview. Given Kenyan customers share over WhatsApp, this matters for
  marketing. Fixing it properly means prerendering or SSR — a real change, worth
  a decision but not a blocker.
- Auth state in React Context; server state in React Query v5. Tokens in
  `localStorage`; axios interceptor injects the bearer and does a single-flight
  refresh on 401 with a queued-request drain.
- PWA is configured in `package.json` but **disabled** in `vite.config.js`
  ("MIME type issues"). Either finish it or drop the dependency.

### 3.4 Deployment mechanics

- Frontend: Vercel, SPA rewrite + a full security-header set in
  `frontend/vercel.json` (CSP, HSTS, `X-Frame-Options: DENY`, etc.).
- Backend: `start.sh` / Dockerfile run **`knex migrate:latest` then start the
  server**. A failing migration therefore crash-loops the web process — this has
  already taken the backend down once (audit #15). **Recommendation: move
  migrations to a separate release/pre-deploy step** so a bad migration fails the
  deploy without killing the running service.
- `.github/workflows/ci-cd.yml` runs lint + tests (against a Postgres 16 service
  container) + frontend build on every push/PR. **The deploy job is stale** — it
  still references Railway for the backend. Update it to reflect Render (or
  remove the dead step).
- Graceful shutdown on SIGTERM/SIGINT and on `uncaughtException` /
  `unhandledRejection` (process exits — correct, but on a single instance that is
  a short outage; see §7).

---

## 4. Core workflows (logic walkthroughs)

### 4.1 Signup / verification / login

1. **Signup** (`POST /auth/signup`) — name, phone (19 East-African country codes
   accepted), **email now required at both layers**, password (≥8, upper/lower/
   digit), and a chosen OTP channel (SMS or email). Phone normalised; validated
   at frontend (Zod), backend (Joi) *and* a Postgres CHECK — the three-layer
   trap that has bitten this project repeatedly is now kept in sync via
   migration 13.
2. **OTP** — 6-digit, 10-min expiry, ≤5 attempts, stored in `otp_codes`. Sent by
   the chosen channel. **The OTP code is never logged** (audit #61); phone/email
   are masked in logs.
3. **Verify** → user marked `phone_verified`, tokens issued.
4. **Login** (`POST /auth/login`) — bcrypt check, `is_active` check, JWT access
   (15 min) + refresh (7 days, row in `refresh_tokens`). Login also triggers the
   throttled auth-row prune.
5. **Refresh** — single-flight in the axios interceptor; rotates both tokens.
6. **Password / phone change** — both revoke all sessions and force re-login;
   phone change requires current password + OTP to the new number (which does
   **not** work for Safaricom users — a known, documented limitation).

### 4.2 Quote → order → deposit (the commercial spine)

```
Customer: /quote  ──calculate──▶  live estimate (product_rates: base rate ×
   (dimensions)   POST /quote     finish multiplier × optional double-glazing)
        │
        ▼  "Request Official Quote"  (redirects to login if needed; canonical
        │   ?redirect= is validated as internal-only — audit #63)
   POST /orders  ──▶ order created at status 'quoted', product_id persisted
        │             (audit #70 — was silently dropped at 3 layers), summary
        │             notes that measurements are customer-supplied + estimate
        ▼
   Admin: site visit → sets official price (PATCH /orders/:id/pricing,
        │   only while 'quoted'). 40 % deposit computed automatically.
        │   Pricing LOCKS once the order leaves 'quoted' — a committed
        │   customer's price can never move under them.
        ▼
   Customer pays deposit:
     • M-Pesa STK push  (POST /payments/initiate-stk) — sandbox until go-live
     • or Paybill / bank / cheque / cash — admin records via POST /payments/manual
        │
        ▼
   applyPaymentToOrder (shared path, in a transaction, order row locked):
     • recompute paid_amount_kes
     • derivePaymentStatus → unpaid | partially_paid | deposit_received | paid_in_full
     • advance 'quoted' → 'confirmed' ONLY when the deposit is met, forward only
     • write an order_events timeline entry on the same locked row
     • notify customer (outside the transaction) via notifyClient
        │
        ▼
   Staff drive later stages: confirmed → fabrication → ready → installed
   (VALID_TRANSITIONS state machine, admin-only). Installation date + technician
   set via PATCH /orders/:id/installation.
```

**Payment confirmation is deliberately redundant — three routes:**
1. Safaricom's callback webhook (instant);
2. a direct Daraja status query when the customer's browser polls
   (every 3 s for 90 s);
3. opportunistic reconciliation when an admin opens Orders.
Each route **claims the payment atomically** (`markSuccessIfPending` — the
`pending → success` transition is in the SQL `WHERE`), so a callback and a poll
landing in the same instant cannot double-credit. This was audited and
simulated (audit #48, #66).

**Reversal** (`POST /payments/:id/reverse`) is **bookkeeping, not a refund** — it
moves no money, marks the payment `reversed`, and recomputes the order balance
from the surviving successful payments under the same row lock. M-Pesa funds in a
till cannot be pulled back by the business; this is a deliberate design position,
documented for staff.

### 4.3 Booking a site visit

- `time_slots` are **wall-clock business hours** 09:00–16:30, 30-min intervals,
  weekdays — *not* timezone-aware instants. Display must use `timeZone: "UTC"` or
  times shift +3 h in Kenya. (Installation dates, by contrast, *are* tz-aware
  instants from a `datetime-local` picker. Two time models coexist on purpose.)
- Availability lookup calls `ensureSlotCoverage` → slots always exist to a
  rolling 84-day horizon. `generate_series` + `ON CONFLICT DO NOTHING`, insert-
  only (admin-blocked slots never reopen).
- Booking creation checks `findConflict` (app-level) first for a friendly error.
  **Integrity gap — see §6:** the DB-level partial unique index that is the real
  race backstop (`idx_bookings_unique_scheduled_active`, audit #9) exists in **no
  migration** and was created by hand on a database that has since been replaced.
  It should be added as a migration and its presence in production verified.
- 4-step wizard on the frontend; notifications routed by `contact_method` with
  email rescue. WhatsApp option was removed rather than faked (audit #51).

### 4.4 Admin dashboard

Orders, Bookings, Calendar, Analytics, Products (full CRUD + image),
Gallery (Cloudinary upload, image/video), Technicians (add/edit/deactivate/
delete-if-never-assigned), Settings (M-Pesa shortcode + callback URL, read fresh
each call), Admin Accounts (invite-link based; guards: can't deactivate self,
can't deactivate the last active admin). Analytics measures **money actually
received** (sum of successful payments), not order value — corrected in audits
#68/#70 after it was found measuring the wrong thing.

---

## 5. Data model

PostgreSQL, 19 migrations, UUID PKs (`gen_random_uuid()`), `snake_case`,
extensive CHECK constraints, thorough indexing (composite indexes on the actual
query shapes, partial indexes for hot filtered paths, `created_at DESC` for
pagination).

| Table | Purpose | Notes |
|---|---|---|
| `users` | identity/auth | phone unique+format CHECK, email unique, role client/admin, `is_active`, `notification_preference` |
| `otp_codes` | verification | type varchar (unconstrained — flexible), attempts counter |
| `refresh_tokens` | sessions | `is_revoked`; pruned on login (throttled) |
| `clients`, `client_notes` | light CRM | |
| `time_slots` | availability | unique (date,start,end); self-maintained horizon |
| `bookings` | site visits | status+scheduled_at indexes; **missing** the active-slot unique index in migrations |
| `orders` | fabrication jobs | 6-state machine + `cancelled`; `payment_status`; `deposit_amount`; `product_id` (mig 10); `assigned_technician_id` ON DELETE RESTRICT-ish |
| `order_events` | immutable timeline | `is_current` flag; written in the payment transaction |
| `technicians` | field staff | FK from bookings + orders; no ON DELETE → deactivate, don't delete |
| `products`, `product_rates` | catalogue + pricing | **two rows per product required** or quote shows "pricing not available" |
| `gallery_photos` | portfolio | `media_type` image/video (mig 15 — was hand-applied and lost once) |
| `payments` | money log | status pending/success/failed/cancelled/reversed (migs 18/19); method incl. cheque (mig 17); `mpesa_checkout_request_id` NULL ⇒ manually recorded |
| `contact_messages` | contact form | |
| `admin_invites` | admin onboarding | token = bearer credential, 48 h |
| `settings` | runtime config | M-Pesa shortcode/callback |

**Taxonomy has one source:** `frontend/src/data/taxonomy.js`; backend controllers
mirror it; migration 14 derives the CHECK constraints from the app's own lists.
This ended a long history of six divergent copies.

**Recurring historical failure mode (now largely closed):** a value valid at the
Zod/Joi layer but rejected by a Postgres CHECK, or a column the code writes that
doesn't exist — because a schema change was applied by hand and never written to
a migration, then lost in a database move. Migrations 13–19 exist to close
specific instances of this. **Rule going forward: every schema change is a
migration, no exceptions** (`CLAUDE.md` rule 8).

---

## 6. Open items and risks

### 6.1 Client-blocked (no code work)

1. **M-Pesa production credentials** — Paybill (recommended over Till: Till has
   no account field, so payments can't be matched to orders) + Daraja app
   created *and taken live and linked*. See `Docs/MPESA_GO_LIVE_CHECKLIST.md`.
2. **Branded Africa's Talking sender ID** — KES 8,700, signed letter to
   `info@africastalking.com`. Code switch is already in place: set
   `AFRICASTALKING_SENDER_ID` on approval. Until then, **phone-number changes are
   impossible for Safaricom users** by design.
3. **DNS for `theolanalumint.co.ke`** — blocks the custom domain *and* Brevo
   domain authentication (emails currently show a `brevosend.com` sender).
4. **Real technician names + phone numbers** — currently placeholders, and they
   now appear in customer-facing SMS/email.

### 6.2 Code / infra items we own

| # | Item | Severity | Note |
|---|---|---|---|
| A | Backend + DB on free tiers | **High** | Cold starts, missed callbacks, no redundancy — §7 |
| B | Migrations run in the web-process start command | **High** | A bad migration crash-loops production (has happened). Move to a release step. |
| C | `idx_bookings_unique_scheduled_active` in no migration | **Medium** | DB-level double-booking backstop may not exist in prod. Add migration + verify. |
| D | Rate limiting is in-memory | Medium | Per-instance; weakened + reset on restart. Needs Redis before multi-instance — §8. |
| E | `Cache-Control: no-store` on **all** `/api` responses | Medium | Added to fix an axios 304 bug; now blocks *any* HTTP caching of the public catalogue/gallery. Scope it to authenticated/mutable routes; allow short-TTL + ETag on public GETs. |
| F | CI deploy job references Railway | Low | Stale; update or remove. |
| G | Stale docs + repo cruft | Low | `archive/superseded/FULL_SYSTEM_ANALYSIS_REPORT.md`, `archive/superseded/GO_NO_GO_CHECKLIST.md` (Railway/June), `scripts/002_*.js` (third stale copy of enums), empty `admin-*.json`, `diff_*.txt`, `tmp/`. |
| H | PWA half-configured | Low | Finish or remove `vite-plugin-pwa`. |
| I | Link previews (no SSR/prerender) | Medium (marketing) | WhatsApp/FB/LinkedIn shares show generic preview. Decision needed. |
| J | `.env.backup` in git history | Low | Credential was for the dead Render DB; rotate-not-delete rule noted. History still carries it. |
| K | No automated off-site DB backup | Medium | Neon free retention is limited; `backend/backups/` is manual CSV. Paid Neon adds PITR. |
| L | 48-h cancellation window fires at ~45 h | Low | Known artefact of the two time models; fix touches the highest-regression area. |

### 6.3 What looks broken but isn't (don't "fix" these)

Booking slots self-maintaining with no cron; `SMTP_PORT=2525` (not 587 — Render
blocks 587); payments confirming three ways; Render's ~50 s first request after
idle; sandbox M-Pesa debiting then auto-reversing real money; `brevosend.com`
sender address. All documented in `CLAUDE.md` and `HANDOVER_OPERATIONS.md`.

---

## 7. Production readiness — hosting, latency, uptime

The PM's goals: *own domain; backend + DB served efficiently with no lagging; no
downtime.* Assessment against each.

### 7.1 Backend hosting

| Aspect | Now (Render free) | Target |
|---|---|---|
| Idle behaviour | Spins down; **~50 s cold start** for the first visitor after a quiet spell | Always-on (any paid tier) |
| Instances | 1 | **≥2**, behind Render's load balancer, with a `/health` health check |
| Deploys | Process restart = brief outage; migrations can crash-loop it | Rolling zero-downtime deploy; migrations in a pre-deploy step |
| Crash recovery | Process exits on unhandled error; platform restarts (seconds of downtime on 1 instance) | Second instance serves through it |
| CPU | 1 core, 1 Node process (no clustering) | 2+ instances, or `cluster`, to use more cores |
| Region | Singapore (~120–160 ms RTT from Kenya) | **Frankfurt** is typically the best Render region for East Africa; measure both |

**Recommendation:** Render **Standard** plan, 2 instances, health check on
`/health`, autoscaling enabled if the plan allows. This keeps the platform we
already run on (lowest-risk), gives zero-downtime deploys and removes the SMTP
port-587 block as a side benefit. Approx **US $25–50/mo** for 2 small instances.
`CLIENT_LAUNCH_REQUIREMENTS.md` quotes a lighter single-instance figure
($14–26); note that a single paid instance fixes cold-starts but **not**
zero-downtime deploys or redundancy.

### 7.2 Database

| Aspect | Now (Neon free) | Target |
|---|---|---|
| Compute | Autosuspends after ~5 min idle → first query cold | Neon paid: keep a compute warm; autoscaling |
| Connections | Free ceiling is low; app pool is `max: 20` **per instance** | Use the **pooled** connection string (PgBouncer); size `pool.max × instances` under the ceiling |
| Backups / PITR | Limited history only | Neon paid: point-in-time restore |
| HA | None | Paid tiers offer better durability |

**Recommendation:** Neon **Launch** (or equivalent paid) plan. **Critically:**
confirm `DATABASE_URL` points at the **`-pooler`** host, and set
`DB_POOL_MAX` so that `DB_POOL_MAX × instance_count` stays comfortably below
Neon's connection limit (e.g. `max: 10` with 2 instances). `knexfile.js`
already forces `ssl.rejectUnauthorized: false`, which Neon needs.

### 7.3 Media (Cloudinary)

Free tier is a combined storage + bandwidth + transformation credit that
**video burns through fast** — and the recent commit history is almost entirely
gallery-video fixes. Add `f_auto,q_auto` delivery, eager-transform on upload,
cap video length/resolution on the admin side, and **watch the monthly credit**.
Budget for the paid tier if the gallery leans on video.

### 7.4 Uptime & observability

- Add an **external uptime monitor** (UptimeRobot / Better Stack) hitting
  `/health` every 1–5 min. On the free tier this doubles as a keep-warm ping;
  after the paid move it is your outage alarm.
- Sentry is wired (backend + frontend) — confirm the production DSNs are set and
  alerting is configured.
- `/health` already reports DB and Redis status. Good.
- Define a log-retention / PII stance for Render logs (redaction is done; a
  retention policy is not).

### 7.5 Domain & DNS (client-blocked)

Register `theolanalumint.co.ke` (KeNIC registrar, ~KES 950–1,500/yr) and get DNS
access. Then: point the apex/`www` at Vercel, point an `api.` subdomain at
Render, add Brevo's DNS records for domain authentication, and update
`VITE_API_BASE_URL`, `CORS_ORIGIN`, `FRONTEND_URL` and the M-Pesa callback URL.
Everything already built for SEO (sitemap, canonical, OG tags, `LocalBusiness`
schema) points at this domain and activates the moment it resolves.

---

## 8. Serving many concurrent users — scaling & request distribution

The PM wants requests "well distributed and handled systematically … to avoid
system downtime in the future." Where the app stands:

### 8.1 What already scales well

- **Stateless auth.** JWT + DB-backed refresh tokens; no server session store,
  so **no sticky sessions required** — any instance can serve any request. This
  is the hard part and it is already right.
- **Frontend** is static on Vercel's global CDN — effectively unlimited read
  concurrency, not a concern.
- **Data-integrity under concurrency** is handled where it matters: the money
  path uses row locks + atomic state transitions + transactions; bookings have
  (should have — item C) a DB unique constraint as the race backstop. This is
  the "handled systematically" part and the payment side is genuinely solid.
- **Pagination everywhere**, windowed page controls, list queries indexed. No
  unbounded scans on the hot paths.
- **Graceful shutdown** drains in-flight requests on SIGTERM (what a rolling
  deploy sends).

### 8.2 What must change before scaling past one instance

| Blocker | Why | Fix |
|---|---|---|
| **In-memory rate limiter** | Each instance counts only its own traffic; limits reset on every restart/deploy | Enable the already-coded Redis and use a Redis store for `express-rate-limit` |
| **Per-instance throttles** (`lastReconcileAt`, once/day prune) | Harmless duplication under N instances, but reconciliation could run N× | Move the throttle key into Redis, or accept the duplication (it's idempotent) |
| **DB connection math** | `pool.max: 20` per instance × N instances can exhaust Neon | Pooled connection string + lower `DB_POOL_MAX` |
| **Single-core** | One Node process per instance uses one core | 2+ instances (preferred) or `cluster` |

### 8.3 Recommended target topology

```
                       Vercel CDN (frontend, global)
                                  │
                                  ▼
                   Render load balancer (health-checked)
                        │                     │
                 ┌──────▼──────┐       ┌──────▼──────┐
                 │ backend #1  │  ...  │ backend #N  │   autoscale 2 → N on CPU
                 └──────┬──────┘       └──────┬──────┘
                        └───────────┬─────────┘
                     ┌──────────────┼───────────────┐
                     ▼              ▼               ▼
             Neon (pooled)   Redis (rate-limit,   Cloudinary
             autoscaling      cache, shared       (media CDN)
             compute          throttles)
```

- **Redis** (Render Key Value, or Upstash): rate-limit store first; then
  optionally cache `GET /products` and `GET /products/gallery` (they change
  rarely and are the highest-volume public reads) — pair with lifting the blanket
  `no-store` header (item E) so the CDN and browsers can cache them too.
- **Autoscaling**: start at 2 instances, let Render add instances on sustained
  CPU. For a single-city fabrication business this will comfortably cover
  realistic traffic (hundreds of concurrent users) with headroom.
- **DB is the ceiling.** Neon autoscaling compute handles bursts; the query
  patterns and indexes are already reasonable. Add slow-query logging after
  launch and revisit indexes with real traffic.

### 8.4 Load characteristics to watch

- **Payment status polling** — every paying customer's browser polls every 3 s
  for up to 90 s. 100 simultaneous payers ≈ 33 req/s of light DB reads plus
  occasional Daraja status queries. Fine, but the Daraja calls are the slowest
  part; keep them off the hot path where possible.
- **M-Pesa callback** — bursty, external, must be fast and idempotent (it is).
  Ensure the callback URL is on the always-on instance set, not behind auth.
- **Cloudinary uploads** (admin) — large multipart, 50 MB cap; infrequent, low
  concern, but they hold a request open — fine with multiple instances.

---

## 9. Recommended path to launch (prioritised)

**Now — infrastructure (our work, ~1–2 days once the cost decision is made):**
1. Backend → Render paid, **2 instances**, `/health` check, autoscaling.
2. Move `migrate:latest` out of the start command into a Render pre-deploy step.
3. Neon → paid plan; switch to the pooled connection string; set `DB_POOL_MAX`
   for the instance count.
4. Enable Redis; point `express-rate-limit` at it.
5. Add `idx_bookings_unique_scheduled_active` as a migration; verify in prod
   (item C).
6. Scope the `no-store` cache header to non-public routes (item E).
7. External uptime monitor on `/health`; confirm Sentry prod DSNs + alerts.
8. Fix / remove the stale CI deploy job; tidy repo cruft and stale docs.

**In parallel — client actions (start this week, longest lead times):**
9. M-Pesa Paybill application + Daraja go-live.
10. Africa's Talking branded sender ID (KES 8,700).
11. Register `theolanalumint.co.ke` + grant DNS access.
12. Provide real technician names + numbers.

**On receipt of each client item — config only, minutes each:**
13. Domain live → repoint DNS, Brevo domain auth, update the 4 URL env vars.
14. Daraja live → swap M-Pesa sandbox creds for production.
15. Sender ID approved → set `AFRICASTALKING_SENDER_ID`.

**Decisions the client still owes:**
- Should customers place orders online themselves, or only request a quote that
  staff price after a visit? (Currently the latter, per earlier guidance.)
- Collect visitor analytics? (Currently none → no cookie banner needed. Adding
  analytics makes a consent banner mandatory under the DPA 2019.)
- Link-preview quality (SSR/prerender) — invest now or accept generic previews?

**Then:** a single end-to-end run as a fresh customer (signup → quote → booking →
order → deposit → installation) on production infrastructure. Each leg is tested;
the whole chain in one sitting on the real stack is not.

---

## 10. Bottom line

The application is **well-built and thoroughly de-bugged**; the risky part —
money handling under concurrency — is the part that has had the most care. It is
**not architecturally blocked** from serving the public at the scale a
single-city fabrication business will see.

The gap to launch is **operational, not developmental**: get off free tiers, run
the backend redundantly, enable the Redis that is already coded, and complete
the four third-party onboarding steps that only the client can do. None of that
is large; most of it is a cost decision and some DNS access away.
