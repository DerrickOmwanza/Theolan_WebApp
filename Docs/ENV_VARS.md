# Environment Variables — authoritative reference (BL-20)

**Last audited:** 8 September 2026, by reading every `process.env.*` /
`import.meta.env.*` in the codebase.

This is the single source of truth for what the app reads. It supersedes the env
tables in `DEPLOYMENT_GUIDE.md` (which are stale — Railway / SendGrid).

- **Backend** vars are set in **Render → the `olan-backend` service → Environment**
  (Docker service `srv-d8u472ugvqtc739cckv0`, Singapore, free tier).
- **Frontend** (`VITE_*`) vars are set in **Vercel → the project → Settings →
  Environment Variables**, and are compiled into the browser bundle at build
  time — treat them all as **public**, never put a secret in a `VITE_` var.

## How to use this doc

Go down the **Backend** and **Frontend** tables against the live dashboards and
tick each row. Anything in **bold "required"** that is missing will break that
feature. The **"if wrong / missing"** column is what you'll actually see.

---

## Backend (Render)

### Core

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `NODE_ENV` | **required** | `production` | Not `production` → dev error pages leak stack traces, verbose logs, `knexfile` uses the wrong DB block, Sentry off. **Verified `production` via `/health`.** |
| `PORT` | no | Render sets it automatically | — |
| `LOG_LEVEL` | no | unset (defaults to `info` in prod) | — |
| `APP_VERSION` | no | unset (defaults `1.0.0`) | Only affects the Sentry release tag |

### Database (Neon — project `olan-alumint` / `holy-sky-80796999`, ap-southeast-1)

⚠️ **In production, `knexfile.js` reads the individual `DB_*` vars, NOT
`DATABASE_URL`** (the URL is only parsed for `development`/`staging`/`test`).
Both are set on Render as belt-and-braces, but only the `DB_*` set matters.

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `DB_HOST` | **required** | Neon pooled host, e.g. `…-pooler.ap-southeast-1.aws.neon.tech` — **BL-06: confirm it is the `-pooler` host** | Wrong → `/health` shows `database: unhealthy`, every request 500s |
| `DB_PORT` | **required** | `5432` | as above |
| `DB_NAME` | **required** | Neon database name (`neondb` or the project db) | as above |
| `DB_USER` | **required** | Neon role | as above |
| `DB_PASSWORD` | **required** | Neon role password | as above |
| `DATABASE_URL` | no (prod) | Full Neon connection string incl. `?sslmode=require` | Ignored in production; keep it correct anyway for migrations/scripts run outside `NODE_ENV=production` |
| `DB_POOL_MIN` | no | unset (defaults 5 in prod) | — |
| `DB_POOL_MAX` | no | unset (defaults 20) | **BL-06/BL-04:** with >1 instance, set so `MAX × instances` < Neon's connection limit |

### Auth

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `JWT_SECRET` | **required** | 64+ random chars — generate: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` | Missing → token signing throws on first login. Changing it → **all existing sessions invalidated**. |
| `JWT_REFRESH_SECRET` | **required** | a *different* 64+ random string | as above, for refresh tokens |
| `JWT_EXPIRE` | no | unset (defaults `15m`) | — |
| `JWT_REFRESH_EXPIRE` | no | unset (defaults `7d`) | — |

### CORS & URLs

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `CORS_ORIGIN` | **required** | comma-separated exact origins — must include the frontend URL `https://theolan-web-app-qour.vercel.app` (and `https://theolanalumint.co.ke` once live) | Wrong → browser blocks every API call with a CORS error; API returns `403 CORS_FORBIDDEN`. **Verified working** (Vercel origin allowed, others 403). |
| `CORS_ORIGIN_PATTERNS` | no | optional wildcard list, e.g. `https://*.vercel.app` (covers Vercel preview deploys) | Without it, Vercel *preview* URLs are blocked; production URL still works if it's in `CORS_ORIGIN` |
| `FRONTEND_URL` | **required** | `https://theolan-web-app-qour.vercel.app` (→ `https://theolanalumint.co.ke` once live) | Used to build admin-invite links **and** the "Track your order" link in status emails (BL-33). Wrong → those links point to the wrong place. |

### Email (Brevo SMTP — audit #41)

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `SMTP_HOST` | **required** | `smtp-relay.brevo.com` | Missing → falls back to Brevo default (fine). Wrong host → sends fail. |
| `SMTP_PORT` | **required** | **`2525`** — **NOT 587** (hard rule #1: Render blocks 587, silent 120 s timeout) | `587` → every email is a silent 120 s timeout with nothing useful logged |
| `SMTP_USER` | **required** | Brevo SMTP login, `8xxxxxx@smtp-brevo.com` | Missing/wrong → auth fails, no email sends |
| `SMTP_PASS` | **required** | Brevo **SMTP key** (not the v3 API key) | Missing → `createTransporter` returns null and **every send silently no-ops** |
| `FROM_EMAIL` | **required** | prod: `noreply@theolanalumint.co.ke` (the domain is DKIM/DMARC-authenticated in Brevo — audit #90). Any address on that domain sends aligned; no per-address verification needed. Fallback `theolanalumint25@gmail.com` | On an unauthenticated domain / unverified single sender → Brevo rejects the send |
| `FROM_NAME` | no | `The Olan Alum-int Ltd` (default) — inbox display name | Unset → still defaults to the business name |
| `REPLY_TO_EMAIL` | no | a **monitored** inbox (`FROM_EMAIL` is noreply). Defaults to `CONTACT_NOTIFY_EMAIL` then the business Gmail | Unset is safe (falls through); set it so customer replies land where the client actually reads |
| `CONTACT_NOTIFY_EMAIL` | no | where contact-form enquiries + admin alerts go. Defaults to the business Gmail — **never** `FROM_EMAIL` (would black-hole enquiries at the noreply address) | Set to route enquiries to a specific inbox |

### SMS (Africa's Talking — audit #34)

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `AFRICASTALKING_API_KEY` | **required** for SMS | from the AT dashboard | Missing/placeholder → `sendSMS` returns `sent:false` (email rescue then fires for bookings/payments) |
| `AFRICASTALKING_USERNAME` | **required** for SMS | AT username (or `sandbox`) | wrong → sends fail |
| `AFRICASTALKING_ENV` | no | `production` (anything else = sandbox) | — |
| `AFRICASTALKING_SENDER_ID` | no — **leave BLANK until approved** | set to `OLANALUM` **only** on the day the branded sender ID is approved (BL-22) | Setting an unregistered sender ID → networks reject **all** SMS, including Airtel |

### M-Pesa (Safaricom Daraja — currently **sandbox**)

Shortcode and callback URL can also be set in the admin **Settings** page (DB
takes precedence over env).

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `SAFARICOM_CONSUMER_KEY` | **required** for payments | Daraja app | Missing → STK push fails |
| `SAFARICOM_CONSUMER_SECRET` | **required** for payments | Daraja app | as above |
| `SAFARICOM_PASSKEY` | **required** for payments | Daraja "Lipa na M-Pesa Online" passkey | as above |
| `SAFARICOM_SHORTCODE` | **required** for payments | sandbox `174379`; the real Paybill on go-live (BL-21) | wrong → payments credited to the wrong till, or rejected |
| `SAFARICOM_CALLBACK_URL` | **required** for payments | `https://olan-backend-alsj.onrender.com/api/v1/payments/mpesa-callback` | wrong/unreachable → callbacks lost; the poll + reconciliation paths still recover the payment, but slower |
| `SAFARICOM_ENV` | no | `sandbox` now → **`production`** on go-live (BL-21) | — |

### Media (Cloudinary)

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `CLOUDINARY_NAME` | **required** for gallery | Cloudinary dashboard | Missing → gallery uploads fail |
| `CLOUDINARY_API_KEY` | **required** for gallery | Cloudinary dashboard | as above |
| `CLOUDINARY_API_SECRET` | **required** for gallery | Cloudinary dashboard | as above |

> Note: `backend/scripts/verify-cloudinary.js` checked the **wrong** names
> (`CLOUDINARY_KEY` / `CLOUDINARY_SECRET`) — fixed in this pass.

### Monitoring

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `SENTRY_DSN` | recommended | from sentry.io (backend project) | Missing → no backend error tracking |

### Redis — **currently unset on purpose**

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `REDIS_HOST` | no (today) | **unset** — `/health` shows `redis: "disabled"`, confirmed | Setting it enables Redis. **BL-07** needs this before running >1 backend instance (rate-limit store). |
| `REDIS_PORT` / `REDIS_PASSWORD` / `REDIS_DB` | no | only relevant once `REDIS_HOST` is set | — |

### Rate limiting

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `RATE_LIMIT_WINDOW_MS` | no | unset (defaults 60000 = 1 min) | — |
| `RATE_LIMIT_MAX_REQUESTS` | no | unset (defaults 100 / window / IP) | — |

---

## Frontend (Vercel)

| Var | Required | Value / source | If wrong or missing |
|---|---|---|---|
| `VITE_API_BASE_URL` | **required** | `https://olan-backend-alsj.onrender.com/api/v1` — **also committed in `frontend/.env.production`** (deliberately, audit #59) so a bad deploy still has an API URL. Keep both in step. | Wrong → the whole app can't reach the backend; every page errors |
| `VITE_SENTRY_DSN` | recommended | from sentry.io (frontend project). Only used when `PROD` is true. | Missing → no frontend error tracking |
| `VITE_APP_VERSION` | no | unset (defaults `1.0.0`) | Sentry release tag only |
| `VITE_CLOUDINARY_BASE_URL` | no | optional; gallery falls back to full URLs from the API | — |
| `VITE_PAYBILL_NUMBER` | no — **both or neither** | the bank Paybill number (BL-21/#65) | Half-set (number without account) → panel hides itself (deliberate — a paybill with no account pays into a suspense account) |
| `VITE_PAYBILL_ACCOUNT` | no — **both or neither** | the account/reference the bank issued | as above |
| `VITE_BUSINESS_PHONE` | no | `0712916504` (also the hard-coded fallback) | — |

---

## Dead / legacy vars — remove from any `.env` and the dashboards

| Var | Why it's dead |
|---|---|
| `ADMIN_SEED_PASSWORD` | Bootstrapped the removed `/admin/setup` endpoint. **Set on Render — delete it.** Not read anywhere (invite system replaced it, audit #31). A leftover admin-bootstrap secret is a security-review flag. |
| `ADMIN_SETUP_TOKEN` | Same — the shared setup token from audit #29. **Set on Render — delete it.** |
| `SENDGRID_API_KEY` | Project moved to Brevo (audit #41); no longer read (BL-38) |
| `FRONTEND_URL_PROD` | In `.env.example` only; code reads `FRONTEND_URL`, never this |
| `NGROK_AUTHTOKEN` | Leftover local-tunnel var; not read anywhere |
| `CLOUDINARY_KEY` / `CLOUDINARY_SECRET` | The service reads `CLOUDINARY_API_KEY` / `_API_SECRET`; these were only in the (now-fixed) verify script |
| `VITE_APP_NAME` | In `.env.example` only; not read |

---

## Render env cross-check (10 Sep — against the keys the client listed)

**Every required var is present** — nothing missing that would break a feature.

| Category | Status |
|---|---|
| DB (`DB_HOST/PORT/NAME/USER/PASSWORD`, `DB_POOL_MIN/MAX`, `DATABASE_URL`) | ✅ all set |
| Auth (`JWT_SECRET`, `JWT_REFRESH_SECRET`) | ✅ set (`JWT_EXPIRE`/`REFRESH_EXPIRE` absent → defaults, fine) |
| CORS (`CORS_ORIGIN`, `CORS_ORIGIN_PATTERNS`), `FRONTEND_URL` | ✅ set — CORS enforcement verified live |
| Email (`SMTP_HOST/PORT/USER/PASS`, `FROM_EMAIL`) | ✅ set — **confirm `SMTP_PORT` value is `2525`** |
| SMS (`AFRICASTALKING_*` ×4) | ✅ set — **confirm `AFRICASTALKING_SENDER_ID` is empty** |
| M-Pesa (`SAFARICOM_*` ×6) | ✅ set — **confirm `SAFARICOM_ENV` is `sandbox`** |
| Cloudinary (`CLOUDINARY_NAME/API_KEY/API_SECRET`) | ✅ correct names, all set |
| `SENTRY_DSN` (backend) | ✅ set |
| `NODE_ENV`, `PORT` | ✅ `NODE_ENV=production` verified via /health |
| **`ADMIN_SEED_PASSWORD`, `ADMIN_SETUP_TOKEN`** | ❌ **dead — delete** (see table above) |
| Redis | correctly absent |

**Values eyeballed in the dashboard (client, 10 Sep):**

- [x] `SMTP_PORT` = `2525` ✅ (not 587)
- [x] `AFRICASTALKING_SENDER_ID` = *empty* ✅
- [x] `SAFARICOM_ENV` = `sandbox` ✅
- [x] `DB_HOST` contains **`-pooler`** ✅ — the pooled Neon host is already in
      use, so BL-06's connection-string half is done; only the paid-plan +
      `DB_POOL_MAX` sizing remains
- [x] `FRONTEND_URL` = `https://theolan-web-app-qour.vercel.app` ✅
- [x] `CORS_ORIGIN_PATTERNS` = `https://theolan-web-app-*.vercel.app` ✅ — a
      project-scoped wildcard, better than a blanket `https://*.vercel.app`

**Still open (dashboard actions):**

- [ ] **delete `ADMIN_SEED_PASSWORD` + `ADMIN_SETUP_TOKEN`** from Render (dead)
- [ ] expand "Show more" in the Render list — check for `SENDGRID_API_KEY`,
      `NGROK_AUTHTOKEN`, `FRONTEND_URL_PROD` and delete any that are there
- [ ] **branded email sender (BL-42 / audit #90)** — add sender
      `noreply@theolanalumint.co.ke` in Brevo (auto-validates, domain is
      authenticated), then on Render set `FROM_EMAIL=noreply@theolanalumint.co.ke`,
      `REPLY_TO_EMAIL=<monitored inbox>`, `CONTACT_NOTIFY_EMAIL=<monitored inbox>`.
      Until then the Gmail fallback keeps sending.

### Vercel (frontend) — checked 10 Sep

Only **one** var is set: `VITE_API_BASE_URL` (Production + Preview, value
hidden). The live app makes successful API calls, so it is correct — but it is
now defined in **two** places (this dashboard var *and* the committed
`frontend/.env.production`); the dashboard value wins at build, so keep them in
step.

- [ ] **`VITE_SENTRY_DSN` is NOT set → the frontend has no error tracking.**
  Backend has `SENTRY_DSN`; the frontend needs its own DSN from a Sentry
  *React* project. Add it (ties into BL-09). First confirm the backend
  `SENTRY_DSN` is a real DSN and not the `https://example@sentry.io/12345`
  placeholder.
- `VITE_PAYBILL_NUMBER` / `VITE_PAYBILL_ACCOUNT` absent → the paybill panel is
  correctly hidden (waiting on the bank, BL-21 / audit #65).

---

## What was verified live (8 Sep)

- `GET /health` → `environment: production`, `database: healthy`,
  `redis: "disabled"`.
- CORS: request with `Origin: https://theolan-web-app-qour.vercel.app` → `200`
  with the origin echoed; `Origin: https://evil.example.com` → `403 Forbidden`.
  So `CORS_ORIGIN` on Render includes the Vercel URL and the allow-list is
  enforced.
- `frontend/.env.production` (git) has
  `VITE_API_BASE_URL=https://olan-backend-alsj.onrender.com/api/v1`.

## Still to confirm against the dashboards (needs Render/Vercel access)

- [ ] `DB_HOST` is the **`-pooler`** Neon host (BL-06)
- [ ] `FRONTEND_URL` value (should be the Vercel URL today)
- [ ] `SMTP_PORT` is exactly `2525`
- [ ] `AFRICASTALKING_SENDER_ID` is **blank** (must stay blank until BL-22)
- [ ] `SAFARICOM_ENV` is `sandbox` and `SAFARICOM_CALLBACK_URL` matches the live host
- [ ] `SENTRY_DSN` (backend) and `VITE_SENTRY_DSN` (frontend) are set
- [ ] the dead vars above are removed
- [ ] `VITE_API_BASE_URL` in the Vercel dashboard matches `.env.production`
