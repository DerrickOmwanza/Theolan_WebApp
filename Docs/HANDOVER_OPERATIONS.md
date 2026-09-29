# Operations & Handover Notes

Everything that could stop working over time, what it looks like when it does,
and what to do about it. Written so the next person doesn't have to phone anyone.

**See also [`SERVICE_ACCOUNTS.md`](SERVICE_ACCOUNTS.md)** — every third-party
account, its cost, and how to transfer it from the developer's personal login to
the business. All accounts are currently under the developer's personal email;
moving them to the client is a pre-handover task (BL-43).

---

## 1. Third-party accounts — the things that run out

These are the most likely causes of a sudden "it stopped working" call. None of
them are code problems, and none produce an obvious error message.

| Service | What it does | Limit | What it looks like when it runs out |
|---|---|---|---|
| **Africa's Talking** | SMS OTPs, booking confirmations | **Prepaid balance** | SMS silently stops. Users report "no code received". Check the balance first. |
| **Brevo** | Email OTPs, contact notifications | **300 emails/day**, free forever | Emails stop until midnight UTC. Signups by email fail. |
| **Cloudinary** | Gallery images and videos | Free tier storage/bandwidth credits | Uploads fail, or images stop loading for visitors. Videos consume this fastest. |
| **Neon** | Warm standby only (audit #148) — the live database is self-hosted on the VPS | Free tier storage/compute | Only matters if the site has already failed over to Neon (see `Docs/DB_FAILOVER.md`). The automated sync refreshing it uses very little of the free tier on its own. |
| **Render** | Backend hosting | Free tier | See §2. |
| **Vercel** | Frontend hosting | Generous free tier | Unlikely to be hit. |

**Set a calendar reminder to check the Africa's Talking balance.** It is prepaid
and gives no warning.

**The database moved off Neon onto the VPS itself in audit #148** — see
`Docs/DB_FAILOVER.md` for what that changed, the new backup story (a daily local
`pg_dump`, since Neon's managed backups no longer apply), and the manual steps
for switching to the Neon standby if Postgres on the VPS fails.

---

## 2. Known platform constraints (Render free tier)

- **Outbound SMTP ports 25, 465 and 587 are blocked** on free web services
  (policy since 26 Sept 2025). Email is therefore configured on **port 2525**,
  which is not blocked. **Do not "fix" `SMTP_PORT` to 587** — it will fail with a
  silent 120-second connection timeout. See audit log #41.
- **The service spins down when idle**, so the first request after a quiet period
  takes ~50 seconds. Customers may think the site is broken. Upgrading to a paid
  instance removes both this and the SMTP restriction.
- **Free PostgreSQL expires after 30 days** — this already happened once and cost
  a full reconstruction. The database is now on Neon, not Render. Do not move it
  back to Render's free tier.

---

## 3. SMS does not reach Safaricom numbers 🔴 OPEN

**The single most important outstanding item.**

Africa's Talking sends using the shared sender ID `AFRICASTKNG`. Safaricom refuses
unregistered alphanumeric sender IDs, so **SMS never arrives on Safaricom numbers**
— while Airtel works fine.

**It fails invisibly.** Safaricom-destined messages are rejected at the API
boundary: they never appear in the AT outbox, are never billed, and no error
reaches the application. Checking the outbox will NOT show a failed message — it
will show nothing at all. Every message in the account's entire history went to an
Airtel number. Roughly two thirds of Kenyan mobile users are on Safaricom, so for
most customers the SMS channel effectively does not exist.

**Substantially mitigated.** Users can choose **email** for signup, verification
and password reset, and booking notifications now fall back to email automatically
whenever SMS is rejected (audit log #46). So a Safaricom customer **with an email
address on file** receives everything.

Still broken for Safaricom users:

- SMS itself, for anyone with **no email address** (email is optional at signup)
- **changing their phone number** — that flow must SMS the *new* number to prove
  possession, so email cannot substitute by design

**The real fix: register a branded sender ID.** This is NOT done in the dashboard
— Kenya's process is a signed letter emailed to `info@africastalking.com`.

1. Open `help.africastalking.com/en/articles/407085` and click the **draft
   letter** link to download their template
2. Complete it on company letterhead, signed by a director
3. Pay **KES 7,500 + 16% VAT = KES 8,700** via M-Pesa **Paybill 525900,
   account `ADMIN`**
4. Email the letter plus proof of payment to `info@africastalking.com`

Max **11 characters**, no spaces (hyphens and underscores allowed), must match
the company name — `OLANALUM` fits. Submissions reach Safaricom **Mon/Thu before
noon**, approved the next day; other networks take 7–14 working days.

### 🔴 After approval — the step that is easy to miss

**Registering the sender ID is not enough on its own.** Africa's Talking only
brands a message when the API request names the sender. With no `from`, they fall
back to the shared `AFRICASTKNG` — the very thing Safaricom refuses.

So once approved, set this in Render → Environment:

```
AFRICASTALKING_SENDER_ID=OLANALUM
```

`smsService` adds `from` to every request only when this is set, so it is a
one-line switch with no code change and no redeploy of the app itself. **Leave it
blank until approval** — sending an unregistered sender is rejected by the
networks, which would break SMS for Airtel customers too.

**Verify after setting it:** send a booking confirmation to an Airtel number and
check the message displays `OLANALUM` rather than `AFRICASTKNG`. Then send one to
a Safaricom number — that is the real test, and the first time it should ever
arrive. Africa's Talking' Outbox will also start showing Safaricom numbers, which
it never has (audit #34).

---

## 4. Scale ceilings built into the app

All list views paginate and grow automatically — no page counts to maintain.
Two deliberate ceilings remain:

| Feature | Ceiling | What happens past it | Fix when it matters |
|---|---|---|---|
| Gallery lightbox | **1000 published items** | Falls back to placeholder data | Window the lightbox to the current page |
| Quote page dropdown | **500 products** | Products beyond 500 unselectable | Make the dropdown searchable — do NOT just raise the limit |

Current scale: 63 gallery items, 24 products. Both are years away.

Pagination sizes: 20/page for orders and bookings, 12/page for admin gallery and
products, 16/page for the public gallery.

---

## 5. Payments — what the system can and cannot do

**It records money; it never moves money out.** The only outbound payment action
is the M-Pesa STK push that asks a customer to pay.

**The "Reverse" button on a payment is bookkeeping, not a refund.** It marks the
payment reversed, recalculates the order balance and tells the customer — but no
money changes hands. Use it for:

- a cheque returned unpaid
- a payment recorded in error
- a transaction Safaricom has already reversed

**Refunding an M-Pesa payment is not something the business can do.** Funds paid
into a till cannot be pulled back. The customer must contact Safaricom, who
verify with the till holder before considering it, and it is often refused. Plan
around this rather than promising refunds.

**Safaricom does not tell the app when it reverses a transaction.** If a reversal
happens, record it with the Reverse button or the order balance will overstate
what was received.

**Payments confirm in one of three ways**, in order of speed:

1. Safaricom's callback (instant) — needs `mpesa_callback_url` reachable
2. The status query, when the customer's browser polls after paying
3. Opportunistic reconciliation, when an admin loads the Orders page

Three exist because a lost callback used to mean money debited with no record.
If payments only ever confirm by (2) or (3), the callback URL is unreachable —
worth fixing, but nothing is lost either way.

## 6. Routine maintenance

**Re-export the data backups after significant changes** (new products, pricing
updates, a batch of gallery uploads). See `backend/backups/README.md` for the
procedure and restore order. These snapshots drift out of date silently.

**Booking time slots maintain themselves.** The system extends availability to a
rolling 12-week horizon whenever anyone views the calendar. No action needed —
but if the booking calendar ever shows no selectable dates, check `time_slots`
is not empty (audit log #37).

**Expired OTPs and refresh tokens are pruned automatically** on login, at most
once a day, keeping 7 days for audit. No action needed.

---

## 7. Domain & email — `theolanalumint.co.ke` 🟡 EMAIL LIVE, WEBSITE DNS NOT POINTED

**Registered** at HostAfrica 10 Sep 2026 (renews 10 Sep 2027 — **enable
auto-renew**). DNS is managed in the HostAfrica client area → DNS Management.

### Email — ✅ DONE (11 Sep 2026)

- **Sending:** Brevo, domain-authenticated (DKIM `brevo1`/`brevo2._domainkey`,
  DMARC `_dmarc` at `p=none`, branded `send.` subdomain). App sends as
  `"The Olan Alum-int Ltd" <noreply@theolanalumint.co.ke>`.
- **Receiving:** `info@theolanalumint.co.ke` (+ a `*` catch-all) forwards to the
  business Gmail via **ImprovMX** (free plan). MX = `mx1`/`mx2.improvmx.com`;
  SPF = `v=spf1 include:spf.brevo.com include:spf.improvmx.com ~all`.
- Render env: `FROM_EMAIL`, `REPLY_TO_EMAIL=info@…`, `CONTACT_NOTIFY_EMAIL=info@…`.
- **A Gmail filter** (`to:info@theolanalumint.co.ke` → never spam, label Business)
  keeps forwarded mail out of spam — forwarded mail is inherently borderline.
- ⚠️ **Handover:** the ImprovMX account is under a **personal Gmail**
  (`janganyaderrick@gmail.com`). Transfer it to a business account, or recreate
  the forwarding under one, before final handover — domain email receiving
  depends on it. ImprovMX free has no outbound SMTP, so staff replying from Gmail
  send from the raw Gmail address (cosmetic; upgrade or a Workspace alias fixes
  it).

### Website DNS — 🔴 not pointed yet

The apex currently has a placeholder `A @ → 76.76.21.21` (Vercel). Once hosting
is chosen: set the real `A` / `CNAME` for the apex + `www` + `api.` subdomain,
then update `VITE_API_BASE_URL`, `FRONTEND_URL`, `CORS_ORIGIN` and the M-Pesa
callback URL, and re-test payments. The code already uses `theolanalumint.co.ke`
as the fallback everywhere (BL-41), so the cutover is env-var + DNS only.

---

## 8. Data protection — handling a customer request (Kenya DPA 2019)

The Privacy Policy tells customers they may **access**, **correct** or **request
deletion of** their data, and gives `theolanalumint25@gmail.com` as the contact.
The law does not require this to be automated — but it does require that the
request is actually honoured. **A stated right that nobody fulfils is the
breach.** These are the steps.

**Respond within 30 days.** Verify the person is who they claim before acting:
ask them to send the request from the email on the account, or confirm the phone
number and a recent booking reference. Never action a request from an
unverified sender.

### "What data do you hold about me?" (access)

Everything is in Postgres. Run these in Neon's SQL editor, replacing the phone
number, and send the results as a PDF or spreadsheet:

```sql
SELECT id, name, phone, email, role, notification_preference, created_at, last_login_at
FROM users WHERE phone = '+254...';

SELECT reference_number, service_type, location, scheduled_at, status, notes
FROM bookings WHERE client_id = '<user id from above>';

SELECT reference_number, product_summary, dimensions_notes, total_price_kes,
       paid_amount_kes, status, created_at
FROM orders WHERE client_id = '<user id>';

SELECT p.amount_kes, p.method, p.status, p.paid_at
FROM payments p JOIN orders o ON p.order_id = o.id
WHERE o.client_id = '<user id>';
```

### "Correct my details"

Name, email and contact preference: the customer can do this themselves under
**Profile**. Phone number changes require an SMS to the new number, which does
not work for Safaricom customers (see §3) — for them, change it directly:

```sql
UPDATE users SET phone = '+254...', updated_at = NOW() WHERE id = '<user id>';
```

### "Delete my account" (erasure)

**There is no self-service deletion.** It must be done by hand, and it is not
simply `DELETE FROM users` — bookings, orders and payments reference the user,
so a hard delete either fails on the foreign keys or destroys financial records
the business is required to keep.

**Anonymise instead.** This satisfies erasure — the person is no longer
identifiable — while preserving the accounting trail:

```sql
UPDATE users
SET name  = 'Deleted user',
    email = NULL,
    phone = '+254000000' || LPAD((RANDOM()*999)::int::text, 3, '0'),
    password_hash = 'DELETED',
    is_active = false,
    updated_at = NOW()
WHERE id = '<user id>';
```

The phone column is `NOT NULL UNIQUE` with a format CHECK, which is why it is
replaced with a placeholder rather than emptied. Confirm completion in writing.

**Tax records:** Kenyan law requires financial records be kept for **7 years**.
Anonymising the customer while retaining the order and payment rows satisfies
both obligations. Do not delete `orders` or `payments`.

### Withdrawing consent

**Profile → How should we contact you?** lets the customer switch between SMS
and email at any time. There is currently no way to opt out of transactional
messages entirely — these are contractual necessity (confirming a booking the
customer made), not marketing, so consent is not the legal basis for them. If
marketing messages are ever added, they need their own separate opt-in.

### What is NOT collected

No cookies are set, and there are no third-party trackers — no Google Analytics,
no advertising pixels. Login tokens are held in the browser's `localStorage`,
which is strictly necessary to keep someone signed in. **This is why the site has
no cookie banner**, and that position holds only while no analytics or
advertising script is added. Add one, and a consent banner becomes mandatory.

## 9. Deploying a schema change (migrations)

**Migrations run as the first step of the container's start command**, via
`npm run migrate:deploy` (→ `scripts/run-migrations.js`, which applies all
pending migrations and **exits non-zero on failure** so the server never
starts). This is a deliberate structure (BL-05 / audit #71), but on the current
**free Docker** service it is a compromise — see the limitation below.

Nothing in `npm start` / `server.js` touches migrations. The only automatic
migration entry point is the Dockerfile `CMD`:
`sh -c "node scripts/run-migrations.js && node src/server.js"`.

### The free-tier limitation — and the real fix

A clean migration story needs migrations to run in a **separate phase** that
fails the deploy without touching the live service. On Render that is the
**Pre-Deploy Command** — but it is **paid-instance only**, and this is a free
Docker service (no Build Command for Docker either). So migrations run at
container start.

**What protects you today:** `run-migrations.js` exits non-zero on a bad
migration, so the server never starts, the new container fails its `/health`
check, and Render's zero-downtime deploy keeps the **previous** container live
and marks the new deploy failed.

**Where that protection has a hole:** a free service **spins down after ~15 min
idle**. If a broken migration deploys while the service is already cold, there is
no warm previous container to fall back to — the next visitor triggers a
cold start that crash-loops on the migration, and the site is down until it is
fixed. **This is exactly what happened in audit #15.**

**The real fix is one of:**
- **BL-04** — move to a paid Render instance. Removes spin-down *and* unlocks the
  **Pre-Deploy Command** (`npm run migrate:deploy`) → a true separate phase.
- **BL-30** — switch the backend from a Docker service to a **native Node**
  service. Native services get a **Build Command** on the free tier
  (`npm ci && npm run migrate:deploy`), which runs before the new version goes
  live. Cost: a new service = new `onrender.com` URL → update `VITE_API_BASE_URL`
  (Vercel), `CORS_ORIGIN` (Render) and the M-Pesa callback URL.

Until one of those, treat every migration deploy as needing a **warm service and
a watch on the deploy log** (see below).

### Deploying a migration safely on the current setup

1. Make sure the backend is **awake** first — hit
   `https://olan-backend-alsj.onrender.com/health` and wait for `200`.
2. Push the migration to `main`. Watch the Render deploy log.
3. The log shows `Running migrations... / ✓ Migrations complete` before the
   server boots. If it shows a migration error instead, the deploy fails and the
   old (warm) container keeps serving — fix the migration and redeploy.
4. Confirm `/health` reports `database: healthy` and spot-check the feature the
   migration was for.

### If a deploy fails on the migration step

The old (warm) container keeps serving. Read the deploy log for the SQL error,
fix the migration, redeploy. **Never** edit the schema by hand to "unblock" it —
that is exactly the drift that caused audit #18, #36, #37, #38.

---

## 10. When something breaks, check in this order

1. **Is it the platform?** Render logs, Render status, Neon status.
2. **Has something run out?** Africa's Talking balance, Brevo daily quota,
   Cloudinary credits.
3. **Is it a schema mismatch?** This project's most frequent failure mode by far:
   the app validates a value that the database rejects, or writes a column that
   doesn't exist. Symptoms are a 400/500 on save, or a change that silently
   doesn't apply. See audit log #18, #36, #37, #38, #40.
4. **Is the deploy actually live?** Render deploys take 1–2 minutes; testing too
   early has produced false conclusions more than once.

**Never run `npm run seed` against production.** `001_initial_data.js` begins by
deleting products, product_rates, technicians and time_slots. It is only safe on
an empty database.
