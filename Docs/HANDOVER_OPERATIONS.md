# Operations & Handover Notes

Everything that could stop working over time, what it looks like when it does,
and what to do about it. Written so the next person doesn't have to phone anyone.

---

## 1. Third-party accounts — the things that run out

These are the most likely causes of a sudden "it stopped working" call. None of
them are code problems, and none produce an obvious error message.

| Service | What it does | Limit | What it looks like when it runs out |
|---|---|---|---|
| **Africa's Talking** | SMS OTPs, booking confirmations | **Prepaid balance** | SMS silently stops. Users report "no code received". Check the balance first. |
| **Brevo** | Email OTPs, contact notifications | **300 emails/day**, free forever | Emails stop until midnight UTC. Signups by email fail. |
| **Cloudinary** | Gallery images and videos | Free tier storage/bandwidth credits | Uploads fail, or images stop loading for visitors. Videos consume this fastest. |
| **Neon** | The database | Free tier storage/compute | Slow queries, or connection failures. |
| **Render** | Backend hosting | Free tier | See §2. |
| **Vercel** | Frontend hosting | Generous free tier | Unlikely to be hit. |

**Set a calendar reminder to check the Africa's Talking balance.** It is prepaid
and gives no warning.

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

**The real fix:** register a branded sender ID in the Africa's Talking dashboard
(Product Request). Published cost was **KES 7,500 + VAT ≈ KES 8,700 one-off**,
approval 2–5 business days, submissions Mon/Thu before noon. Needs a letter on
company letterhead, sample messages, registration certificate and KRA PIN. The ID
is max 11 characters and must match the company name — e.g. `THEOLAN`.
**Confirm current pricing with Africa's Talking before paying.**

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

## 7. Domain — `olanallumint.co.ke` 🔴 OPEN

The domain does not resolve. Consequences:

- the site is only reachable at the Vercel URL
- Brevo cannot authenticate the sending domain, so OTP emails show a
  `brevosend.com` sender address instead of the company's own

**Domain authentication only needs DNS records at the registrar — the website
does not need to be working first.** Whoever registered the domain needs to
provide DNS access.

---

## 8. When something breaks, check in this order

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
