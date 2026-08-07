# Customer journey — end-to-end test script

One pass through the app as a real customer: sign up, browse, request a quote,
book a site visit, track the order, pay the deposit.

**How to use this.** Each step states the expected result *before* the action.
Read it, then do the action, then compare. This is not ceremony — several
failures in this project returned HTTP 200 while doing nothing at all (a gallery
edit that discarded fields, a slot horizon that never moved, an SMS rejection
reported as success). They were only ever caught by checking the actual result
against a stated expectation. If you skip the prediction, you will skip the bug.

Mark each step ✅ or ❌. For ❌, note **what you expected** and **what happened**.

---

## Before you start

- [ ] **Wake the backend first.** Render's free tier sleeps. Load any page and
      wait — the first request can take ~50 seconds. This looks like an outage
      and is not one. Do this before timing anything else.
- [ ] Use a **real email address you can open**. Email is the OTP channel that
      actually works.
- [ ] Use a **Safaricom number if you have one** — that is two thirds of the
      market and the case most likely to break.
- [ ] Have the **admin dashboard open in a second browser** (or a private
      window). Two steps below are blocked until an admin acts, and you will
      think the app is broken if you don't know that in advance.

### Things that are known and are NOT bugs

Do not spend time chasing these:

| You will see | Why |
|---|---|
| No SMS on a Safaricom number | Africa's Talking rejects them at the API boundary. Email fallback covers it. Needs the KES 8,700 sender ID. Audit #34, #46. |
| OTP email from a `brevosend.com` sender | Brevo domain authentication needs DNS access. Audit #41. |
| M-Pesa debits, then reverses itself | Sandbox behaviour. Real money moves and comes back. Audit #57. |
| First page load takes ~50 s | Render cold start. |

---

## Part 1 — Signup

**1.1** Go to `/auth/signup`. Enter a name, phone, email, and a password of
`abc` (deliberately too weak).

> **Expect:** submission is blocked with a message naming what is missing —
> min 8 characters, uppercase, lowercase, digit. Not a generic "invalid".

**1.2** In the password field, click the **eye icon**.

> **Expect:** the password becomes readable, the icon changes to a crossed-out
> eye, and **the form does NOT submit**. (A toggle button inside a form submits
> it unless it is explicitly `type="button"` — this is the specific thing to
> confirm.) Click again and it re-masks.

**1.3** Fix the password to something valid, and type a **deliberately
different** value into Confirm Password.

> **Expect:** "Passwords do not match", pointing at the confirm field.

**1.4** Make them match. Reveal both fields and confirm they read identically.

> **Expect:** both show the same text. This is the whole reason the toggle
> exists — a mistyped password at signup becomes a locked-out customer.

**1.5** Leave the SMS consent box **unticked** and submit.

> **Expect:** blocked, with a consent message. Consent is a Data Protection Act
> requirement, not a nicety — it must not be bypassable.

**1.6** Tick consent, choose **SMS** as the verification channel, and submit.

> **Expect:** you reach the OTP screen. On Safaricom, **no SMS arrives** — the
> code should arrive **by email instead**. Confirm the email actually lands.
> If neither arrives, stop and report: that is a real failure.

**1.7** Enter a **wrong** 6-digit code.

> **Expect:** rejected, and you stay on the page. Repeat 5 times — the attempt
> is capped and further tries are refused even if you then type the right code.

**1.8** Request a new code, enter it correctly.

> **Expect:** verified, and you are taken to log in.

**1.9** Log in with your new phone and password. Use the eye icon to check the
password before submitting.

> **Expect:** you land on **`/orders`** (your dashboard), not the home page.

---

## Part 2 — Browse products

**2.1** Go to `/products` **on your phone**.

> **Expect:** one product per row, each with a **large, clearly visible image**
> — the image is the point, not the text. Descriptions are hidden on mobile by
> design.

**2.2** Same page on a laptop.

> **Expect:** descriptions appear, clamped to two lines — not the full
> paragraph, and not absent. (Both failure modes have shipped here before.)

**2.3** Page through to page 2, then back to page 1.

> **Expect:** it moves smoothly and **stays** on the page you chose. Being
> bounced back to page 1 is a specific bug that has occurred twice.

**2.4** Open `/gallery` on your phone.

> **Expect:** each item's project name and category are **visible without
> hovering**. Hover-only text is invisible on a phone. Audit #55.

---

## Part 3 — Request a quote  ⭐ *the main conversion path*

**3.1** **Log out.** Then go to `/quote` and fill in the whole form — product,
width, height, quantity, finish. Click **Calculate**.

> **Expect:** an estimate range in KES.

**3.2** Now click **Request Quote** while still logged out.

> **Expect:** you are sent to the login page with a message about attaching the
> quote to your account.

**3.3** Log in.

> **Expect:** you are returned to **`/quote`** — *not* dumped on your dashboard.
> **This was broken until now** (the quote page and the login page disagreed
> about how to pass the destination), so it is the single most important check
> in this document.
>
> ⚠️ **Known limitation:** you will land on `/quote` with the form **empty** —
> the route is restored, the answers are not. Re-enter them. See "Open
> questions" at the end.

**3.4** Re-enter the details, Calculate, then Request Quote while logged in.

> **Expect:** a success toast **containing a reference number**, and you are
> taken to `/orders`.

**3.5** Look at the new entry in `/orders`.

> **Expect:** it is visible, shows the reference number, and is clearly marked
> as an **estimate awaiting a site visit** — not a confirmed price.

---

## Part 4 — Book a site visit

**4.1** Go to `/booking`. Try to advance past step 1 **without** picking a
service.

> **Expect:** blocked with "Select a service type".

**4.2** Pick a service, go to **Date & Time**.

> **Expect:** real selectable slots between **09:00 and 16:30**, and **no
> weekend or past dates**.

**4.3** Note the exact time you select, then continue to **Review**.

> **Expect:** the review step shows **the same time you picked**. A one-off
> +3 hour shift here is a known class of bug in this app (Kenya is UTC+3) — if
> the review says 12:00 and you picked 09:00, report it immediately.

**4.4** Confirm the booking.

> **Expect:** success, with a reference number.

**4.5** Check your phone **and** your email.

> **Expect:** a confirmation arrives. On Safaricom, expect **email, not SMS**.
> Confirm the date and time in the message match what you booked — the message
> is generated separately from the screen.

**4.6** Open `/bookings`.

> **Expect:** the booking is listed with the correct date, time and reference.

**4.7** Cancel the booking, giving a reason.

> **Expect:** status changes to cancelled, **the reason you typed is stored and
> shown back to you**, and a cancellation notice reaches you. A cancellation
> that returns success but shows no reason is the silent-discard failure.

---

## Part 5 — Track the order

**5.1** Open the order from Part 3 in `/orders`.

> **Expect:** status and payment status are shown in plain language, and the
> estimate is visible.

**5.2** 🔗 **Admin step — required to continue.** In the admin dashboard, open
this order and set the **official price** after the "site visit".

> **Expect (as the customer):** refresh `/orders` and the price updates to the
> official figure, and a **40% deposit** is now shown as due.
> **Until an admin does this, there is nothing to pay** — if the pay button is
> absent before this step, that is correct behaviour, not a bug.

**5.3** Open the order detail page.

> **Expect:** the deposit amount shown is **40% of the official price**. Check
> the arithmetic yourself.

---

## Part 6 — Pay the deposit

> ⚠️ Sandbox M-Pesa **really debits** the number and then reverses it. Use your
> own number and expect the money back.

**6.1** Click **Pay with M-Pesa**.

> **Expect:** the amount is **pre-filled with the outstanding deposit**, not the
> full balance.

**6.2** Submit and watch the screen.

> **Expect:** an STK prompt on the phone, and the page waits and polls for up to
> **90 seconds**. It must **not** give up after ~5 seconds — that was a real bug
> (any non-zero code was treated as terminal failure) and this is the check that
> would catch a regression. Audit #57.

**6.3** Enter your PIN and complete.

> **Expect:** the page detects success on its own without a manual refresh;
> payment status becomes **Deposit Paid**; the balance drops by what you paid.

**6.4** Deliberately **cancel** the STK prompt on the phone instead of paying.

> **Expect:** a clear "cancelled" message reasonably quickly — and **no payment
> recorded**. The order must be unchanged.

**6.5** Check your email/SMS.

> **Expect:** a payment confirmation, with an amount matching what you paid.

---

## Part 7 — Account

**7.1** Go to `/account/security`. Change your password — reveal each of the
three fields to confirm what you typed.

> **Expect:** all three toggle independently; the current-password field rejects
> a wrong value; the change succeeds and logs you out or asks you to log in
> again.

**7.2** Log back in with the **new** password.

> **Expect:** works. Then confirm the **old** password no longer does.

**7.3** In `/account/profile`, change your name and save.

> **Expect:** it persists after a refresh. A save that reports success but
> reverts on refresh is the `stripUnknown` silent-discard bug — it has shipped
> twice. Audit #10, #40.

---

## Record your results

| Part | ✅/❌ | Expected | Actually happened |
|---|---|---|---|
| 1 Signup | | | |
| 2 Products | | | |
| 3 Quote | | | |
| 4 Booking | | | |
| 5 Tracking | | | |
| 6 Payment | | | |
| 7 Account | | | |

---

## Open questions this run should settle

1. **A brand-new customer still loses their destination.** Step 3.3 is fixed for
   someone who already has an account. But quote → login → *Sign up* → OTP →
   login drops the destination at three separate hops, so a first-time customer
   still lands on the dashboard. Worth fixing only if it bites during this run —
   and note that even fixed, the *form contents* are still lost.
2. **Should a quote draft survive login at all?** Restoring the route but not
   the answers (step 3.3) is half a fix. Persisting the draft is the real
   solution, and is a deliberate decision rather than a bug.
3. **48-hour cancellation actually fires at 45 hours** (audit #44). Only matters
   if you cancel close to the boundary.
