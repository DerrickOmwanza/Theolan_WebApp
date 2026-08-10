# M-Pesa go-live — exactly what we need

Everything else in the payment system is built and tested. This is the only
outstanding piece, and it can only be obtained by the business itself —
Safaricom issues these to the registered company, never to a developer.

---

## Part A — what to apply for

### Apply for a **Paybill**, not a Till

This is not a preference. Two concrete reasons:

1. **A Paybill has an account-number field; a Till does not.** That field is
   where the customer's order reference goes, which is how staff know which
   order a payment belongs to. With a Till, payments arrive with no indication
   of what they are for, and matching them becomes guesswork based on amount
   and timing.
2. **The application is already written for Paybill.** It sends
   `CustomerPayBillOnline`. A Till would need a different transaction type and
   a separate store number, so choosing a Till means paying for a code change
   to get a worse result.

**Apply at:** Safaricom's M-Pesa for Business portal — `m-pesaforbusiness.co.ke`
→ Apply Now.

**They will ask for:** certificate of incorporation, KRA PIN certificate,
business permit, and the director's ID.

**Lead time:** typically a few weeks. This has the longest lead time of anything
outstanding.

---

## Part B — after the Paybill is issued

Getting the Paybill is **not** the last step. It lets customers pay you
manually. To make the website send the payment prompt automatically, the
business must also create a Daraja app and take it live.

1. Create an account at **developer.safaricom.co.ke** using the business email
2. Log in → **My Apps** → create an app, enabling **Lipa Na M-Pesa Online**
3. Go to **Go Live** and submit, linking the app to the Paybill

---

## Part C — the five values to send us

Once Go Live is approved, we need exactly these. Nothing else.

| # | What | Where to find it | Looks like |
|---|---|---|---|
| 1 | **Consumer Key** | Daraja portal → My Apps → your app | long letters/numbers |
| 2 | **Consumer Secret** | same screen | long letters/numbers |
| 3 | **Passkey** (production) | issued on Go Live approval | long letters/numbers |
| 4 | **Shortcode** | the Paybill number itself | 6–7 digits |
| 5 | **Confirmation** that the app is **Production**, not Sandbox | Daraja portal | — |

**The passkey is the one people lose.** It is shown once on approval. Save it
somewhere safe the moment it appears — recovering it means going back to
Safaricom support.

### ⚠️ How to send them

**Not by WhatsApp, SMS or email.** Items 1–3 are credentials: anyone holding
them can initiate payment requests in the business's name. Treat them exactly
like a bank password.

Send them by one of:

- entered directly into the hosting dashboard by the owner (we can walk through
  it on a call, so no one else ever sees them), or
- a password manager share link, or
- read out over a phone call

If they are ever sent through a chat app, they should be treated as exposed and
**regenerated** in the Daraja portal.

---

## Part D — what we do (no client action)

For completeness, so it is clear nothing is waiting on the business:

- Set the five values as environment variables on the server
- Switch `SAFARICOM_ENV` to `production`
- Register the callback URL with Safaricom so payment confirmations reach us
- Test with a small real payment (KES 10–50) and confirm it appears against a
  real order, then reverse or absorb it

---

## What already works while this is pending

The business is **not blocked from taking deposits**. Customers can pay by
paybill and staff record the payment against the order; the balance, deposit
status, customer's order page and notifications all update exactly as they will
once the automatic prompt is live. The only difference is that a person enters
the payment rather than Safaricom confirming it automatically.

---

## Common ways this goes wrong

| Mistake | Consequence |
|---|---|
| Applying for a Till instead of a Paybill | No account field; payments cannot be matched to orders |
| Sending sandbox keys instead of production | Prompts appear but no real money moves |
| Getting the Paybill but skipping Go Live | Customers can pay manually; the website prompt still will not work |
| Losing the passkey | Back to Safaricom support to reissue |
| Sending credentials over WhatsApp | Must be regenerated |
