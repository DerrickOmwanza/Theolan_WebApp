# The Olan Glass and Aluminium — project notes

Customer-facing web app for an aluminium fabrication company in Nairobi, Kenya.
Customers browse products, get quotes, book site visits and track orders; staff
manage all of it from an admin dashboard.

## ⚠️ Read this first

**`Docs/AUDIT_LOG.md` is the project's memory** — 47 numbered items covering every
bug found, why it happened, how it was fixed, and what is still open. Several
entries record *incorrect* initial diagnoses on purpose. Read it before changing
anything; most surprises in this codebase are already explained there.

**`Docs/HANDOVER_OPERATIONS.md`** covers the operational side: third-party limits,
what runs out, and what breakage looks like when it does.

## Stack

| Part | Tech | Hosted |
|---|---|---|
| Frontend | React + Vite, Tailwind, React Query v5, react-hook-form + Zod | Vercel |
| Backend | Node + Express, Knex, Joi | HostAfrica VPS (PM2 + Nginx) |
| Database | PostgreSQL 16 | Self-hosted on the same VPS as the backend. Neon kept as a warm standby — see `Docs/DB_FAILOVER.md` (audit #148) |
| Media | Cloudinary | — |
| SMS | Africa's Talking | — |
| Email | Brevo (SMTP) | — |
| Payments | M-Pesa Daraja (STK push) | — |

```bash
cd frontend && npm run dev      # vite dev server
cd backend  && npm run dev      # nodemon
cd frontend && npm run build    # ALWAYS run before committing frontend changes
cd backend  && npm run migrate:latest
```

## Hard rules — breaking these has cost real time

1. **`SMTP_PORT` stays `2525`.** This was originally forced by Render, which blocked
   outbound 25, 465 and 587 on free web services — setting 587 there failed as a
   silent 120-second timeout with nothing useful in the logs (audit #41). The
   backend has since moved to a VPS (audit #148), and **that restriction is
   verified gone**: a full STARTTLS handshake on 587 and a direct-TLS handshake
   on 465 both complete cleanly to `smtp-relay.brevo.com` from the VPS (25 is
   blocked, as it is almost everywhere — irrelevant, since nothing here uses it).
   **Left on 2525 anyway** — it already works, switching unlocks nothing, and
   changing a working email path for no functional gain is pure downside. Change
   this only with a reason, and re-test after.

2. **Never run `npm run seed:run` or `db:reset` against production.** The seed
   begins by deleting products, product_rates, technicians and time_slots. Safe
   only on an empty database. A free-tier database expiry already forced one full
   manual rebuild — see audit #30.

3. **Booking times are wall-clock, not timezone-aware instants.** Slots represent
   business hours 09:00–16:30 and are stored as-is. Display them with
   `timeZone: "UTC"` or they shift by +3 in Kenya. **Exception:** `BookingPage`'s
   review step formats the raw picker string, which parses as local and is
   already correct — adding `timeZone: "UTC"` there breaks it. Audit #44.

4. **Taxonomy has one source: `frontend/src/data/taxonomy.js`.** Categories,
   finishes and service types were once duplicated across six files and drifted,
   making valid selections fail at the API. Backend controllers mirror it and
   migration 14 derives CHECK constraints from it. Audit #36, #39.

5. **React Query is v5.** `invalidateQueries(["key"])` and
   `keepPreviousData: true` are v4 syntax that is **silently ignored**. Use
   `invalidateQueries({ queryKey: ["key"] })` and
   `placeholderData: keepPreviousData`. The latter caused page navigation to
   bounce back to page 1. Audit #44.

6. **Paginated queries must include `page` in the `queryKey`**, or every page
   returns cached page-1 data. Audit #26.

7. **A form must never send fields its Joi schema omits.** `stripUnknown: true`
   deletes them silently, so the API returns 200 and the change is discarded.
   This shipped twice — profile updates and gallery edits. Audit #10, #40.

8. **Schema changes go in migrations, never applied by hand to the server.**
   Several columns and constraints existed only on the old Render database and
   were lost when it moved to Neon — including a `media_type` column whose
   absence broke all gallery uploads. Audit #36, #38.

9. **CHECK constraints must list every value the code can write.** This has bitten
   four times: booking service types, gallery finishes, `payments.status`
   rejecting `'cancelled'`, and `orders.payment_status` lacking
   `'partially_paid'`. The write throws, the error gets swallowed, and the
   operation silently does nothing. Derive constraint values from the
   application's own lists, as migrations 14, 17, 18 and 19 do. Audit #36, #48.

10. **Money has one code path each.** `applyPaymentToOrder` is shared by M-Pesa
    and manual payments; `derivePaymentStatus` decides payment status for both
    applying and reversing. Two paths handling the same money is how several
    bugs in audit #48 diverged in the first place. Do not add a third.

11. **Reversing a payment is bookkeeping, not a refund.** It moves no money and
    calls no payment API — deliberately, because M-Pesa funds paid into a till
    cannot be pulled back by the business. Audit #49.

12. **All customer notifications go through `notificationService.notifyClient`.**
    It honours the customer's chosen channel and falls back to email whenever
    SMS is refused — which is always, for Safaricom. Calling `sendSMS` directly
    silently excludes two thirds of customers; that bug has now occurred twice,
    in bookings and in payments. Audit #46, #50.

13. **`min-w-0` on the main content column is load-bearing.** A flex item's
    `min-width` defaults to `auto`, so it refuses to shrink below its widest
    child — one `<select>` pushed the whole dashboard past the viewport and the
    `overflow-hidden` shell clipped it, cutting cards off on every page. Same
    for `min-h-0` on `<main>` for vertical scrolling. Audit #55.

14. **Anything hover-only is invisible on a phone.** The gallery's project name
    and category sat behind `group-hover`, so on mobile they never appeared at
    all. Check every `opacity-0 group-hover:` before assuming it is decorative.
    Audit #55.

15. **Never log a credential or a raw identifier.** OTP codes and full phone
    numbers and emails were being written to Render's logs, which are readable
    by anyone with dashboard access and retained outside our control — an OTP in
    a log is a credential in a log. Use `maskPhone` / `maskEmail` from
    `backend/src/utils/redact.js` for phone numbers and email addresses, never
    log a message body (it contains the OTP), and never log the `code` at all.
    Log an ID, not an identity — `userId` is the identifier for support work.
    Audit #61.

16. **Two different time models coexist, on purpose.** Booking slots are
    **wall-clock** business hours (display with `timeZone: "UTC"`); installation
    dates are **timezone-aware instants** from a `datetime-local` picker, because
    installations are not tied to the slot grid. Do not unify them. Audit #44, #50.

## Things that look broken but are not

- **Booking slots maintain themselves.** `ensureSlotCoverage()` extends
  availability to a rolling 12-week horizon on every availability lookup. Originally
  because Render's free tier slept and scheduled jobs might never fire (audit #37).
  The backend is now on a VPS with real cron (audit #148 set one up, for the
  database backup and Neon sync) — a scheduled job would work now, but this
  mechanism isn't broken, so it hasn't been changed just because it could be.
- **Expired OTPs and refresh tokens are pruned automatically** on login, at most
  once a day, keeping 7 days for audit.
- **Payments confirm three ways on purpose** — Safaricom's callback (instant),
  a direct status query when the customer's browser polls, and opportunistic
  reconciliation when an admin opens Orders. The redundancy exists because a
  lost callback used to mean money debited with no record. Audit #48.
- ~~Render sleeps when idle, so the first request after a quiet spell takes
  ~50 seconds.~~ **No longer true** — the backend has been on a VPS since before
  audit #148, and the VPS doesn't sleep. What still sleeps is **Neon**, now just
  the standby database (audit #148) — its compute suspends when idle, so waking
  it (e.g. the 6-hourly sync, or a manual failover) can take a few seconds to
  ~50s. That's normal for Neon specifically, not a sign of an outage.

## Known gaps (deliberate, documented)

- ~~Nothing in the UI creates an order.~~ ✅ **Closed** — customers request a
  quote from the Quote page, admins set the official price after a site visit.
  Audit #47.
- **SMS does not reach Safaricom numbers** (~two thirds of the market). Africa's
  Talking rejects them at the API boundary: not logged, not billed, no error.
  Mitigated — booking notifications and OTPs fall back to email, and email is now
  required at signup. Only a branded sender ID (~KES 8,700) truly fixes it.
  **Phone-number changes remain impossible for Safaricom users**, since that flow
  must SMS the new number by design. Audit #34, #46.
- ~~WhatsApp is offered on the booking form but not integrated.~~ ✅ **Closed** —
  the option was removed rather than faked. The DB constraint still permits the
  value for legacy rows. Audit #51.
- ~~`scheduled_installation_at` and `assigned_technician_id` are never set.~~
  ✅ **Closed** — technicians can be assigned to bookings and orders, and
  installations scheduled, from the admin dashboard. Audit #50.

## Working habits that caught real bugs here

- **Predict the expected result before testing.** Several failures returned HTTP
  200 while doing nothing — a slot horizon that never moved, a gallery edit that
  discarded fields, an SMS provider rejection reported as success. Checking the
  actual number against the expected one is what exposed them.
- **Verify before committing:** `node --check` for backend files, a Babel parse
  for JSX, and `npm run build` for anything in the frontend.
- **A "success" log is not evidence.** `sendSMS` logged "SMS sent successfully"
  while printing the provider's failure status on the same line. Audit #46.
