# Improvements & Changes Backlog

**Created:** 8 September 2026
**Owner:** delivery team
**Purpose:** single working list of every change we intend to make before (and
shortly after) launch. Combines the findings from
[`SYSTEM_ANALYSIS_2026-09.md`](SYSTEM_ANALYSIS_2026-09.md) with new items raised
by the project manager on 8 Sep. We work through these **one at a time**; update
the **Status** column as each is done and cross-reference the commit.

**Status key:** `TODO` · `IN PROGRESS` · `DONE` · `BLOCKED` (waiting on client) ·
`WONTFIX`
**Priority:** `P0` launch blocker · `P1` before launch · `P2` soon after ·
`P3` nice to have
**Effort:** `S` < half a day · `M` ~1–2 days · `L` > 2 days

---

## A. Brand, content & UI (raised 8 Sep)

### BL-01 — "Aluminium Solutions" wording implies aluminium only  ·  P1  ·  M  ·  DONE

Widened the site's *framing* from "aluminium fabricator" to "aluminium & interior"
(audit #76). The company's full range (gypsum, cabinets, tiling, glass, railings,
shower cubicles) was already in the product carousel and the About story — only
the headlines/titles/meta said "aluminium".

- **Hero (desktop + mobile):** eyebrow → "Nairobi's Aluminium & Interior
  Specialists"; H1 → **"Precision Crafted Aluminium and Interior Solutions"**
  (the client's exact phrase, cobalt highlight on "Aluminium and Interior");
  sub-copy names the interior trades.
- `useDocumentTitle` on Home/Products/Quote/Gallery; "Aluminium Product
  Catalogue" ×3 → "Product Catalogue"; Footer blurb; FeaturedProjects &
  ImageGalleryItem captions; About hero intro + 2 VALUES lines; OrdersPage
  subtitle.
- `index.html` static `<title>` / description / OG / Twitter / JSON-LD all
  widened. `emailService.js` OTP subject "Olan Aluminium" → "The Olan Alum-int
  Ltd".
- Left: genuinely-aluminium product descriptors, the client-approved About
  Story/Mission/Vision (#23), taxonomy keys.
- Verified: eslint + `npm run build` + backend lint clean; **browser-checked**
  Home (desktop + mobile) and Products — headline wraps cleanly, no layout
  break. Found + logged BL-33 (emailService hard-codes `theolan.co.ke`).

### BL-02 — No social media links anywhere on the site  ·  P1  ·  S  ·  DONE

**Shipped** (audit #77):
- `frontend/src/config/social.js` — one list `{ key, label, url }` for facebook /
  instagram / x / tiktok / youtube / linkedin. A platform renders only if its
  `url` starts with `https://` (empty/placeholder skipped) — safe to list before
  the URL is known.
- `frontend/src/components/SocialLinks.jsx` — footer icon row, inline brand SVGs
  (CSP-safe), 40px targets, `target="_blank" rel="noopener noreferrer"`,
  per-link `aria-label`. Renders nothing when nothing is configured.
- `index.html` JSON-LD gained `"sameAs": ["https://www.facebook.com/Theolanalumintltd"]`.

**Live:** Facebook, Instagram, X, TikTok, LinkedIn (client supplied 10 Sep;
mobile share links were stripped to canonical URLs). YouTube not set (none).
LinkedIn is the founder's personal profile — business has no company page.

**To add YouTube (or change any):** put the URL in `config/social.js` AND the
`sameAs` array in `index.html`. No component change.

Browser-verified: 5 icons render as a clean 40px row, no wrap at 375px, no
console errors.

---

### BL-03 — M-Pesa "Pay" button missing from the customer order page  ·  P0  ·  S  ·  DONE (not a bug) + 1 small fix applied

**Report (PM, 8 Sep).** On a recent visit to the customer dashboard, the M-Pesa
pay button — the one that triggers the STK push — was not showing.

**Investigation (8 Sep, against the live Neon DB `olan-alumint` / `holy-sky-80796999`).**

The Pay button and the `PaybillInstructions` panel both live only on
`frontend/src/pages/OrderDetailPage.jsx` (there is no pay button on the orders
list), gated by `canPay`:

```js
const canPay =
  order && !isCancelled && remaining > 0 && order.status !== "installed";
```

**Every order in production is in a terminal, non-payable state** — so `canPay`
is correctly `false` for all of them and the button correctly does not render:

| Ref | status | total | paid | canPay | why hidden |
|---|---|---|---|---|---|
| ORD004 | `cancelled` | 30 | 12 | false | cancelled |
| ORD003 | `installed` | 30,000 | 0 | false | installed (see BL-29) |
| ORD002 | `cancelled` | 50 | 50 | false | cancelled + fully paid |
| ORD001 | `cancelled` | 45,000 | 0 | false | cancelled |

No order has been created since 11 Aug; the three most recent were cancelled and
one was marched to `installed` during testing. **This is not a regression** —
`canPay` and `remaining` are unchanged since the first commit; the backend
response still returns numeric `total_price_kes` / `paid_amount_kes` at
`data.data.*`; nothing in the recent analytics/order commits touched
`getOrderDetail`.

**Verification path (for the team):** as a customer, request a quote (creates a
`quoted` order); as admin, set the official price; reopen the order as the
customer → the Pay button and paybill panel now appear and the STK flow can be
tested. Follow `Docs/CUSTOMER_JOURNEY_TEST.md` §5–6.

**Small fix applied while here** (`OrderDetailPage.jsx`, commit pending): the
button *did* show for a `quoted` order that had **not yet been priced**, asking
for the full calculator **estimate** — contradicting the "Estimate only" banner
next to it and the client's deposit-after-pricing model. `updatePricing` leaves
the order at `status: 'quoted'` and only fills in `deposit_amount`, so `canPay`
now also requires *"priced"* — `deposit_amount_kes` is set — before offering
payment on a `quoted` order. Balance payments on `confirmed`/`fabrication`/
`ready` orders are unaffected. Build + lint clean.

**Outcome:** no defect; behaviour is correct for the current data. One
consistency fix applied. Spawned **BL-29** for the `installed`-but-unpaid edge.

---

## B. Infrastructure, hosting & scaling (from system analysis §7–§8)

### BL-04 — Move backend off Render free tier; run ≥2 instances  ·  P0  ·  M  ·  BLOCKED (cost decision)

Free tier → ~50 s cold starts, missed M-Pesa callbacks, single point of failure,
SMTP port-587 block. Target: Render paid plan, **2 instances behind the
load balancer with a `/health` health check**, autoscaling if available. Gives
zero-downtime rolling deploys and redundancy. Est. US $25–50/mo for 2 small
instances. Also removes the need for the port-2525 SMTP workaround (optional to
change).
**Depends on:** client approving the monthly cost (see
`CLIENT_LAUNCH_REQUIREMENTS.md` §4).

### BL-05 — Run DB migrations as a release step, not in the web start command  ·  P0  ·  S  ·  PARTIAL (code done; clean fix blocked on plan → BL-04 / BL-30)

Migrations ran at server start in three overlapping places, so a bad migration
crash-looped the whole backend (audit #15).

**Code shipped** (audit #71): one entry point, `npm run migrate:deploy` (exits
non-zero on failure). `npm start` / `server.js` never touch migrations
(grep-confirmed). `Dockerfile` CMD is now
`sh -c "node scripts/run-migrations.js && node src/server.js"`. `node --check` +
lint clean.

**Could not finish it cleanly.** A true separate deploy phase needs Render's
**Pre-Deploy Command** — which is **paid-only** (confirmed in the dashboard), and
Docker services have no free Build Command. So on the current free Docker service
migrations still run at container start. Protection: a failed migration → server
never starts → `/health` fails → Render keeps the previous container live.
**Hole:** if the free service has spun down (~15 min idle), there is no warm
container to fall back to and a broken migration deploying cold causes an outage
(the #15 scenario).

**Interim procedure** (in `HANDOVER_OPERATIONS.md` §9): warm `/health` before
deploying any migration, then watch the deploy log.

**Real fix — do one of:**
- **BL-04** — paid instance (removes spin-down + unlocks Pre-Deploy Command)
- **BL-30** — switch to a native Node service (free Build Command)

**Before BL-11**, exercise a migration deploy on a warm service with the log
watched — do not assume it "just works".

### BL-06 — Move database to a paid Neon plan + use the pooled connection string  ·  P0  ·  S  ·  BLOCKED (cost decision)

Free Neon autosuspends (~5 min idle → cold first query), has a low connection
ceiling and only limited restore history. Target: Neon paid plan (warm compute,
autoscaling, point-in-time restore). ✅ **`DB_HOST` is already the `-pooler`
host** (confirmed 10 Sep, BL-20) — the connection-string half is done. What
remains: the paid plan, and setting `DB_POOL_MAX` so
`DB_POOL_MAX × instance_count` stays well under Neon's connection limit
(e.g. `max: 10` with 2 instances).
**Depends on:** client cost approval.

### BL-07 — Enable Redis for the rate limiter (required before multi-instance)  ·  P1  ·  M  ·  TODO

`express-rate-limit` currently uses the in-memory store → per-instance counters,
reset on every deploy/restart. With 2+ instances the limits are effectively
multiplied and inconsistent. `config/redis.js` is already written and no-ops
safely when `REDIS_HOST` is unset. Provision Redis (Render Key Value / Upstash),
set `REDIS_HOST`, and point both rate limiters at a Redis store.
Optional follow-on: cache `GET /products` and `GET /products/gallery`
(highest-volume public reads, change rarely).
**Depends on:** BL-04 landing first is ideal but not required.

### BL-08 — Scope the `Cache-Control: no-store` header off public GET routes  ·  P1  ·  S  ·  DONE

`server.js` set `no-store` on **all** `/api/*` responses (to kill an axios-304
empty-body bug), blocking any caching of the public catalogue/gallery.

**Shipped** (audit #73): `src/middlewares/cache.js` — `noStore` stays the
default; `publicShortCache` opts `GET /api/v1/products` and
`GET /api/v1/products/gallery` into `Cache-Control: public, max-age=60`. Uses
plain `max-age`, **no** revalidation, **no** ETag (ETags stay globally off) → no
`304` code path, so the old bug can't recur. Header only set on a **2xx**
response, so errors are never cached. Everything else keeps `no-store`.
5 unit tests in `tests/cache.test.js`, all green. `node --check` + lint clean on
the touched files.

**Updated** (audit #103): `max-age` cut from 60s to 15s — launch-day feedback
was that a just-made edit took up to a full minute to appear, and repeated
refreshes inside that window all served the same cached response, which read
as broken rather than slow. Also gave the admin Gallery page its own
uncached `GET /products/gallery/admin` route (mirroring the Products
admin/public split) instead of reusing the cached public route, since the
admin's own browser cache was masking their own edits independent of this
`max-age` value.

Deliberately **did not** add `ETag`/conditional requests (the whole point of the
original fix was to avoid them). Payoff is browser-side now; compounds with a
CDN/Redis (BL-04 / BL-07).

### BL-09 — External uptime monitoring on `/health`  ·  P1  ·  S  ·  DONE (monitor); TODO (frontend Sentry)

**Shipped 11 Sep 2026:** UptimeRobot monitor on
`https://olan-backend-alsj.onrender.com/health`, 5-minute interval, email
alerts. Timeout deliberately set to **60s, not the default ~30s** — a real,
measured cold-start took 33.5s (Render's free-tier spin-down), and the
default timeout produced exactly one false "down" incident during setup
before this was caught and fixed.

**At the VPS cutover (audit #107):** this needs one edit, not a redo — swap
the URL to `https://api.theolanalumint.co.ke/health` and drop the timeout
back down to something normal (~10s), since PM2/Nginx won't have Render's
sleep behaviour.

Add UptimeRobot / Better Stack hitting `/health` every 1–5 min. On the free tier
it doubles as a keep-warm ping; after BL-04 it is the outage alarm. Wire alerts
to email/SMS/Slack.

**Sentry (from BL-20, 10 Sep):** backend has `SENTRY_DSN` set; **Vercel has no
`VITE_SENTRY_DSN` → the frontend reports errors nowhere.** Add a Sentry React
project DSN to Vercel. First confirm the backend `SENTRY_DSN` is a real value,
not the `https://example@sentry.io/12345` placeholder.

### BL-10 — Fix / remove the stale CI deploy job  ·  P2  ·  S  ·  DONE

**Fixed** (audit #86): removed the `deploy` job — Vercel and Render both deploy
natively on push to `main` (the job was a redundant Vercel action + a dead
Railway `echo`). Restructured to `lint` / `test-backend` (PG service) /
`frontend` (tests + build). **Frontend tests now run in CI** (28, verified
passing — they never did before). Triggers narrowed to `main`. Pipeline renamed
`CI`.

### BL-30 — Switch the backend from a Docker service to a native Node service on Render  ·  P2  ·  M  ·  TODO (evaluate)

Surfaced by BL-05. The backend runs as a **Docker** web service, and the
Dockerfile does nothing special — `node:20-alpine`, copy `backend/`,
`npm install --only=production`, run. A **native Node** Render service would be
simpler *and* gets a **Build Command on the free tier** (`npm ci && npm run
migrate:deploy`), which is the clean home for migrations that Docker-on-free
lacks (see BL-05). It also tends to build faster and cold-start faster than a
container.

**Cost of the switch:** Render can't convert a service in place — you create a
new one, which gets a **new `*.onrender.com` URL**. That means updating
`VITE_API_BASE_URL` (Vercel), `CORS_ORIGIN` / `CORS_ORIGIN_PATTERNS` (Render),
`FRONTEND_URL`, and the **M-Pesa callback URL** (and re-testing payments).
Manageable, but it is infra churn — best done deliberately, not the week of
launch, and it may be moot if **BL-04** (paid instance, which unlocks Pre-Deploy
Command) happens first. Decide BL-04 vs BL-30 together.

**If BL-30:** delete `Dockerfile`, `.dockerignore` (backend), `docker-compose.yml`
can stay for local dev; set Render Build Command + Start Command (`npm start`);
revert the `Dockerfile` CMD comment work in BL-05 to a plain Build-Command note.

---

## C. Data integrity & correctness (from system analysis §6)

### BL-11 — Add the booking active-slot unique index as a migration  ·  P1  ·  S  ·  DONE (deployed + verified)

`idx_bookings_unique_scheduled_active` — DB-level backstop against
double-booking a site visit (audit #9), created by hand on old Render, **lost in
the Neon move** (confirmed absent in `pg_indexes` on the live DB).

Migration `20240101000020_add_booking_unique_slot_index.js` —
`CREATE UNIQUE INDEX IF NOT EXISTS ... ON bookings (scheduled_at) WHERE
status <> 'cancelled'`, predicate matched to `findConflict`. Pre-flighted
(0 violations), shipped `ee87226`, deployed via the BL-05 container path.
Verified on the live DB: `knex_migrations` at `20240101000020`, `pg_indexes`
shows the UNIQUE index with the correct predicate, `/health` healthy on the new
container. Audit #72. First migration through the BL-05 path — worked.

### BL-12 — Automated off-site database backup  ·  P1  ·  S  ·  TODO

Neon free retention is limited; `backend/backups/` is manual CSV that drifts.
Once on a paid Neon plan (BL-06) enable PITR; regardless, add a scheduled
logical dump (`pg_dump`) to object storage (or a GitHub Actions cron committing
an encrypted dump). Document restore order in `backend/backups/README.md`.
The `gallery_photos` table has been lost once already — it must be in the backup.

---

## G. Document generation & reporting (raised 8 Sep)

**→ Consolidated design: [`DOCUMENTS_AND_REPORTS_SPEC.md`](DOCUMENTS_AND_REPORTS_SPEC.md)**
(reconciles the two client `.docx` specs with the **real quotation samples** the
client sent 11 Sep). Key finding from the samples: **no VAT line** → no eTIMS,
plain commercial document, big simplification vs the `.docx` spec. Line items are
**admin-written free text** with free-form units ("3.1 M²", "91.25 square foot"),
so an editable `order_line_items` table is needed. Renderer: `@react-pdf/renderer`
(pure JS — safe on the 1 GB VPS), never Puppeteer. Nothing built yet.
BL-27 + BL-28 share the same rendering/storage/delivery plumbing — one epic.

### BL-27 — Customer invoice (+ quotation PDF) generation & delivery  ·  P1  ·  L  ·  DONE (code) — pending client sign-off on Part C

**Data model + migration done and verified** (audit #93):
`backend/src/constants/documents.js` + migration `20240101000021_create_order_documents.js`
— `order_line_items`, `order_documents` (no VAT column), `document_counters` (for
gapless numbering). Tested against a scratch DB running the real migration chain
and the real `orders`/`users` tables: forward/rollback/forward clean, inserted a
document matching the client's actual `Quote-2401` sample (totals matched
exactly), all 3 CHECK/UNIQUE constraints correctly rejected bad data, cascade
delete verified.

**Service layer done and load-tested** (audit #94): `DocumentService` +
`OrderLineItemModel`/`OrderDocumentModel` + `DocumentController` + 5 admin routes
nested under `orders.js` (line items CRUD, generate, list, void). Line totals are
always server-computed (never trusted from the request). Load-tested against a
real database: reproduced the client's `Quote-2401` sample exactly, and **5
concurrent generations on one order all got distinct sequential numbers** —
proves the row-lock numbering holds under real concurrency. No customer-facing
routes yet (deliberate — deferred to the PDF slice below).

**PDF template done and verified against both real client samples** (audit #95):
`backend/src/pdf/documentTemplate.js` (`@react-pdf/renderer`, plain
`React.createElement` — no JSX transpiler on the backend) +
`DocumentService.renderPdf()` + `GET /api/v1/orders/:id/documents/:documentId/pdf`
(admin only). Rendered both `Quote-2401` and `Quotation-2403` and read the
output PDFs back — totals matched the client's real documents to the shilling,
title/label/intro swap correctly by document type, and the no-company/no-email
individual-customer case degrades cleanly. Logo embeds as a base64 data URI
(a raw file path silently dropped it via a failed `fetch()`).

**Admin UI done and walked through end-to-end in a real browser** (audit #96):
"Manage Documents" panel on `AdminOrdersPage.jsx` — editable line-items table,
Generate Quotation/Invoice, a Documents Issued list with Download PDF + Void.
Typed the real `Quote-2401` line items into the live form (running total read
KES 58,520 before saving), saved, generated `OQ-0001`, downloaded it
(200 OK, ~35 KB, matches the verified PDF size), voided it, then generated
`OI-0001` on the same order and confirmed the two number series are
independent. Frontend lint + build clean.

**Customer download + delivery done and verified** (audit #97):
`DocumentService.sendDocument` renders the PDF, uploads an immutable copy to
Cloudinary (raw resource), marks the document `sent`, logs a timeline event,
and emails it as an attachment (`EmailService.sendDocument`, reusing the BL-42
branded sender) — render+upload happen **before** the DB write, so a failed
upload leaves nothing half-done. Two new customer routes
(`GET /orders/:id/my-documents`, `.../:documentId/pdf`), `protect`-only with
service-level ownership + status checks — a draft or voided document is
invisible even to its owner. Admin gets a **Send/Resend** button; the customer
gets a **Documents** card on `OrderDetailPage.jsx`. 11 orchestration assertions
passed on a real database (no-email, voided, and Cloudinary-unconfigured paths
all correctly reject with no partial state; cross-client/cross-order access
blocked), plus a live browser walkthrough on both the admin and customer sides.

**All of BL-27's original acceptance criteria are met except one**: *"VAT
handling matches the client's registration status (confirmed in writing)"* —
the code has no VAT (matches the real samples), but written client
confirmation is still outstanding (Part C, item 1 below). Everything else —
generate, sequential gapless numbers under real concurrency, render correctly,
customer download + email delivery — is built and verified.

**Remaining before this is fully "shipped":** the 9-item client sign-off list
in `Docs/DOCUMENTS_AND_REPORTS_SPEC.md` Part C (VAT confirmation, which
document types they actually want, the signature image, whether the payment
details on the document are current, etc.) and wiring the "Generate Quotation"
trigger into the pricing flow (`PATCH /orders/:id/pricing`) if the client wants
it automatic rather than a separate manual step — today it's a deliberate
manual action on the admin panel. Then **BL-28** (admin reports) is next.

**What the client wants.** A formal invoice generated and delivered to the
customer. The existing `Quotation PDF Generator Specification.docx` covers the
sibling document (the formal quote); build the shared foundation once and
produce both.

**Where it fits in the current flow.**

```
quote request → order at 'quoted' (customer estimate)
        │
   admin sets official price (PATCH /orders/:id/pricing) ──▶ GENERATE:
        │                                                    • Quotation PDF (the formal offer)
        │                                                    • Proforma invoice for the 40% deposit
        ▼
   customer receives it (email attachment + download button on the order page)
        │
   deposit paid ──▶ (optional) issue updated invoice / deposit receipt
        │
   balance paid in stages ──▶ receipt per payment
        │
   installed ──▶ (optional) final tax invoice / completion note
```

The natural trigger is **"admin sets the official price"** — that is the moment a
priceable, sendable document exists. A "Generate / Re-generate document" button
on the admin order panel (matching the spec), plus automatic generation on
pricing, plus a customer-side download button on `OrderDetailPage`.

**Open questions for the client (these change the design materially):**
1. **Is the business VAT-registered?** If yes, KRA requires tax invoices to go
   through **eTIMS/TIMS** (electronic Tax Invoice Management System). A PDF the
   app generates is then a *proforma / commercial* invoice only; the official
   tax invoice still comes from their ETR/eTIMS. If they want the app to be the
   tax-invoice system of record, that means an eTIMS integration (a compliant
   third-party provider) — a much bigger piece of work. **The quotation spec
   assumes 16% VAT — confirm whether VAT applies at all.**
2. **Proforma vs invoice vs receipt** — which documents do they actually want?
   Recommend: quotation → proforma invoice (deposit) → payment receipts →
   final invoice. Confirm.
3. **Delivery channel** — email attachment (works today via Brevo, but 300
   emails/day cap and attachment size limits), and/or a download link, and/or a
   WhatsApp-shareable link. Recommend email + in-app download to start.
4. **Do they need past documents stored/re-viewable**, or is regenerate-on-
   demand (always current) acceptable? Recommend regenerate-on-demand + store
   only metadata; keep a copy of anything actually emailed.

**Technical approach (fits the constrained hosting).**
- **Renderer: `@react-pdf/renderer`** (React components → PDF, no headless
  browser). **Do NOT use Puppeteer/headless Chrome** — ~300 MB+ memory, slow
  cold start, fragile on a small Render instance. The quotation spec lists
  Puppeteer as an option; PDFKit or `@react-pdf/renderer` are the safe choices,
  and `@react-pdf/renderer` gives far cleaner layout for a branded document.
- **Storage:** do **not** put PDF bytes in Neon (tight storage). Regenerate on
  demand from order + line-item data; store only invoice metadata. Persist a
  copy to Cloudinary (`resource_type: raw`) only for documents that were emailed
  (an immutable record of what the customer received).
- **Invoice numbering must be gapless and sequential** for tax purposes — use a
  locked counter table (`SELECT … FOR UPDATE`, same pattern as the payment
  concurrency work), not a bare Postgres sequence (sequences gap on rollback).
- **Delivery:** existing `nodemailer`/Brevo with an attachment; reuse
  `notificationService` so the channel choice + email-rescue logic is shared.
- **Line items:** the quote calculator already has product, dimensions, finish,
  multipliers and subtotal — capture these onto the order at creation (some are
  in `product_summary` / `dimensions_notes` as free text today; a structured
  `order_line_items` table or JSON column would make a clean itemised table
  possible). Decide: parse the existing text, or add structure.

**New data model (draft).**
- `invoices`: `id`, `order_id`, `invoice_number` (unique, gapless),
  `type` (`quotation` | `proforma` | `invoice` | `receipt`), `issued_at`,
  `currency`, `subtotal_kes`, `vat_kes`, `total_kes`, `status`
  (`draft` | `sent` | `paid` | `void`), `notes`, `pdf_url` (nullable),
  `created_by`.
- `invoice_counters` (or reuse a `settings` row) — the locked sequential counter.
- Optionally `order_line_items` for a proper itemised table.
- Timeline entries via existing `order_events` ("Quotation QT-0007 issued",
  "Invoice sent to customer").

**API (mirrors the client spec).**
- `POST /api/v1/admin/orders/:orderId/documents` — generate (type in body)
- `GET  /api/v1/orders/:orderId/documents/:id` — download (owner or admin)
- `POST /api/v1/admin/documents/:id/send` — email/deliver
- `PATCH /api/v1/admin/documents/:id` — status (accepted/void)

**Acceptance criteria.**
- Admin can generate a branded quotation + invoice from a priced order.
- Customer sees a **Download** button on their order page and receives the
  document by email.
- Invoice numbers are sequential with no gaps under concurrent generation.
- VAT handling matches the client's registration status (confirmed in writing).
- Documents render correctly (logo, itemised table, totals, notes, disclaimer,
  payment details) — visual review, not just "200 OK".
- Generation does not block the event loop noticeably on the Render instance
  (measure; cap complexity).

**Effort:** L. Split into: (a) renderer + template + numbering + one document
type end-to-end; (b) remaining document types; (c) email delivery + storage of
sent copies; (d) admin UI button + customer download button.

---

### BL-28 — Admin downloadable reports (Excel / PDF / CSV)  ·  P1  ·  M–L  ·  TODO

**What the client wants.** A **Reports** section in the admin dashboard where an
admin picks a dataset (site-visit bookings, orders, payments, quotes, customers,
technician activity …), a date range and filters, and downloads it as **Excel or
PDF** (CSV as a lightweight extra). Also flagged in the Analytics Dashboard spec
("Export as CSV or PDF", "scheduled auto-report weekly/monthly email").

**Scope.**
- New route/page `frontend/src/pages/admin/ReportsPage.jsx` + sidebar entry
  (lazy-loaded like the other admin pages).
- Controls: dataset select, date-range picker, status/other filters per dataset,
  format (Excel / PDF / CSV).
- Backend: `GET /api/v1/admin/reports/:dataset?from=&to=&status=&format=` →
  streams the file with `Content-Disposition: attachment; filename=…`.
  Admin-only (`protect` + `authorize('admin')`).
- Datasets, each reusing existing model queries where possible:
  - **Bookings** — ref, customer, service type, location, scheduled_at,
    status, technician
  - **Orders** — ref, customer, product, total, paid, balance, payment status,
    order status, created, installed
  - **Payments** — order ref, customer, method, amount, status, paid_at,
    M-Pesa receipt / manual reference
  - **Quotes/estimates** — from `quote` submissions / `quoted` orders
  - **Customers** — name, phone, email, orders count, lifetime paid, joined
  - **Analytics summary** — the KPI set from the Analytics page as a one-page PDF
- Libraries: **`exceljs`** for real formatted Excel (headers, column widths,
  number formats, totals row, logo); a tiny CSV writer (zero deps) for CSV; the
  same `@react-pdf/renderer` foundation from BL-27 for PDF (tabular layout +
  branded header/footer + logo watermark per the spec).

**Constraints & decisions.**
- **Load / event-loop:** building a large `.xlsx` in memory on a small single
  instance can stall the event loop. For launch scale (tens–hundreds of rows)
  a synchronous streamed response is fine. **Cap the row count** (e.g. 10 000)
  and, past that, switch the design to "generate in the background → email a
  link". Note this ceiling in `HANDOVER_OPERATIONS.md`.
- **Scheduled auto-reports** (weekly/monthly email from the spec): **defer** —
  there is no cron (Render free tier sleeps). If wanted, drive it from an
  external scheduler (GitHub Actions / cron-job.org) hitting a protected
  endpoint, or bundle into the paid-hosting move. Track as a sub-item BL-28a.
- Date handling: reports filter on real timestamps (`created_at`, `paid_at`,
  `scheduled_at`) — mind the booking wall-clock vs instant distinction when
  showing `scheduled_at` (format UTC, per `CLAUDE.md` rule 3).
- Money columns: reconcile with the audit #68/#70 rule — "revenue" = successful
  payments, not order value. A report headed "Revenue" must not repeat that bug.

**Acceptance criteria.**
- Admin can download each dataset as Excel, PDF and CSV for a chosen date range.
- Files open cleanly in Excel / a PDF viewer; numbers match the dashboard and
  the database; `Content-Disposition` triggers a real download.
- Non-admins get 403; the endpoint is not reachable unauthenticated.
- A report with no rows produces a valid empty file with headers, not an error.

**Effort:** M for CSV + Excel across the core datasets; +M for the PDF variants
and the UI polish. Do CSV + Excel first (fastest value), PDF second.

---

## D. Bugs & UX issues to investigate/fix

### BL-35 — Products page: sticky filter bar covers a third of the phone screen  ·  P2  ·  S  ·  DONE

Client-reported from the live phone deployment: the three stacked dropdowns in
the sticky filter bar ate ~230px of a ~730px viewport — "not professional".
**Fixed** (audit #80): on mobile the sticky bar is now one compact row (a
"Filters" toggle with an active-count badge + the result count); the dropdowns
open in an absolutely-positioned panel that overlays the grid. Desktop unchanged.
Browser-verified at 375px.

### BL-36 — Same collapsible mobile filter bar on the Gallery page  ·  P2  ·  S  ·  DONE

Client asked for the BL-35 treatment on `GalleryPage.jsx` (it had 4 stacked
controls on mobile — category, finish, search, clear — so ~280px). **Fixed**
(audit #81): identical compact "Filters" toggle + count + overlay panel; desktop
inline row unchanged. Browser-verified at 375px.

### BL-37 — Gallery hero and "Featured Projects" had no visual separation  ·  P3  ·  S  ·  DONE

Client: the two blocks blended together, unlike the hero→section split on
About / Contact / Products. Cause: `FeaturedProjects` used a `charcoal-900→800`
gradient whose top matched the hero. **Fixed** (audit #82): solid
`bg-charcoal-800 border-y border-charcoal-600`, matching the site's hero→content
pattern. Browser-verified desktop + mobile.

### BL-13 — Link previews (WhatsApp/Facebook/LinkedIn) show a generic card for every page  ·  P2  ·  L  ·  TODO

Client-rendered SPA: social scrapers read only static `index.html`, so every
shared link shows the same preview regardless of page. Most Kenyan customers
share over WhatsApp, so this matters for marketing. Proper fix = prerendering
(e.g. `vite-plugin-prerender` / a prerender service) or SSR. **Product decision
needed** on whether to invest now.

### BL-14 — 48-hour booking cancellation window fires at ~45 hours  ·  P3  ·  M  ·  TODO

Known artefact of the two coexisting time models (audit #44). Small edge; the
fix touches the highest-regression area (booking time chain) and needs its own
test round. Defer until after launch.

### BL-15 — Finish or remove the PWA  ·  P3  ·  S  ·  TODO

`vite-plugin-pwa` is a dependency but disabled in `vite.config.js` ("MIME type
issues"). Either fix and ship offline support, or drop the dependency and the
commented block.

### BL-16 — Deposit percentage inconsistency in customer-facing copy  ·  P2  ·  S  ·  DONE

Deposit is **40%** (client-confirmed 9 Sep; `DEPOSIT_PERCENTAGE = 0.40`),
balance paid in stages, methods M-Pesa / bank transfer / cheque / paybill.

**Fixed** (audit #78): `ContactPage.jsx` FAQ (was "30% … begin fabrication …
balance due upon installation" — three errors) and `TermsOfServicePage.jsx` §3
(retitled "Deposits & Payment", expanded with the 40% / staged balance / methods
/ non-refundable clause). Swept the rest — `OrderDetailPage` / `AdminOrdersPage`
were already 40%; nothing else stale. Also fixed a pre-existing unescaped-`'`
lint error in `ContactPage.jsx:170` while there → the other 5 frontend lint
errors are **BL-34**.

### BL-29 — An `installed` order with an outstanding balance offers no way to pay  ·  P2  ·  S  ·  DONE

Found during BL-03. `canPay` excluded `order.status === "installed"`, so once an
order was marked installed the customer had no Pay button and no paybill panel
even if money was still owed. ORD003 is exactly this today: `installed`, KES
30,000 total, KES 0 paid.

**Fix applied** (`OrderDetailPage.jsx`, same commit as the BL-03 fix): dropped
the `status !== "installed"` exclusion from `canPay`. Payment now stays
available on an installed order while `remaining > 0`. Only a cancelled order,
or an unpriced quote, has nothing to pay. The Pay button label is now
`"Pay Deposit"` only while `status === "quoted"`, `"Pay Balance"` otherwise
(previously it keyed off `remaining === total`, which read "Deposit" on an
unpaid installed job). Build + lint clean.

**Still open for the client (not blocking):** should the status transition to
`installed` be *blocked* while `payment_status !== 'paid_in_full'`? That is a
separate policy decision — logged here, not actioned.

---

## E. Housekeeping & documentation

### BL-17 — Remove repo cruft  ·  P3  ·  S  ·  DONE

Deleted (all verified dead — audit #75): `diff_client.txt`, `diff_public.txt`,
`tmp/` (held a committed test credential), `backend/scripts/002_create_products_and_bookings_tables.js`
(third stale enum copy, never ran), `scripts/import-images.ps1` (broken),
plus local `admin-final.json` / `admin-upgrade.json` / `run-admin-setup.bat`.
`.gitignore` extended (`/tmp/`, `diff_*.txt`, `*_test.json`, `*_login.json`).
Left: `backend/BACKEND_STATUS.md` / `SETUP.md` / `QUICK_START.md` (Week-1 docs,
stale but harmless) — future BL-18 expansion.

### BL-18 — Retire stale analysis docs  ·  P3  ·  S  ·  DONE

`Docs/archive/superseded/FULL_SYSTEM_ANALYSIS_REPORT.md` and `Docs/archive/superseded/GO_NO_GO_CHECKLIST.md` now open
with a `⚠️ SUPERSEDED` block linking to `SYSTEM_ANALYSIS_2026-09.md`,
`IMPROVEMENTS_BACKLOG.md` and `AUDIT_LOG.md`. Kept as historical record rather
than deleted. Audit #75.

### BL-19 — `.env.backup` remains in git history  ·  P3  ·  S  ·  TODO

Credential was for the dead Render DB (audit #59), so low risk, but the rule is
rotate-not-delete. Decide whether a history rewrite (`git filter-repo` +
force-push) is worth it or whether to just document it as accepted.

### BL-20 — Verify production environment variables against dashboards  ·  P1  ·  S  ·  DONE (code side) + client checklist

**Done** (audit #85): read every `process.env.*` / `import.meta.env.*` and wrote
**`Docs/ENV_VARS.md`** — every var, required?, prod value/source, failure mode.
`DEPLOYMENT_GUIDE.md` marked partly-superseded.

**Verified live:** `/health` → `production` + DB healthy + `redis: disabled`;
CORS enforced (Vercel origin `200`, others `403`) — closes the audit #3
`CORS_ORIGIN` concern; `.env.production` carries the right `VITE_API_BASE_URL`.

**Fixed on the way:** `verify-cloudinary.js` checked the wrong var names (and
never `.config()`'d) → rewritten; removed dead vars from both `.env.example`
(`FRONTEND_URL_PROD`, `NGROK_AUTHTOKEN`, `SENDGRID_API_KEY`, `VITE_APP_NAME`);
added `DATABASE_URL` / `CORS_ORIGIN_PATTERNS`; fixed stale example URLs.

**Client cross-checked the dashboards (10 Sep):** all 6 spot-checked values
correct (`SMTP_PORT=2525`, sender ID blank, `SAFARICOM_ENV=sandbox`, `DB_HOST`
is the **`-pooler`** host, `FRONTEND_URL` right, `CORS_ORIGIN_PATTERNS` is a
project-scoped wildcard). Vercel has only `VITE_API_BASE_URL` (app works →
correct).

**Two dashboard actions remain:**
- delete `ADMIN_SEED_PASSWORD` + `ADMIN_SETUP_TOKEN` from Render (dead — the
  `/admin/setup` endpoint was removed in #31); check "Show more" for other dead
  vars.
- **`VITE_SENTRY_DSN` is not set on Vercel → no frontend error tracking.** Add
  it (folds into BL-09); first confirm the backend `SENTRY_DSN` isn't a
  placeholder.

### BL-31 — Set Render Build Filters so docs/frontend commits don't redeploy the backend  ·  P3  ·  S  ·  TODO

Every push to `main` triggers a full ~8-min Docker rebuild + deploy of the
backend, even for `Docs/**` or `frontend/**`-only commits (which can't affect
it). Render → the backend service → Settings → **Build Filters → Ignored Paths**:
add `Docs/**` and `frontend/**` (and `*.md` at root). Saves build minutes and
avoids needless cold-start churn. Double-check `backend/**` and `Dockerfile` /
`knexfile.js` / `package*.json` still trigger.

### BL-32 — Backend `npm run lint` fails on a pre-existing `eqeqeq` error  ·  P2  ·  S  ·  DONE

`orderService.js:434` used `deposit_amount_kes != null` vs
`eqeqeq: ["error", "always"]`, so `npm run lint` exited non-zero — **CI `lint`
red since commit `a3bc002`**.

**Fixed** (audit #74): `updatePricing` now uses
`typeof deposit_amount_kes === 'number' ? deposit_amount_kes : <40% default>`.
Behaviourally identical (Joi `convert: true` guarantees number | null | undefined
by the time the service sees it). `npm run lint` now **exits 0** (18 pre-existing
`no-unused-vars` warnings remain — cleanup, not blocking).

### BL-33 — `emailService.js` hard-codes the wrong domain  ·  P2  ·  S  ·  DONE

`theolan.co.ke` (not the business's domain) was hard-coded in the order-status
email (a **dead link**) and as the `FROM_EMAIL` / contact-notification default.

**Fixed** (audit #83): the order link now uses
`SITE_URL = process.env.FRONTEND_URL || 'https://theolanalumint.co.ke'` (matches
`adminController`'s invite links; `FRONTEND_URL` is set on Render so it resolves
now). `FROM_EMAIL` default → `theolanalumint25@gmail.com` (the verified Brevo
sender); contact-notification recipient →
`CONTACT_NOTIFY_EMAIL || FROM_EMAIL || theolanalumint25@gmail.com`.

**Left for a cleanup pass:** `emailService.js` still has SendGrid-era fallbacks
(`smtp.sendgrid.net`, `SMTP_PORT || 587` — contradicts hard rule #1, `apikey`,
`SENDGRID_API_KEY`). Inert (Render env overrides all), but wrong — update to the
Brevo values. → **BL-38**.

### BL-34 — Frontend `npm run lint` fails on pre-existing errors  ·  P2  ·  S  ·  DONE

Frontend twin of BL-32. 6 trivial pre-existing errors
(`useDocumentTitle.js` eqeqeq; unescaped `'` in ContactPage/PrivacyPolicy/
ProfilePage) → fixed with `&apos;` / `!== null && !== undefined` (audit #79).
`npm run lint` (frontend) now exits 0. Both CI lint jobs green. 3
`no-unused-vars` warnings remain, non-blocking.

### BL-38 — `emailService.js` SendGrid-era config fallbacks  ·  P3  ·  S  ·  DONE

**Fixed** (audit #84): `emailService.js` defaults → Brevo
(`smtp-relay.brevo.com`, **port 2525** not 587, dropped `apikey` /
`SENDGRID_API_KEY`). `backend/.env.example` email block rewritten from SendGrid
to Brevo with the port-2525 warning and `CONTACT_NOTIFY_EMAIL` documented.
Inert in production (Render env overrides), so no behaviour change — removes a
silent-failure trap for the next fresh environment. `node --check` + lint clean.

---

### BL-39 — Products page hero taller than every other page  ·  P3  ·  S  ·  DONE

**Fixed** (audit #87): client-reported — the Products hero banner sat visibly
taller than Gallery/About/Contact/Quote/Booking. The inner `<div>` had an extra
`py-20 w-full` on top of the `bg-charcoal-900 py-16` section (5rem of padding no
other page's hero carries). Removed it from all three hero copies in
`ProductsPage.jsx` (main / loading / error). Now byte-identical to the Gallery
hero. Browser-verified; `npm run build` passes.

---

### BL-40 — About page stats should count up on load / revisit  ·  P3  ·  S  ·  DONE

**Fixed** (audit #88): client asked the four About stats (`8+`, `500+`, `98%`,
`24/7`) to animate from zero on every page visit and refresh. New
`components/CountUpStat.jsx` splits a stat into prefix/number/suffix and tweens
the number with `requestAnimationFrame` + ease-out over 1.4s; respects
`prefers-reduced-motion`; `tabular-nums` prevents width jitter. `AboutPage.jsx`
uses it in place of the static value. Browser-verified; lint + build clean.

---

### BL-41 — Codebase used the wrong brand domain (`olanallumint.co.ke`)  ·  P1  ·  S  ·  DONE

The domain the client actually registered is **`theolanalumint.co.ke`**
(HostAfrica, 10 Sep 2026) — matching the existing `theolanalumint25@gmail.com`.
Every domain reference in the code was a pre-registration guess,
`olanallumint.co.ke` (double-L, no "the").

**Fixed** (audit #89): swept `olanallumint.co.ke` / `olanalumint.co.ke` →
`theolanalumint.co.ke` across:
- **Functional:** `smsService.js` (the booking-cancellation SMS text — was
  live-wrong), `emailService.js` `SITE_URL` fallback, `adminController.js` invite
  link fallback, `frontend/index.html` (canonical / OG / Twitter / JSON-LD
  `url`+`logo`+`image`), `backend/.env.example` `CORS_ORIGIN`,
  `setup-production-db.js` seed admin email, `routes/admin.js` doc comment.
- **Docs:** all live + historical `.md` except `AUDIT_LOG.md` (history is
  preserved; a new entry #89 records the change).
- **Deleted `railway.json`** — dead config for a platform we don't deploy to
  (backend is on Render); it carried a stale `api.olanalumint.co.ke`.

Left as-is: npm package names (`olanallumint-backend/-frontend` — internal ids,
not URLs); `backend/coverage/` (regenerated). Prod env vars still point at the
Vercel URL — the fallbacks only bite if those are unset. `npm run build` +
lint clean; browser-checked the built `index.html` (8 correct refs, 0 old).

---

### BL-42 — Branded email sender (own domain, display name, Reply-To)  ·  P2  ·  S  ·  DONE + LIVE

`theolanalumint.co.ke` authenticated in Brevo 11 Sep 2026 (DKIM + DMARC +
branded `send.` subdomain). Live and verified same day.

**Code** (audit #90): `emailService.js` — `from` is now
`"The Olan Alum-int Ltd" <address>` (`FROM_NAME`), every send carries a `replyTo`
(`REPLY_TO_EMAIL` → `CONTACT_NOTIFY_EMAIL` → Gmail). `contactService.js` — enquiry
notifications no longer fall back to `FROM_EMAIL`. `.env.example` + `ENV_VARS.md`
updated. Gmail fallback retained for fresh environments.

**Deployed:** Brevo sender `noreply@theolanalumint.co.ke` added; Render env set
(`FROM_EMAIL` / `REPLY_TO_EMAIL` / `CONTACT_NOTIFY_EMAIL` = `info@…`). Receiving:
`info@theolanalumint.co.ke` → business Gmail via **ImprovMX** (free) — MX
`mx1`/`mx2.improvmx.com` + merged SPF
`v=spf1 include:spf.brevo.com include:spf.improvmx.com ~all`.

**Verified:** real Contact-form submission → Gmail **inbox** (not spam),
`From: "The Olan Alum-int Ltd" <noreply@theolanalumint.co.ke>`,
`Reply-To: info@…`, DKIM `signed-by: theolanalumint.co.ke`. Same send path for
all transactional email (OTP / order / quote / booking).

**Handover:** ImprovMX account is under a personal Gmail — transfer or recreate
under a business account before handover (see `HANDOVER_OPERATIONS.md` §7).

---

### BL-43 — Transfer service accounts from developer's personal logins to the business  ·  P1  ·  M  ·  TODO (pre-handover)

Every third-party account (GitHub, Vercel, Render, Neon, Cloudinary, Brevo,
ImprovMX, Africa's Talking, HostAfrica, Sentry) is under Derrick's personal
email. A non-technical client won't operate these, but they must **own** them —
for billing continuity, recovery if the developer is unreachable, and to hand
future work to any developer.

Full inventory + per-service transfer method + checklist + cost summary:
**`Docs/SERVICE_ACCOUNTS.md`**.

Key points: consolidate every account under `theolanalumint25@gmail.com`; billing
on the client's card; developer re-added as team member to keep working; 2FA
recovery codes + all logins into a client-owned password vault. Do the ImprovMX
move first (it's on a *separate* personal Gmail). Create the future VPS account
under the business email from the start so Render's transfer isn't done twice.
M-Pesa production is a separate track (`MPESA_GO_LIVE_CHECKLIST.md`).

---

## F. Client-blocked items (tracking only — no code work)

| ID | Item | Needed from client | Our switch-over |
|---|---|---|---|
| BL-21 | M-Pesa Paybill + Daraja go-live | Company docs, Paybill application, Daraja app live & linked | Swap sandbox creds for production (see `Docs/MPESA_GO_LIVE_CHECKLIST.md`), **then set `VITE_MPESA_PAYMENTS_ENABLED=true` in Vercel** (audit #98 — the in-app Pay button is dormant until then, so launch doesn't offer a payment flow that can't actually succeed) |
| BL-22 | Branded SMS sender ID | KES 8,700, signed letter to Africa's Talking | Set `AFRICASTALKING_SENDER_ID` on Render |
| BL-23 | Domain `theolanalumint.co.ke` — DNS cutover | ✅ **Registered** (HostAfrica, 10 Sep 2026). Remaining: (1) add Brevo SPF/DKIM/DMARC records in HostAfrica DNS **now**; (2) after hosting is chosen, point apex + `api.` and update `VITE_API_BASE_URL` / `CORS_ORIGIN` / `FRONTEND_URL` / M-Pesa callback URL, re-test payments | Code fallbacks already say `theolanalumint.co.ke` (BL-41) — cutover is env + DNS only |
| BL-24 | Real technician names + phone numbers | The three technicians' details + consent to share | Update `technicians` rows via admin UI |
| BL-25 | Social profile URLs | Links/handles for X, Facebook, Instagram, etc. | Feeds BL-02 |
| BL-26 | Product decisions | (a) online orders vs quote-only; (b) collect visitor analytics? (needs cookie banner); (c) invest in SSR/prerender for link previews (BL-13) | Depends on answer |
| BL-26a | Invoice / tax questions (feeds BL-27) | **Mostly answered by the client's real samples (11 Sep) — see `DOCUMENTS_AND_REPORTS_SPEC.md`:** no VAT line → no eTIMS, plain commercial doc. Still need written confirmation + the 8 items in that doc's Part C (signature image, payment-block currency, doc types, numbering, footer). | Design is now in `DOCUMENTS_AND_REPORTS_SPEC.md` |
| BL-26b | Report priorities (feeds BL-28) | Which datasets matter most (bookings / orders / payments / customers …), Excel vs PDF priority. Scheduled email reports deferred → BL-28a. | Part B of `DOCUMENTS_AND_REPORTS_SPEC.md` |

---

## Suggested working order

1. ~~**BL-03** — investigate the missing pay button.~~ ✅ **DONE** — not a bug
   (all orders cancelled/installed); consistency fix applied.
   ~~**BL-29** — pay on installed-but-unpaid orders.~~ ✅ **DONE** — same commit.
2. ~~**BL-01** — "aluminium only" wording.~~ ✅ **DONE** (audit #76).
   ~~**BL-02** — social links.~~ ✅ **DONE** (audit #77) — infra + Facebook live;
   add remaining platform URLs to `config/social.js` + `sameAs` as the client
   provides them. **BL-16** (deposit %) still needs the client to confirm 40%.
3. ~~**BL-05** — migrations as a release step.~~ 🟡 **PARTIAL** — code done; a
   clean separate phase is paid-only on Render Docker (Pre-Deploy Command) — real
   fix is BL-04 or BL-30. Interim: warm `/health` + watch the log when deploying
   a migration.
4. ~~**BL-11** — booking unique-index migration.~~ ✅ **DONE** — deployed
   (`ee87226`) + verified on the live DB. Also proved the BL-05 migration path
   works.
5. **BL-20** — env-var audit.
6. ~~**BL-08** — cache-header scoping.~~ ✅ **DONE** (audit #73) — public
   catalogue/gallery GETs now `public, max-age=60`; everything else `no-store`;
   5 unit tests. Surfaced BL-31 (Render build filters) and BL-32 (red CI lint).
7. **BL-27 / BL-28** — documents & reporting epic. Start once BL-26a/BL-26b are
   answered. Build the shared PDF/Excel foundation once: do **BL-28** CSV+Excel
   first (fastest value, low risk), then **BL-27** one document type end-to-end,
   then fill out both. These are P1 features but large — schedule alongside the
   hosting chain, not before the P0 items.
8. On client cost approval: **BL-04 → BL-06 → BL-07 → BL-09 → BL-12** (the
   hosting/scaling chain, roughly in that order).
9. Post-launch: **BL-10, BL-13, BL-14, BL-15, BL-19**, and **BL-28a**
   (scheduled auto-reports). ~~BL-17, BL-18~~ ✅ done.
