# The Olan Alum-int Ltd — Web Application
## What is needed from you before we can go live

**Prepared for:** The Olan Alum-int Ltd
**Date:** August 2026

---

## In short

The web application is **built and tested**. Customers can browse products, request
quotes, book site visits, track their orders and pay deposits. Your staff can manage
all of it from an admin dashboard.

What remains before the public can use it is **not development work**. It is four
things that only the business can obtain, because they require your company
registration documents, your bank details and your signature.

**We cannot proceed on your behalf on any of the four.** This document explains
what each one is, why it matters, roughly what it costs, and how long it takes.

---

## 1. M-Pesa Paybill or Till number 🔴 REQUIRED FOR PAYMENTS

**What it is:** the number customers pay into. The application already has full
M-Pesa integration built and working against Safaricom's test system — customers
receive the payment prompt on their phone, enter their PIN, and the order updates
automatically. It cannot go live without a real number registered to the business.

**Why it must be yours:** Safaricom issues these only to the registered business.
The application then uses it to request payments and to receive confirmation that
money has arrived.

**Which to choose — this decision matters:**

- **Paybill** lets the customer enter an account number. We would use the order
  reference (for example `ORD002`), which makes matching payments to orders far
  easier for your staff.
- **Till (Buy Goods)** is simpler to obtain but has no account field, so payments
  arrive without any indication of which order they belong to.

**Our recommendation: Paybill**, because the business tracks orders.

**What Safaricom will ask for:** certificate of incorporation, KRA PIN certificate,
business permit, and the director's ID.

**Time:** typically a few weeks. **Start this first — it has the longest lead time.**

**Cost:** confirm current fees directly with Safaricom. We have deliberately not
quoted a figure here rather than give you one that may be out of date.

---

## 2. SMS sender name (Africa's Talking) 🔴 AFFECTS MOST CUSTOMERS

**The problem, plainly:** text messages currently **do not reach Safaricom
numbers** — roughly two thirds of Kenyan mobile users. They are refused before
they are even sent, with no error and no charge. Airtel numbers receive them
normally.

**Why:** messages go out under a shared sender name (`AFRICASTKNG`) rather than
your own. Safaricom blocks unregistered shared sender names.

**The fix:** register a branded sender ID — for example `OLANALUM` — with Africa's
Talking. Once approved, messages arrive showing your business name instead of a
number, which also looks considerably more professional.

**Cost: KES 7,500 + 16% VAT = KES 8,700**, a one-off payment covering both
Safaricom and Airtel. Paid via **M-Pesa Paybill 525900, account `ADMIN`**.

**How to apply — this is not done in the online dashboard.**

1. Open Africa's Talking' guide:
   `help.africastalking.com/en/articles/407085`
2. Click the **draft letter** link in that page to download their template
3. Complete it on company letterhead and sign it
4. Pay **KES 8,700** via **M-Pesa Paybill 525900, account `ADMIN`**
5. Email the letter and proof of payment to **info@africastalking.com**

If the download link does not work, email them and ask for the Kenya sender ID
template — the in-account chat support works too.

**Have ready:** certificate of registration, KRA PIN, and two or three sample
messages. The samples can be taken from the live system, for example
*"The Olan Alum-int: Site visit confirmed for Fri, 4 Sep 2026 at 09:30.
Ref: BKG012. Reply CONFIRM or CANCEL."*

**Choosing the name:** maximum **11 characters**, no spaces (hyphens and
underscores allowed), and it must reflect the company name — a generic word will
be rejected. `OLANALUM` or `OLAN-ALUM` would both be acceptable.

**Time:** applications go to Safaricom on **Mondays and Thursdays before noon**,
with approval typically the following day. Other networks take 7–14 working days.

**What we have done in the meantime:** the system automatically sends an **email**
whenever a text message cannot be delivered, so no customer is left without their
booking confirmation or payment receipt. This works, but email is not as immediate
as a text, and one thing it cannot cover: **customers on Safaricom cannot change
their phone number**, because that process must send a code to the new number.

---

## 3. Domain name 🔴 REQUIRED FOR A PROFESSIONAL PRESENCE

**Current position:** the site runs on a temporary address ending in
`.vercel.app`. It works, but it is not your brand, and search engines give it no
standing.

**What is needed:** registration and DNS access for **theolanalumint.co.ke**.

**Cost:** approximately **KES 950 – 1,500 per year** from a KeNIC-accredited
registrar. This is the smallest cost on this list and the one with the widest
effect.

**Why it matters more than it appears:**

- Customers see your own web address rather than a developer's temporary one
- Search engines can begin building your ranking — this cannot start until the
  domain is live
- Your emails to customers currently show a `brevosend.com` sender address.
  With the domain verified, they come from your own name instead
- Everything already prepared for search engines — site map, business listing,
  link previews — points at this domain and begins working the moment it resolves

**What we need from you:** the domain registered, and access to its DNS settings so
we can point it at the site and verify the email sending.

---

## 4. Web hosting 🟡 A DECISION AND A SMALL MONTHLY COST

The application currently runs on a **free hosting tier**, which is suitable for
testing but not for real customers, for two reasons:

- **The site falls asleep** after periods of inactivity. The first visitor
  afterwards waits around **50 seconds** for it to wake. Most people leave.
- **Payment confirmations can be missed** while it is asleep. We have built
  safeguards that recover the money afterwards, but a payment that confirms
  minutes late is a poor experience.

**This must be resolved before taking real payments.**

### Recommended options

Prices are in US dollars, as these providers bill in dollars. Approximate Kenyan
shilling figures are given as a guide only and will move with the exchange rate.

| Platform | Approx. monthly | Suits us because |
|---|---|---|
| **Render** (recommended) | **$14 – 26** (≈ KES 1,800 – 3,400) | Already deployed there. Moving to a paid plan is a settings change, not a migration — the lowest-risk option by a wide margin. Flat, predictable pricing. |
| **Railway** | **$5 – 25** (≈ KES 650 – 3,200) | Often cheaper at low traffic. Bills by actual usage, so the amount varies month to month. Would require a migration. |
| **Fly.io** | usage-based | Lowest raw cost, more technical to operate. Best suited to serving multiple countries, which is not a current need. |

**Our recommendation: stay on Render and move to the paid plan.** The application
is already running there, the database is compatible, and the only change is
choosing a paid tier. Switching providers to save a few dollars would introduce
risk of a kind you do not want at launch.

The customer-facing part of the site is hosted separately on **Vercel**, whose free
tier is genuinely sufficient and is expected to remain so.

### What the monthly figure covers

- The application server, kept running continuously rather than sleeping
- The database, with automatic backups
- Secure connections (HTTPS), included at no extra cost

---

## Approximate total cost to launch

| Item | One-off | Recurring |
|---|---|---|
| M-Pesa Paybill | confirm with Safaricom | transaction fees per payment |
| SMS sender name | **KES 8,700** (one-off) | — |
| Domain name | — | ≈ KES 950 – 1,500 per year |
| Hosting | — | ≈ KES 1,800 – 3,400 per month |
| SMS messages | — | ≈ KES 0.80 per message sent |

**Realistically: under KES 5,000 per month to run, plus whatever Safaricom charges
for the Paybill.** For a business taking deposits online and managing its orders in
one place, this is a modest operating cost.

---

## One more small thing

The system currently holds **placeholder phone numbers** for your three
technicians. Customers now see these numbers on their bookings and orders so they
can reach the person attending. Please provide the **real numbers**, and confirm
each technician is content for customers to have them.

---

## What happens once you have these

| You provide | We do | Result |
|---|---|---|
| Domain + DNS access | Point the site at it, verify email sending | Your own web address; emails from your own name |
| Paybill + Daraja credentials | Switch payments from test to live | Customers can pay real deposits |
| Sender ID approval | Update the SMS configuration | Texts reach Safaricom customers |
| Technician numbers | Update their records | Customers can contact the right person |
| Hosting plan chosen | Move off the free tier | No more waking delays; reliable payments |

Each of these is a configuration change on our side, measured in minutes once we
have what we need. **The waiting is entirely on the applications above**, which is
why we would encourage starting the M-Pesa Paybill and the sender ID this week —
both involve third parties and neither can be hurried.

---

## Questions worth asking us

- Would you like a walkthrough of the admin dashboard before launch?
- Should customers be able to place orders online themselves, or only request a
  quote that your staff price after a site visit? *(Currently the latter, per your
  earlier guidance.)*
- Do you want the site to collect visitor statistics? It currently collects none,
  which keeps it simple under the Data Protection Act. Adding analytics is
  possible but requires a cookie consent notice.

---

*All prices quoted were checked in August 2026 and should be confirmed with each
provider before committing, as they change.*
