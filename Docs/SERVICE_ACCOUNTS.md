# Service Accounts & Ownership

Every third-party account the web application depends on: what it does, what it
costs, what breaks if it lapses, and **who owns it / how to transfer it to the
client**.

Companion to [`HANDOVER_OPERATIONS.md`](HANDOVER_OPERATIONS.md) (which covers
usage limits and failure symptoms) and [`ENV_VARS.md`](ENV_VARS.md) (which
covers the environment variables each service needs).

> **This file contains no passwords.** Logins and 2FA codes live in the
> credentials vault (see [§7](#7-credentials-vault)). This is the map, not the keys.

---

## 1. The ownership principle

A non-technical business owner will never log into Render or Brevo — and does not
need to. But the accounts must be **owned by the business**, not by the developer
who set them up, so that:

- access survives the developer becoming unreachable or the relationship ending;
- billing failures (an expired card) don't silently kill the site;
- the client can hand the logins to any future developer without a dependency on
  the original one.

**"Owned by the business" means:** the account's primary email is a business
address, billing is on the business's card, 2FA recovery is in the business's
hands, and the developer is added back as a **team member / collaborator** to do
the actual work.

**Target owner email for everything:** `theolanalumint25@gmail.com` — it already
exists, the client controls it, and consolidating means every password-reset,
invoice and security alert lands in one monitored inbox.

---

## 2. Current state (11 Sep 2026)

| Service | Purpose | Plan | Cost | Owner today | Owned by business? |
|---|---|---|---|---|---|
| **GitHub** | Source code repository | Free | — | Derrick (`DerrickOmwanza`) | ❌ personal |
| **Vercel** | Frontend hosting (React app) | Hobby (free) | — | Derrick | ❌ personal |
| **Render** | Backend hosting (Node API) | Free tier | — | Derrick | ❌ personal |
| **Neon** | PostgreSQL database | Free tier | — | Derrick | ❌ personal |
| **Cloudinary** | Gallery image/video storage + CDN | Free tier | — | Derrick | ❌ personal |
| **Brevo** | Transactional email (SMTP) | Free (300/day) | — | Derrick | ❌ personal |
| **ImprovMX** | Email forwarding (`info@` → Gmail) | Free | — | `janganyaderrick@gmail.com` | ❌ personal |
| **Africa's Talking** | SMS (OTP, booking notices) | Prepaid | Prepaid balance | Derrick | ❌ personal |
| **HostAfrica** | Domain registrar (`theolanalumint.co.ke`) | Domain only | ~KES 2,350/yr renewal | Derrick Omwanza | ❌ personal |
| **M-Pesa / Safaricom Daraja** | Payments (STK push) | Sandbox | — | Derrick (sandbox app) | ❌ — production is the client's |
| **Sentry** | Error tracking (backend) | Free | — | Derrick (if configured) | ❌ personal |
| **Google (Gmail)** | `theolanalumint25@gmail.com` business inbox | Free | — | Client | ✅ |

Nothing is currently billed to a card — everything runs on free tiers. That
changes when hosting moves to a paid plan / VPS (see
[`hosting`](IMPROVEMENTS_BACKLOG.md) BL-04/06) and when M-Pesa goes to production.

---

## 3. Per-service detail

### GitHub — source code

- **Repo:** `github.com/DerrickOmwanza/Theolan_WebApp`
- **What breaks without it:** no deploys (Vercel and Render both build from this
  repo on every push to `main`). The running site keeps working; you just can't
  change it.
- **Transfer:** create a GitHub account or org owned by `theolanalumint25@gmail.com`,
  then **Settings → Transfer ownership** on the repo. Vercel and Render
  integrations must be re-pointed at the new repo location afterward.
- **Developer role after:** added as a collaborator with write (or admin) access.

### Vercel — frontend hosting

- **Project:** serves the React app; production URL `theolan-web-app-qour.vercel.app`
  (until the domain cutover points `theolanalumint.co.ke` here).
- **Env var:** `VITE_API_BASE_URL` (also committed in `frontend/.env.production`).
- **What breaks without it:** the website goes down entirely.
- **Transfer:** create a Vercel account under the business email, create a Vercel
  **Team** owned by it, then **transfer the project** into that team. Re-connect
  the GitHub repo. Re-add the domain and env var.
- **Developer role after:** team member.

### Render — backend hosting

- **Service:** `srv-d8u472ugvqtc739cckv0` — Docker web service, free tier,
  Singapore region. URL `olan-backend-alsj.onrender.com`.
- **Env vars:** the full backend set (see `ENV_VARS.md`) — DB creds, JWT secrets,
  Brevo SMTP, M-Pesa, Cloudinary, Africa's Talking, CORS.
- **What breaks without it:** the entire API — every dynamic feature stops
  (login, quotes, orders, bookings, payments, admin).
- **Transfer:** create a Render account under the business email, create a
  **Workspace/Team**, transfer or recreate the service in it. All env vars must
  be re-entered (they are not exported — keep a copy in the vault). Re-connect
  GitHub. Update the M-Pesa callback URL if the service URL changes.
- **Developer role after:** team member with deploy access.
- **Note:** likely to be replaced by a VPS (BL-04 / BL-30) — **create that VPS
  account under the business email from the start** so this transfer isn't needed
  twice.

### Neon — database

- **Project:** `holy-sky-80796999` / `olan-alumint`, region `ap-southeast-1`
  (Singapore), Postgres 16. Org `org-winter-firefly-99107596`.
- **What breaks without it:** the API runs but every request that touches data
  fails. **This is the irreplaceable account** — it holds all customer, order,
  payment and gallery data. Losing access without a backup = total data loss.
- **Transfer:** Neon has **Organizations** with members. Add the business email
  as an **Owner** of the org, then remove the personal account if desired.
  Alternatively transfer the project to a new org owned by the business email.
- **Backups:** regardless of ownership, a scheduled `pg_dump` to storage the
  client controls is essential (BL-12). `backend/backups/` is manual and drifts.
- **Developer role after:** org member.

### Cloudinary — media

- **What it holds:** every gallery photo and video. Product images.
- **What breaks without it:** gallery and product images stop loading for
  visitors; new uploads fail. Existing pages that cached images may look fine for
  a while, masking the problem.
- **Env vars:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
- **Transfer:** change the account email in **Settings → Account**, or add the
  business email as a user and make it the owner. The `cloud_name` does not
  change, so no env-var change and no re-upload.
- **Developer role after:** user with admin.

### Brevo — email

- **What it does:** all transactional email via SMTP relay — OTP codes, order
  status, quotations, contact-form alerts.
- **Plan:** free, **300 emails/day** (resets midnight UTC). Domain
  `theolanalumint.co.ke` is authenticated (DKIM/DMARC).
- **What breaks without it:** email-based signup/reset fails; customers stop
  getting order updates; contact-form notifications stop.
- **Env vars:** `SMTP_HOST`, `SMTP_PORT` (**2525**), `SMTP_USER`, `SMTP_PASS`,
  `FROM_EMAIL`, `FROM_NAME`, `REPLY_TO_EMAIL`, `CONTACT_NOTIFY_EMAIL`.
- **Transfer:** **Settings → change account email** to the business address (a
  confirmation link is sent to the new address). The SMTP key stays valid.
  Domain authentication (the DNS records) is unaffected — it's tied to the
  domain, not the account.
- **Developer role after:** add as a user, or share the login via the vault
  (Brevo's multi-user is a paid feature).

### ImprovMX — email forwarding

- **What it does:** forwards `info@theolanalumint.co.ke` (and a `*` catch-all) to
  `theolanalumint25@gmail.com`.
- **Plan:** free.
- **What breaks without it:** replies to transactional emails and anything sent
  to `info@` / the domain bounce. Outbound email is unaffected (that's Brevo).
- **Transfer:** **Account Settings → change email** to the business address.
  Trivial — do this one first. The DNS records (MX + SPF) are unaffected.
- **⚠️ Currently under a personal Gmail** (`janganyaderrick@gmail.com`), separate
  from the main developer account — easy to overlook. Priority to move.

### Africa's Talking — SMS

- **What it does:** SMS OTPs and booking notifications. **Currently sandbox** and
  does not reach Safaricom numbers (see `HANDOVER_OPERATIONS.md` §3).
- **Plan:** prepaid balance — **no warning when it runs out**, SMS just stops.
- **Env vars:** `AFRICASTALKING_API_KEY`, `AFRICASTALKING_USERNAME`,
  `AFRICASTALKING_SENDER_ID` (blank until the branded ID is approved).
- **Transfer:** change the account email to the business address; move the
  prepaid balance / payment method. The branded sender ID application (KES 8,700)
  should be filed **in the business's name** regardless.
- **Developer role after:** team member.

### HostAfrica — domain registrar

- **Domain:** `theolanalumint.co.ke` — registered 10 Sep 2026, renews
  **10 Sep 2027**. Renewal ~KES 2,350 (first year was a KES 346.84 promo).
- **What breaks without it:** if the domain lapses, **the website and all
  `@theolanalumint.co.ke` email stop**, and someone else can register the name.
- **DNS:** the live zone (email records, future website records) is managed here.
- **Current decision (11 Sep 2026):** the domain stays in the developer's
  personal HostAfrica account **for now** (Option A). The VPS is being created in
  a *separate* HostAfrica account under the business email — that is fine;
  cross-account domain→server pointing is normal, done purely with DNS records.
  The email setup (MX / DKIM / DMARC) is live in this zone and a domain transfer
  now would risk disrupting it.
- **Transfer at handover:** either (a) HostAfrica **internal push** of the domain
  into the business account — quick, no EPP code, but confirm with support the
  DNS zone moves intact; or (b) change the personal account's login email to the
  business address; or (c) full registrar transfer (EPP code, ~5 days).
- **Do now:** enable **auto-renew** and set a reminder for **Aug 2027**.
- **Developer role after:** shares the login via the vault (registrars rarely
  have multi-user).

### M-Pesa / Safaricom Daraja — payments

- **Current:** **sandbox** credentials — no real money moves.
- **Env vars:** `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`,
  `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`, `SAFARICOM_ENV`.
- **Production:** the client must apply for a **Paybill / Till** and a **Daraja
  production app** in the **business's own name** — this cannot and should not be
  the developer's. See `Docs/MPESA_GO_LIVE_CHECKLIST.md`. Then the production
  keys replace the sandbox ones in Render, and `SAFARICOM_ENV=production`.
- **Ownership:** inherently the client's from day one for production.

### Sentry — error tracking

- **Current:** backend has a `SENTRY_DSN` env var; the **frontend has none**
  (BL-09) so browser errors are not tracked. Confirm the backend DSN is a real
  project and not a placeholder.
- **What breaks without it:** nothing user-facing — you just lose visibility into
  errors.
- **Transfer:** create a Sentry org under the business email, move or recreate
  the project(s), update `SENTRY_DSN` / `VITE_SENTRY_DSN`.
- **Developer role after:** org member. Low priority.

---

## 4. Transfer checklist

Work top-down. Each row: change the primary email to `theolanalumint25@gmail.com`,
move billing to the client's card (where any exists), confirm 2FA recovery is in
the client's hands, then re-add the developer as a team member.

| # | Service | Method | Effort | Priority | Done |
|---|---|---|---|---|---|
| 1 | ImprovMX | Account Settings → change email | 2 min | High (it's on a stray personal account) | ☐ |
| 2 | Brevo | Settings → change account email | 5 min | High | ☐ |
| 3 | Cloudinary | Settings → Account → change email | 5 min | High (holds all media) | ☐ |
| 4 | Neon | Org → add business email as Owner | 10 min | High (holds all data) | ☐ |
| 5 | HostAfrica | Change contact email + enable auto-renew | 10 min | High (domain = everything) | ☐ |
| 6 | GitHub | New account/org + transfer repo | 20 min | Medium | ☐ |
| 7 | Vercel | New account + team + transfer project | 20 min | Medium | ☐ |
| 8 | Render | New account + team + recreate service | 30 min | Medium — or skip if moving to a VPS (do the VPS under the business email) | ☐ |
| 9 | Africa's Talking | Change email + move balance | 10 min | Medium | ☐ |
| 10 | Sentry | New org + recreate project | 15 min | Low | ☐ |
| 11 | M-Pesa Daraja | Client applies for production in own name | — | Separate track (`MPESA_GO_LIVE_CHECKLIST.md`) | ☐ |

**Order note:** transferring GitHub, Vercel and Render breaks the deploy
integrations until re-connected — do those three in one sitting and verify a test
deploy after.

---

## 5. After transfer — the developer keeps working

Transferring ownership does **not** mean the client starts operating these. The
developer stays added as a **team member / collaborator** on every platform that
supports it (GitHub, Vercel, Render, Neon, Cloudinary, Africa's Talking, Sentry)
and continues doing all deploys and changes. The difference is that access no
longer *depends* on the developer's personal account — the client can revoke it,
or grant it to someone else, at any time.

For the few services without multi-user (HostAfrica, Brevo on free, ImprovMX on
free), the login lives in the shared vault and either party can use it.

---

## 6. Cost summary

**Today:** KES ~2,350/year (domain renewal) + prepaid SMS top-ups. Everything
else is on a free tier.

**After the planned hosting move** (BL-04/06 — still a client cost decision):

| Item | Estimate |
|---|---|
| Backend hosting (Render paid *or* VPS) | US $7–50 / month |
| Database (Neon paid, if not self-hosted on the VPS) | US $19+ / month |
| Domain renewal | ~KES 2,350 / year |
| SMS prepaid | usage-based |
| Branded SMS sender ID (one-off) | KES 8,700 |
| M-Pesa Paybill | per Safaricom's tariff |
| Brevo paid (only if >300 emails/day) | from US $9 / month |

All recurring charges should be on the **client's payment method** once
transferred.

---

## 7. Credentials vault

Logins, API keys and 2FA recovery codes belong in a password manager the client
owns — **Bitwarden** (free, sufficient) or **1Password**. Not in this repo, not
in a plain document, not in chat.

Minimum contents:

- Every service in [§2](#2-current-state-11-sep-2026): URL, username/email, password
- 2FA: which account has an authenticator app, and the **backup/recovery codes**
  for each (changing the email does **not** move 2FA — this is the most common
  lock-out cause)
- The Render environment-variable set (copy/paste block — Render does not export
  it)
- The domain EPP/auth code (from HostAfrica) in case of a future registrar move
- The Neon connection string and a note on where the latest `pg_dump` backup lives

Share it with the client as a vault "collection" or export; walk them through
adding a trusted second person (an accountant, a co-director) as a recovery
contact.
