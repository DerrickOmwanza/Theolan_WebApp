# OlanAlumint.web — Audit Log: Deferred Items & Decisions

---

## 🚀 HANDOFF SUMMARY — READ THIS FIRST IN A NEW CHAT

**Paste this whole file into a new chat, along with this instruction: "This is the full history/log of work done on my project so far — read it, understand the context, methodology, and current state, then continue from where we left off."**

### Project

The Olan Alum-int Ltd — a Kenya-based aluminium fabrication company's booking/quoting/e-commerce web app. Node/Express backend, React/Vite frontend, PostgreSQL database, deployed on Render (backend) + Vercel (frontend). Historically worked with a Zed coding agent that had NO network/database access — all live testing and DB queries are done manually by the user via TablePlus and PowerShell curl commands, then reported back into chat. As of the current session the assistant has direct repo file access (read/write) plus a Linux sandbox, but **still no database or live-deploy access** — that part of the methodology is unchanged.

### Current infrastructure

- **Database: Neon** (migrated from Render's free Postgres, which expired and was suspended). Render backend env vars (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DATABASE_URL) all point to Neon.
- **Backend:** `https://olan-backend-alsj.onrender.com` (Render, on Neon DB)
- **Frontend:** `https://theolan-web-app-qour.vercel.app` — confirmed live and serving the app.
- **`FRONTEND_URL` on Render: FIXED** — now set to the Vercel URL. Previously pointed at a domain that does not resolve. Invite links are generated from this variable, so it must stay correct.
- **Brand domain: `theolanalumint.co.ke`** — registered at HostAfrica 10 Sep 2026 (renews 10 Sep 2027). DNS not yet pointed at the site; the code fallbacks all use it (BL-41 / audit #89). Earlier docs/code guessed `olanallumint.co.ke` (double-L) — that name is wrong and now swept out.

### Working methodology — CONTINUE USING THIS

1. **Investigate before building.** For anything non-trivial, investigate and report findings, review with the user, THEN build. Never jump straight to "fixed."
2. **Never trust "done" claims — demand real verification.** Real `node --check` / lint / build output pasted literally, not summarized. Real file contents when there's any doubt, not just diffs.
3. **No database or network access from the assistant's sandbox.** All SQL runs in TablePlus, all HTTP checks in PowerShell, done by the user and reported back.
4. **User's PowerShell needs special syntax** — `curl` is aliased to `Invoke-WebRequest` and needs `-UseBasicParsing`; env vars set via `$env:VARNAME="value"` on their own line, not inline `VAR=value command` (bash syntax, doesn't work).
5. **Multi-statement SQL blocks in TablePlus have been unreliable** — DROP+ADD CONSTRAINT combos and multi-line INSERTs have silently partially executed. For structural changes, run statements ONE AT A TIME and confirm each.
6. **Product/category names use an em-dash (—), not a hyphen (-).** `WHERE name = '...'` with a plain hyphen silently matches zero rows. Use `LIKE 'Name%Rest'`.
7. **Large in-place file edits on big files have repeatedly failed** (AdminGalleryPage.jsx, admin invite files) — symptoms: "corrupted/truncated" claims, inconsistent line counts, 0-byte writes, phantom commit hashes. When this happens: stop, demand raw `git status`/`git diff --stat`/`git log`, and use smaller increments.
8. **product_rates gotcha:** `products` has `base_price_per_sqm_kes`, but the Quote calculator reads pricing from the SEPARATE `product_rates` table. Any new product needs BOTH rows or it shows "pricing not yet available."
9. **Validation exists at TWO OR THREE levels.** A zod schema on the frontend, a Joi schema in the backend, AND a Postgres CHECK constraint. Fixing one without the others has caused repeated "fixed the validation but the DB still rejects it" surprises — categories, finishes, service_types, and phone format have all hit this.
10. **Always use a migration for schema changes — never leave a manual TablePlus change as the only record.** `start.sh` runs `migrate:latest` on deploy, so a migration applies itself and keeps code and DB in sync. **This is not theoretical: it has already cost this project once.** Fix #18 (12 booking service types) was applied by hand, was never written to a migration, and was silently lost in the Neon move — leaving six advertised services unbookable in production for over a month, undetected, because the Joi layer still accepted them. See #36. A hand-applied schema change survives only until the next database move.
11. **Before any `ADD CONSTRAINT` migration, pre-flight it in TablePlus.** `ADD CONSTRAINT` validates existing rows and a failure crash-loops Render (see #15). Run `SELECT ... WHERE col !~ 'pattern'` and confirm zero rows first.
12. **Never leave placeholders in SQL handed to the user.** A sanity-check query containing `'<same regex>'` was pasted literally and silently tested nothing, returning "Query 1 OK" with no result grid. Write queries out in full, or use a CTE so a value appears only once.
13. **Beware silent type coercion between layers — especially `Joi.date()`.** Joi coerces query params into **Date objects**, while internal defaults are strings. Comparing a Date against a date string in JavaScript converts the string to `NaN`, so the comparison is *always false* — no error, no log, the guard just never fires. This shipped once in the slot-horizon check (#37) and made a correct feature do nothing. Normalise types before comparing, and be suspicious of any comparison where the two sides come from different layers.
14. **A hosting platform can silently block what your code is trying to do.** Render blocks outbound SMTP on ports 25/465/587 for free web services, producing a bare `Connection timeout` with no mention of ports or policy (#41). Before debugging credentials or code, check whether the platform permits the traffic at all — the *timing* of a failure is diagnostic: a clean 120-second timeout is a network block, while an instant error is usually authentication.
15. **Predict the expected numbers BEFORE running a verification, then check them.** "It returned 200" and "the page loaded" prove almost nothing in this codebase — several bugs here returned perfectly valid empty results. Saying "expect 1040 rows and 2026-10-23" in advance is what turned a passing-looking test into a caught bug (#37). If the prediction can't be stated up front, the test isn't verifying anything.
16. **The working tree has CRLF line endings against an LF index.** `git status` shows ~147 files modified with ~20k churned lines that nobody edited. Use `git diff --ignore-cr-at-eol` to see reality. Before staging a CRLF file, strip its carriage returns (`sed -i 's/\r$//'` or the PowerShell equivalent), otherwise the commit carries hundreds of junk lines. Stage by explicit path — never `git add .`.

### What's fully done and verified

- Full 8-phase functional audit of the entire app (auth, bookings, orders, payments, admin, etc.).
- ~30 real bugs found and fixed, each independently verified in the live browser/DB.
- Full admin Product CRUD (create/edit/delete with image upload).
- Products page, Gallery page, Home page hero/carousel, About page content — fixed/verified against real client-provided source material.
- Custom dropdown component (mobile-friendly) built and reused.
- Admin dashboard layout (sticky sidebar/header) fixed.
- Admin Products pagination working.
- Full database migration from Render to Neon, including reconstructing 24 products, rates, and settings.
- **Admin invite system — backend AND frontend, fully built and verified end to end.**
- **Admin management UI — list, deactivate/reactivate, revoke invites — fully built and verified.**
- **Phone format constraint relaxed to all East African codes via migration 13.**

### NEXT UP

*Last refreshed at #61. This section had gone stale — it still listed technician
assignment as unbuilt after #50 closed it. If you close an item, edit here too.*

**Nothing is awaiting verification — everything built has been tested live.**

**Nothing in the codebase now blocks launch.** Every remaining item is either
waiting on the client, or optional polish.

**Waiting on the client — no code involved:**

1. **M-Pesa production credentials** — Paybill/Till, and the Daraja "Go Live"
   submission. Until then payments run against the sandbox, which debits real
   money and auto-reverses it (#57).
2. **Branded Africa's Talking sender ID** (#34) — KES 8,700 one-off. Email now
   rescues signup, password reset, bookings and payment notices, so nothing is
   silently lost; but Safaricom customers still get no SMS, and **phone-number
   changes remain impossible for them**, since that flow must text the new
   number by design. The code switch is already in place: set
   `AFRICASTALKING_SENDER_ID` on Render the day approval lands (#60).
3. **DNS access for `olanallumint.co.ke`** — blocks the custom domain and Brevo
   domain authentication (#41), which would stop OTP emails showing a
   `brevosend.com` sender.
4. **Real technician names and phone numbers** — the seeded ones are
   placeholders, and they now appear in customer-facing SMS and email (#50).

**Optional, not defects:**

- ~~Frontend ships as a single 610 kB bundle.~~ ✅ **Closed by #52** — admin
  routes lazy-loaded and vendor chunked. Real saving was 7.7% on first load (my
  15–25% estimate was wrong), plus ~73% less on repeat visits.
- **The 48-hour cancellation window fires at 45 hours** (#44). A real but small
  edge, caused by the two coexisting time models. Fixing it means touching the
  booking time chain, which is the highest-regression area in the app — not
  worth doing the week of launch.
- **Calendar defaults to an empty day** when the current date has no bookings;
  cosmetic.
- **A full end-to-end run as a fresh customer** — signup → quote → booking →
  order → deposit → installation. Each leg has been tested; the whole chain in
  one sitting has not.

**Closed since this list was last accurate:**

- ~~Order creation has no UI~~ — ✅ #47.
- ~~WhatsApp offered but not integrated~~ — ✅ #51, removed rather than faked.
- ~~Email optional at signup~~ — ✅ #47, now required at both layers.
- ~~`scheduled_installation_at` / `assigned_technician_id` never set~~ — ✅ #50.
- ~~`smsService` reports `sent: true` for messages it never sent~~ — ✅ #46.
- ~~No security headers on the frontend~~ — ✅ #61.
- ~~OTP codes and personal data written to logs~~ — ✅ #61.

---

## 🔴 Open — needs action

### 1. Email as a user-selectable OTP channel ✅ CLOSED — see #41 for the delivered implementation

- **Flagged:** Phase 1.4 (Forgot/Reset Password). **Escalated** after #34.
- **Original scope:** an email fallback for password reset only.
- **Revised scope (user decision):** users choose their own channel — **email OR SMS** — across every OTP flow, so Safaricom users can register, log in, and reach their dashboards while SMS delivery to Safaricom remains broken (#34). Branded sender ID registration is deferred to a later date; this is the interim path to a usable app.
- **Why this is now urgent, not nice-to-have:** per #34, Safaricom users currently cannot complete signup at all. Email is the only OTP channel not blocked by the sender ID problem.
- **Hard dependency, unverified:** `emailService.js` uses nodemailer over `smtp.sendgrid.net:587` with `SMTP_PASS || SENDGRID_API_KEY`. If that variable is unset, `createTransporter()` returns null and **every send silently no-ops** — the contact form's notification email (#5) never arrived, which suggests exactly this. Building email OTP before confirming SendGrid actually delivers would swap one dead channel for another.
- **Second gating factor:** `FROM_EMAIL` defaults to `noreply@theolan.co.ke`. SendGrid rejects mail from unverified sender identities, so the domain or single sender must be verified in SendGrid regardless of the API key. Note the domain here (`theolan.co.ke`) differs from the site domain (`olanallumint.co.ke`), which itself doesn't resolve — worth resolving which domain the business actually controls.
- **Also needs deciding:** email is currently OPTIONAL at signup. A Safaricom user with no email on file has no working channel at all. Making email required — or required when the user picks the email channel — is part of this work, not separate from it.
- **Status:** 🔴 Next up, pending SendGrid verification.

### 2. Refresh tokens table has no cleanup mechanism

- **Flagged:** Phase 1.3 (Login) — confirmed manually, count went 56→57 on a single login
- **Issue:** Every login inserts a row into `refresh_tokens`. No expired-token cleanup or pruning job.
- **Impact:** Unbounded growth. Not a correctness bug today.
- **Note:** Admin deactivation now calls `revokeAllUserTokens` (see #31), which marks tokens revoked but does not delete rows — so this is unchanged.
- **Decision needed:** (a) revoke old tokens on new login, (b) scheduled cleanup job, or (c) leave for now.
- **Status:** Revisit before production.

### 3. Env var verification (Vercel `VITE_API_BASE_URL`, Render `CORS_ORIGIN`)

- **Flagged:** Phase 0
- **Status:** Still not manually confirmed against dashboard values. `FRONTEND_URL` has since been confirmed and fixed (see #32), but these two haven't been checked.

### 4. Home page and Products page were fully hardcoded, not pulled from the API ✅ FIXED

- **Flagged:** Phase 2 (Public pages)
- **Investigation:** Home page was static marketing content (left as-is by decision). Products page used a stale hardcoded array — real bug, fixed.
- **Fix scope, in order:**
  1. Wired ProductsPage.jsx to real `GET /api/v1/products` with server-side filtering/sorting.
  2. **Pagination regression:** frontend read `data?.data?.total` but backend nests under `data?.data?.pagination?.total` — caused "Page 1 of 1" / "No products". Fixed.
  3. **Missing placeholder file:** `/placeholder.webp` referenced but didn't exist — created `/placeholder.svg` and updated the fallback.
  4. **Data gap:** all 18 products had `image_url = NULL` — real photos existed but were never linked. Mapped 11 confirmed matches; 4 Window products left NULL, correctly falling back to the placeholder.
  5. **New products added:** 6 real services added as `published = false` with price 0.01 (DB requires > 0) pending real pricing.
  6. **Schema blocker:** the 6 new products needed 5 category values not allowed by `products_category_check` and `gallery_photos_category_check`. Both constraints extended manually in TablePlus, statement by statement, after a combined attempt silently no-op'd the DROP. **These changes are NOT in a migration — see methodology note 10.**
  7. **Duplicate-insert incident:** the INSERT executed 7 times (60 rows instead of 24). Cleaned via a scoped DELETE keeping the earliest row per name.
- **Image mapping bug found post-deploy:** UPDATEs used plain hyphens in `WHERE name = '...'` but names use an em-dash — 8 of 13 silently matched zero rows. Fixed with `LIKE` wildcards, one statement at a time.
- **Verified:** 24 products, 18 published, 14 non-window published with correct images, 4 windows on placeholder.
- **Status:** ✅ Fully closed.

### 5. Contact form doesn't actually submit anywhere ✅ FIXED

- **Fix:** Built `contact_messages` table (new migration), model/service/controller/route for `POST /api/v1/contact` (public), non-blocking email notification, and wired `ContactPage.jsx` with proper loading/error states.
- **Incident:** the new migration had a `table.raw()` vs `knex.raw()` bug that broke production deploys (see #15).
- **Verified:** Real submission stores correctly; invalid email and short message rejected client-side. Email notification didn't arrive (SendGrid still placeholder) but the message is stored regardless — silent data loss is solved.
- **Status:** ✅ Closed. Optional follow-up: real SendGrid credentials.

### 6. Quote "Estimated" middle value showed KES 0 ✅ FIXED

- **Fix:** Added `estimate_kes: subtotal_kes` to the backend response in `productService.js` — the value was calculated but never returned.
- **Verified:** Estimated now sits correctly between Min and Max, matching the live-preview Total.
- **Status:** ✅ Closed.

### 7. 5 finish options rejected by backend ✅ FIXED

- **Correction from original diagnosis:** the backend does NOT silently fall back to a 1.0 multiplier — it correctly rejects with a validation error. So never a mispricing risk, but 5 of 10 finishes were unusable.
- **Fix:** Added white 1.02, brushed 1.05, clear 1.00, wood_effect 1.10, natural 1.00 to both `FINISH_MULTIPLIERS` and the Joi enum.
- **Verified:** White finish quote succeeded, priced 2% above Mill (46,267 vs 45,360).
- **Status:** ✅ Closed.

### 8. Live preview used hardcoded multipliers instead of DB values ✅ FIXED

- **Root cause:** `productApi.list()` never returned `double_glazing_multiplier` — it lived only in `product_rates`.
- **Fix:** `getProducts()` now includes it; frontend live preview uses the real value, with `LOCAL_PRODUCTS` fallback only for products not in the DB.
- **Verified:** Direct API check confirmed the real value present; live preview total matches submitted quote with glazing on and off; Products page unaffected.
- **Status:** ✅ Closed.

### 9. Race condition (TOCTOU) in booking conflict check ✅ FIXED

- **Fix:** Partial unique index on the live DB: `CREATE UNIQUE INDEX idx_bookings_unique_scheduled_active ON bookings(scheduled_at) WHERE status != 'cancelled'`.
- **Verified with a real conflict test:** inserting a duplicate `scheduled_at` directly via SQL was rejected: `duplicate key value violates unique constraint`. Proves the fix at the DB level, independent of app code.
- **Note:** the app-level `findConflict()` still runs first for friendly errors. In the rare race, the user would see a raw DB error. Not fixed — acceptable, but worth wrapping in try/catch eventually.
- **Status:** ✅ Core fix closed.

### 10. Profile update form had no real API call — fake success toast ✅ FIXED

- **Fix:** Wired `ProfilePage.jsx` to a new `updateProfile()` in `AuthContext`, updating both localStorage and React state.
- **Bug found during verification:** backend `updateProfileSchema` marked `email` and `notification_preference` as `.required()`, breaking real submissions. Relaxed to `.optional()` / `.allow(null, '')`.
- **Verified:** name change persisted across refresh, app-wide, no re-login needed.
- **Status:** ✅ Closed.

### 11. Password change form had no real API call — fake success toast ✅ FIXED

- **Fix:** Wired `SecurityPage.jsx` to `POST /profile/change-password`. Success toast only fires on real API success.
- **Verified:** works end to end; session force-logged-out after; new password works, old rejected.
- **Status:** ✅ Closed.

### Pattern identified: "fake success, no real API call"

Three confirmed instances: Contact form (#5), Profile update (#10), Password change (#11). Items #10 and #11 carried `// TODO: ... (Week 5+)` comments — deliberate placeholders never revisited. Phase 8 found no further instances, so the pattern appears contained.

### 12. Gallery photo delete didn't delete the Cloudinary file ✅ FIXED

- **Fix:** `deleteImage()` (already existed, never called) now runs from `deleteGalleryPhoto()`. Record fetched before DB deletion to extract public_id; Cloudinary deletion is non-blocking. Correctly distinguishes Cloudinary URLs from local paths.
- **Verified:** uploaded, deleted, confirmed gone from admin, public gallery, AND the Cloudinary account itself.
- **Status:** ✅ Closed.

### 13. Settings table was write-only ✅ FIXED

- **Investigation:** `mpesa_shortcode` and `mpesa_callback_url` were cheap wins; the 3 email template settings were unwired, and one corresponded to a feature that doesn't exist at all.
- **Decision:** wire the 2 M-Pesa settings, remove the 3 email template fields entirely rather than leave them silently doing nothing.
- **Fix part 1:** `mpesaService.js` reads both settings from the DB first, falling back to env vars. An initial implementation cached them permanently — caught in review as a real design flaw (admin changes wouldn't take effect until a restart) and corrected to read fresh each call. OAuth token caching left untouched.
- **Fix part 2:** removed the 3 template keys from `SETTABLE_KEYS` and the UI. Existing rows left in place, harmless.
- **Verified:** changed the shortcode via the UI, confirmed it persisted immediately with no restart, then reverted.
- **Status:** ✅ Closed.

### 14. Password change didn't invalidate the active session ✅ FIXED

- **Fix:** `SecurityPage.jsx` calls `logout()` from `AuthContext` before redirecting.
- **Verified:** localStorage fully cleared; a new tab hitting `/orders` bounces to login.
- **Status:** ✅ Closed.

### 15. Contact form migration caused a production deploy failure ✅ RESOLVED

- **Issue:** migration used `table.raw('gen_random_uuid()')` — `.raw()` exists on the `knex` object, not the `table` builder. Every Render deploy failed and crash-looped, since `start.sh` runs `migrate:latest` before starting the server.
- **Impact:** backend down until fixed — blocked the whole app.
- **Fix:** use `knex.raw()` throughout; index creation moved outside the table builder callback.
- **Lesson:** always cross-check new migration syntax against an existing, already-successfully-run migration. This class of error crash-loops production.
- **Status:** ✅ Resolved — 11/11 migrations, `/health` database healthy.

### 16. No admin interface to create or edit products ✅ BUILT & VERIFIED

- **Scope:** full CRUD at `/admin/products`, image upload via local file or Cloudinary URL paste.
- **3 real bugs caught before shipping:**
  1. **Wrong category/finish lists** — stale lists (5 categories instead of 10, plus `aluminium_fabrications` wrongly pulled from the booking service_type list). Caught by cross-checking against verified live constraint values.
  2. **Missing product_rates row on create** — without it, any product created via the admin panel would have been unquotable. Now auto-creates and keeps in sync on price edit.
  3. **Old Cloudinary image not cleaned up on edit** — same bug class as #12, fixed with the same non-blocking pattern.
- **Survived a mid-build tool glitch** (0-byte writes) — recovered via placeholder + incremental str_replace with explicit size verification.
- **Verified end to end:** create → rates row auto-created → appears publicly → quotable → price edit reflected in calculator → delete removes both DB row and Cloudinary file.
- **Status:** ✅ Closed.

### 17. Gallery upload via local file failed, only URL paste worked ✅ FIXED

- **Root cause:** the shared axios instance hardcodes `Content-Type: application/json`, preventing axios from setting the multipart boundary for FormData, so multer never parsed the file.
- **Fix:** scoped to `uploadGallery()` only — `Content-Type: undefined` for FormData payloads. Shared instance defaults deliberately untouched.
- **Verified:** local upload works, appears in admin/public/Cloudinary; delete works for both upload methods; login (JSON) still fine.
- **Status:** ✅ Closed.

### 18. Booking form offered a service type the backend rejects ✅ FIXED — then ⚠️ REGRESSED — now fixed properly in #36

- **Root cause:** frontend offered 12 service types, backend accepted 6 — in both the Joi enum AND a `bookings_service_type_check` DB constraint.
- **Bonus finding:** a stale unused schema file (`scripts/002_create_products_and_bookings_tables.js`) contains a third, different version of the same enum.
- **Fix:** updated the Joi enum and the DB constraint (drop + recreate, one statement at a time) to allow all 12. **Manual, not in a migration — drift.**
- **Verified at the time:** all 12 service types worked end to end.
- **⚠️ THIS FIX SILENTLY REGRESSED — the single most instructive failure in this project.** The constraint was changed by hand on the **Render** database and never written into a migration. When the database moved to Neon (#28), only the two product constraints were re-applied; `bookings_service_type_check` was not, and reverted to the original 6. Nobody noticed for over a month, because the Joi layer still accepted all 12 — requests passed validation and then died at the database. **Six of twelve advertised services were unbookable in production** from the Neon migration until #36. Discovered only because #36 audited every constraint against the code.
- **Status:** ✅ Closed properly as of #36, now enforced by a migration rather than by hand. See methodology note 10.

### 19. Hero image and logo were both 404 on the live site ✅ FIXED

- **Root cause:** files had been deleted in a past commit, and the root `.gitignore` pattern `images/` matched `frontend/public/images/` too, silently preventing them from ever being re-committed.
- **Fix:** moved the files into `frontend/public/images/`; corrected `.gitignore` to `/images/` so it only ignores the repo-root folder.
- **Status:** ✅ Closed, verified live.

### 19a. Home page "Our Products" carousel had 11 broken images ✅ FIXED

- Same class as #19 — all 11 cards referenced `/images/*.webp` files that never existed. 9 mapped to genuine photos; Windows and Aluminium Fabrications temporarily reuse a related image by user choice.
- **Status:** ✅ Closed.

### 20. Products page "Read More" detail feature ✅ FIXED

- **Two rounds of trial and error:** a character-length threshold (>120, then >90) proved unreliable because CSS line-wrapping doesn't correlate with character count. Removed the threshold entirely — "Read More" shows whenever a description exists. Also chased a red herring: the visible "..." is CSS `line-clamp-2`, not stored ellipses.
- **Modal built inline** (no reusable modal existed): image, name, badges, full description, price, working "Get Quote".
- **Content:** all 24 descriptions updated — 18 from the user's prepared text, 6 drafted to match. Apostrophes verified escaped correctly.
- **Status:** ✅ Closed.

### 21. Product photos didn't match their assigned finish ✅ FIXED

- 18 new finish-specific images generated across two batches, matched to each product's actual `finish` value.
- **Bonus catch:** Aluminium Railing — Horizontal Bars described "matte black finish" while its `finish` field was `champagne`. Description corrected.
- **Verified:** all 16 updated products confirmed image/finish consistent.
- **Status:** ✅ Closed.

### 22. Products page filter bar broken on mobile ✅ FIXED

- **Fix 1 — layout:** `flex-col` on mobile / `flex-row` on desktop, full-width dropdowns.
- **Fix 2 — dropdown styling:** native `<select>` renders as the phone OS picker, breaking the dark theme. Built `CustomSelect.jsx` to replace native selects everywhere. Diagnosed only after requesting screenshots of the dropdown actually *open*.
- **Two rounds of real issues:** (1) a "file corrupted" scare that turned out to be a flaky read-tool glitch, resolved by demanding real line counts and lint/build output; (2) post-deploy regressions — old native selects flashing on load from leftover duplicate filter bars in the loading/error states, and redundant labels undoing the compactness fix. Both removed rather than patched around.
- **Verified:** fresh load, no flash; compact on mobile; filtering works; desktop unaffected.
- **Status:** ✅ Closed.

### 23. About page content drifted from what the client submitted ✅ FIXED

- **Investigation:** user provided the client's actual intake form, enabling full comparison.
- **Findings:** "15+" years contradicted the 2018 founding date (should be 8). "500+" projects / "98%" satisfaction / "24/7" support have no source in the client's form — left as marketing copy by decision. Mission and Vision had been shortened, losing integrity, continuous improvement, community contribution, and "transforming spaces." Company Overview omitted shower cubicles, frameless doors, gypsum work.
- **Fix:** Years stat 15+ → 8+, plus Company Overview, Mission, Vision restored to match the client's real text.
- **Two items deliberately NOT actioned:** brand colours (client asked for cream/brown/black; live site uses charcoal/gold/cobalt/silver — user chose to leave it), and the missing Shower Cubicles product/category.
- **Status:** ✅ Closed for text content.

### 24. Quote page dropdown showed ~36 phantom/duplicate entries ✅ FIXED

- **Root cause:** QuotePage unconditionally merged API products with the `LOCAL_PRODUCTS` fallback on every load. The dedup compared real UUIDs against fake slug IDs, which can never match, so every fallback entry was appended.
- **Symptom:** selecting a phantom entry priced fine client-side, then failed with `product_id must be a valid UUID`.
- **Fix:** removed the merge entirely. Fallback is now gated on the query's `isError` state with an "(offline)" label. A follow-up bug (rendering fallback entries twice) was caught in review.
- **Verified:** exactly 18 real products, zero duplicates, real quote submits cleanly.
- **Status:** ✅ Closed.

### 25. Admin sidebar and header not sticky ✅ FIXED

- **Root cause, three layers:** (1) sidebar was a plain flex item with no fixed height; (2) `flex-1` defaults to `min-height: auto`, so `<main>` refused to shrink below content height and silently defeated `overflow` — needed `min-h-0`; (3) the root container used `min-h-screen`, letting the whole page scroll at body level and bypassing the internal overflow — changed to `h-screen overflow-hidden`.
- **Verified:** sidebar and header stay fixed on long pages; short pages fine; no regressions.
- **Status:** ✅ Closed.

### 26. Admin Products/Gallery pagination ✅ FIXED (Products) / ⏳ Gallery pending

- **AdminGalleryPage attempt aborted** after repeated file corruption (line counts bouncing 502/686/719/720/732/755/577, a phantom commit hash). Recovered by demanding a raw git baseline — confirmed the file was untouched at HEAD, no damage.
- **AdminProductsPage — 3 real bugs caught:**
  1. **Column collision landmine:** price-sort branches used `leftJoin` with `product_rates` then `select('*')` — both tables share `id`/`created_at`/`updated_at`, so a price-sorted view would have returned the wrong `id` for every product, corrupting Edit/Delete. Fixed with explicit aliasing before it could ever fire.
  2. **Pagination params silently discarded:** `productApi.getAllProducts` was still a no-argument function, so every page showed page-1 results.
  3. **Wrong default sort:** new products appeared alphabetically mid-list. Changed to `created_at ASC`.
- **Status:** ✅ Products closed. ⏳ **Gallery pagination still outstanding.**

### 27. 6 products were unpublished with 0.01 placeholder pricing ✅ FIXED

- **Decision:** publish now with reasonable placeholder prices drawn from comparable products, so the incoming admin can correct them via the working Admin Products UI rather than needing developer intervention.
- **Fix:** updated both `products.base_price_per_sqm_kes` and `product_rates.base_rate_per_sqm_kes`, plus `published = true`.
- **Verified:** public page shows 24/24; live quote works on a newly-published product.
- **Status:** ✅ Closed. Real pricing to be set post-handover.

### 28. Render free PostgreSQL expired mid-session — migrated to Neon ✅ RESOLVED

- **Trigger:** Render's free tier has a hard 30-day expiration. Database `suspended`, storage `unavailable`; both free recovery paths failed. User declined the ~$6-7/mo upgrade and chose to reconstruct from session history, since product images live in git, not the DB.
- **Migration:** new Neon project (v16, Singapore to match Render's region). All 11 migrations run fresh, which required fixing two real bugs: (a) `knexfile.js`'s `development` config didn't preserve SSL when parsing `DATABASE_URL`, so Neon rejected the connection — fixed with `ssl: { rejectUnauthorized: false }`; (b) an edit introduced a genuine syntax error (`connectionConfig: {` instead of `=`), caught by demanding an explicit `node --check`.
- Reconstructed all 24 products, matching rates, and both M-Pesa settings. Re-applied the two manually-extended CHECK constraints.
- Updated all 6 Render DB env vars, since it wasn't confirmed which the app prioritizes vs. what `knexfile.js` uses.
- **Verified:** `/health` shows database healthy on a genuinely fresh restart.
- **Known follow-up:** gallery photo DB rows were not reconstructed (the Cloudinary files still exist) — need re-upload via the admin panel. Test accounts/bookings/orders not reconstructed.
- **Status:** ✅ Complete.

### 29. Admin account lost in migration — recovered ✅ RESOLVED

- Recovered via the old `POST /api/v1/admin/setup` endpoint against the empty Neon `users` table.
- **Security finding:** that endpoint's valid tokens included hardcoded plaintext strings in source (`setup-admin-secure-token-2024`, `admin-setup-token`, `olan-admin-2024`), visible to anyone with repo access and permanent in git history. Led directly to #30/#31.
- **Status:** ✅ Access restored.

### 30. Harden admin creation; self-service credential editing

Two requests, motivated by the recovery scare above:

1. **Admin creation needs a stronger security layer** than a shared hardcoded token. → **✅ DONE, see #31.**
2. **Admins and customers should self-edit their own credentials** (name, phone, email, password), with any change revoking all sessions and forcing re-login. → **🔴 STILL OPEN. This is the next task.** Profile currently covers name/email only; phone is not editable, and email/phone changes do NOT force a re-login (password already does — see #11/#14).

### 31. Admin invite + admin management system ✅ BUILT & VERIFIED

Replaces the insecure `/admin/setup` endpoint from #29.

**Backend (built earlier, migration `20240101000012_create_admin_invites.js`, 12/12):**

- `POST /admin/invite` (admin-only) — creates an invite, returns a shareable link. Deliberately does NOT auto-send email/SMS, since those services are still placeholder.
- `GET /admin/invite/:token` (public) — validates.
- `POST /admin/invite/:token/activate` (public) — sets password, creates the admin account.
- Old `/admin/setup` endpoint removed, rendering the leaked hardcoded tokens inert (they remain in git history forever).

**Backend, admin management (added this session):**

- `GET /admin/admins` — list admins, no password hashes.
- `PATCH /admin/admins/:id/status` — deactivate/reactivate.
- `GET /admin/invites` — list recent invites. **Tokens deliberately not returned** — a listing endpoint that hands out live invite credentials would defeat the purpose. You can revoke a link but not re-read one.
- `DELETE /admin/invites/:id` — revoke a pending invite; marks it `expired` rather than deleting, preserving the audit trail.
- `UserModel.listAdmins()` / `countActiveAdmins()`, `AdminInviteModel.listRecent()` / `findById()` / `revokeById()`.

**Three guards, enforced in the controller (not just the UI, which is bypassable with curl):**

1. Target must exist and be an admin.
2. **You cannot change your own status** — 403.
3. **You cannot deactivate the last active admin** — 400. Without this, one mis-click permanently locks everyone out, since `/admin/setup` no longer exists as a recovery path.

Deactivation also calls `revokeAllUserTokens`, so refresh tokens die alongside the per-request `is_active` check in the auth middleware.

**Invite phone handling:** `inviteAdminSchema` originally validated phone as `Joi.string().required()` with no format check, meaning a badly formatted number would only fail at the DB constraint during *activation* — after the invitee had already set a password. Now normalized and validated at invite time using the same `utils/auth.js` helpers signup uses, and the normalized value is what gets stored.

**Frontend:**

- `/admin/admins` ("Administrators" in the sidebar) — admin accounts table with status and last login, invites table with revoke, and the invite form. `/admin/invite` redirects here.
- `/admin/activate/:token` — public activation page inside AuthLayout. Validates the token first (`retry: false`), then shows either the password form or a clean "Invite Not Valid" state. Path must match what the backend builds from `FRONTEND_URL`; `vercel.json`'s SPA rewrite makes the deep link work on refresh.

**Verified end to end in the live app:** invite created → link opened in incognito showing the invited name → password set → account created → logged in with admin access → invite row shows `activated` in the DB → second invite revoked from the UI → status flipped to `expired` → the revoked link showed "Invite Not Valid" → own row correctly shows `(you)` with Deactivate disabled and the tooltip explaining why → with two admins active, the other's Deactivate button correctly enabled → deactivating them produced "Account is deactivated. Contact support." at login.

**Residual risk, NOT closed:** the invite link is a bearer credential. For 48 hours, whoever holds it can claim that admin account — so a forwarded WhatsApp message or a readable inbox is the exposure. Far better than a permanent hardcoded token, but this is **not** the true second factor request #30.1 originally asked for. Treat #30.1 as *substantially improved*, not fully solved.

**Gap noted:** there is no way to change an admin's role or hard-delete an account from the UI — deactivation only. Deletion still requires SQL.

### 32. Phone format constraint was Kenya-only while the UI offered 19 countries ✅ FIXED

- **Discovered:** while reading the schema before building #31.
- **Issue:** `users_phone_format_check` enforced `^\+254[0-9]{9}$`, but `CountryPhoneInput`, `frontend/src/utils/validation.js`, and `backend/src/utils/auth.js` all accept 19 East African country codes. A Tanzanian or Ugandan number passed every application check and was then rejected by Postgres — the same two-layer trap as categories and service types. Affected **signup**, not just invites.
- **`technicians_phone_format_check` had the identical constraint** — fixing only `users` would have left the trap armed one table over.
- **Fix:** migration `20240101000013_relax_phone_format_check.js`, translating `EAST_AFRICAN_PHONE_REGEX` from `utils/auth.js` directly into both CHECKs. Chosen over manual SQL specifically to avoid the drift described in methodology note 10.
- **Verification before deploy:** dry-ran `up()` against a fake knex object to print the literal SQL; confirmed zero violating rows in both tables; confirmed the pattern returns `true/true/true/false/false` for Kenya/Tanzania/Uganda/unnormalized/junk. Short-digit countries (Burundi, Djibouti, Eritrea, Mauritius, Comoros, Seychelles) verified to keep their correct `\d{7}`/`\d{6}` lengths.
- **Verified after deploy:** `knex_migrations` = 13, and `pg_get_constraintdef` on both constraints shows the full 19-code alternation.
- **Status:** ✅ Closed.

### 33. CRLF/LF line endings ✅ CLOSED — and the original diagnosis was WRONG

- **Originally recorded as:** "the working tree has CRLF against an LF index, so `git status` reports ~147 files modified with ~20,000 churned lines nobody edited."
- **⚠️ That was incorrect, and worth recording as a lesson.** When finally investigated properly (29 July), `git add --renormalize .` produced **no changes whatsoever** — the full staged diff contained only the new `.gitattributes`. The repository had been storing **everything as LF all along**, because Git for Windows with `core.autocrlf=true` converts correctly on commit.
- **Where the phantom 147 files came from:** they were visible only from the Linux sandbox used for inspection, which compared the CRLF *working copy* against the LF *index* and reported every file as modified. On the developer's own Windows machine `git status` was clean the whole time. **Same repository, two different views — the noise was an artefact of the tooling doing the diagnosis, not a defect in the project.**
- **What was actually done, and why it is still worth having:** committed a `.gitattributes` (49 lines, zero code changes) that
  - pins `* text=auto eol=lf`, so the repo stays consistent for anyone who clones it **even with `autocrlf=false`** — that developer *would* have committed CRLF and created the mess originally imagined;
  - pins `*.bat`/`*.cmd`/`*.ps1` to **CRLF** (a blanket `eol=lf` could break Windows batch files);
  - pins `*.sh` to **LF**, and marks binaries explicitly so images are never converted or text-diffed.
- **One genuine bug found and fixed on the way:** `start.sh` and `backend/scripts/cleanup-unused-images.sh` had CRLF shebangs in the local working copy — `#!/bin/bash^M` — which fails on Linux with `bad interpreter: /bin/bash^M`. Neither is referenced in `render.yaml` or `package.json`, so nothing in deployment was affected, but they did not run locally. Re-checking them out under the new rules produced clean `#!/bin/bash`.
- **Lesson for future entries:** verify a problem from the environment that actually owns it before recording severity. The interim per-file carriage-return stripping used throughout was harmless but unnecessary.
- **Status:** ✅ Closed. Zero risk realised — no history rewrite, no `git blame` disruption (nothing to renormalise), database and application untouched.

### 34. 🔴 SMS OTP does not reach Safaricom numbers — LAUNCH BLOCKER

- **Discovered:** while testing the phone-change flow (#35). OTP arrived instantly on an Airtel number; Safaricom numbers receive nothing.
- **Root cause (not a code bug):** messages go out with sender ID `AFRICASTKNG` — AT's shared default, used when an account has no registered branded sender ID. Safaricom refuses unregistered alphanumeric sender IDs; Airtel is more permissive.
- **⚠️ REFINED 28 July after reviewing the full outbox — the behaviour is worse than first understood.** Every entry in the entire message history goes to an **Airtel** number (0736, 0753, 0762, 0765). **Not one Safaricom number appears anywhere in the outbox, ever** — including messages the app definitely attempted. Safaricom-destined messages are **rejected at the API boundary: never logged, never billed, no error surfaced to the application.** So this is not "delivery is unreliable" — for roughly two thirds of the Kenyan mobile market, **the SMS channel does not exist**, and it fails completely invisibly. Initial diagnosis assumed messages were accepted then dropped downstream; the outbox disproves that.
- **Blast radius — every flow sharing `sendSMS`:**

  | Flow | Safaricom user impact |
  |---|---|
  | Signup OTP | **Cannot create an account at all** |
  | Password reset | Cannot recover their account |
  | Phone change (#35) | Cannot verify the new number |
  | Booking confirmations | Never arrive |

  Safaricom is the dominant carrier in Kenya, so as things stand the majority of prospective customers cannot complete signup. This is the single biggest blocker in the project.

- **Proper fix, DEFERRED by user decision:** register a branded sender ID via Product Request in the AT dashboard. Public documentation as of July 2026 states KES 7,500 + 16% VAT = **KES 8,700 one-off** covering Safaricom and Airtel, approval in roughly 2–5 business days, Safaricom accepting submissions Mon/Thu before noon. Requires a letter on company letterhead, sample messages, registration certificate and KRA PIN. ID capped at 11 characters, must be non-generic and match the company name (e.g. `THEOLAN`). **Confirm cost and process directly with Africa's Talking — these figures are from public docs, not the account.**
- **Interim fix, ✅ DELIVERED (two parts):**
  1. Users choose their OTP channel, email or SMS — see #41. Safaricom users can register, verify and reset passwords by email.
  2. Booking notifications route by `contact_method` **and fall back to email whenever SMS is rejected** — see #46. Safaricom customers now receive confirmations, cancellations and reschedule notices by email.
- **Status:** 🟡 Substantially mitigated. Every customer-facing notification now reaches Safaricom users **provided they have an email address on file** — which is the remaining catch, since email is optional at signup unless they chose it as their OTP channel.
- **Still broken for Safaricom, and only the branded sender ID fixes it:**
  - SMS itself, for anyone without an email address
  - **changing a phone number** — that flow must SMS the NEW number to prove possession, so email cannot substitute by design

### 35. Self-service credential editing with forced re-sync ✅ BUILT & VERIFIED

Closes the second half of #30.

**Structural finding first:** `/account/profile` and `/account/security` sat inside `ProtectedRoute allowedRoles={["client"]}`, so **admins were bounced to /403 and had no self-service surface at all** — a newly invited admin could not change their own password except via the forgot-password SMS flow. Fixed by adding `/admin/account/profile` and `/admin/account/security`, reusing the same components inside AdminLayout, with sidebar entries. `SecurityPage` already redirected to `/auth/login` role-agnostically, so it needed no change.

**Phone change — two steps:**

- `POST /profile/phone/request` — takes the new number plus the **current password**, sends a 6-digit OTP to the NEW number, changes nothing yet.
- `POST /profile/phone/confirm` — verifies the OTP, applies the change, marks the number verified, and calls `revokeAllUserTokens`. The frontend then calls `logout()` and redirects, so local state matches the server rather than leaving a dead session in localStorage.

**Decisions taken:**

- **Forced logout applies to phone and password only, not email.** Phone is the login identifier; email is not, so logging someone out for correcting an email typo is friction with no security gain.
- **Current password required to change phone.** `otp_codes` rows carry no `user_id`, so a valid session alone must not be enough to retarget the login identifier — this mirrors `changePassword`'s existing guard.
- **Rate limiter added** to the OTP endpoint (5 per 15 min). `/api/v1/profile` is NOT behind the `authLimiter` used for `/auth`, so without it any logged-in user could fire unlimited SMS at arbitrary numbers on the company's Africa's Talking balance — a billing hole, not just abuse.
- **Ownership re-checked at confirm time**, not only at request time, since someone could register that number in the window between steps.
- `otp_codes.type` is an unconstrained varchar, so `'phone_change'` needed no migration. Brute-force protection came free — `findValidOTP` already increments attempts and refuses after 5.

**Verified live:** wrong password → "Current password is incorrect" with **no SMS sent** (confirmed against the AT message log — exactly one message billed, only after the password check passed); own number → "That is already your phone number"; real change → OTP delivered → confirmed → signed out → logged in with the new number → sidebar and profile both show it.

**Status:** ✅ Closed. Note the verification only succeeded because an Airtel number was used — see #34.

### 36. Enum CHECK constraints synced to the application in a migration ✅ FIXED

- **Goal:** capture the constraint changes that had been applied by hand (and therefore existed in no migration file) so that any freshly migrated environment matches production.
- **What the audit actually found — three live bugs, not just drift.** Dumping `pg_get_constraintdef` for all six enum constraints and comparing against the application's own validation lists showed:

  | Constraint | Live before | Should be | Verdict |
  |---|---|---|---|
  | `products_category_check` | 10 | 10 | fine |
  | `products_finish_check` | 10 | 10 | fine |
  | `gallery_photos_category_check` | 10 | 10 | fine |
  | `gallery_photos_finish_check` | **5** | 10 | **broken** |
  | `bookings_service_type_check` | **6** | 12 | **broken — regression of #18** |
  | `bookings_property_type_check` | **2** | 3 | **broken** |

  1. **`bookings_service_type_check` had reverted to 6 values** — fix #18 was silently lost in the Neon migration. Six advertised services were unbookable in production.
  2. **`bookings_property_type_check` never included `industrial`**, though `BookingPage.jsx` offers it and the Joi enum accepts it. Booking an industrial property failed at the database.
  3. **`gallery_photos_finish_check` was never widened** past the original 5, while the admin gallery form offers 10 finishes. Uploading a photo with Clear, Brushed, White, Wood Effect or Natural finish failed.

- **Fix:** migration `20240101000014_sync_enum_check_constraints.js`. Values are taken from the application's own lists (`productController.js` CATEGORIES/FINISHES, `bookingController.js` SERVICE_TYPES/PROPERTY_TYPES) so code and schema agree by construction. `DROP ... IF EXISTS` then `ADD` makes it idempotent regardless of a given database's current state.
- **Preserved deliberately:** bookings use `curtain_wall` (singular), products use `curtain_walls` (plural). Normalising would break existing rows.
- **`down()` will fail** if any row uses a widened value by the time it runs. That's intentional — silently rewriting live catalogue rows to permit a rollback would be worse than a loud error.
- **Verified before deploy:** dry-ran `up()` against a fake knex object to print the 12 literal SQL statements; ran a UNION query across all six columns confirming zero existing rows would violate the new sets.
- **Verified after deploy:** re-dumped all six constraints — every one now shows the wide set.
- **Status:** ✅ Closed. The drift item is now removed from the open list, since the migration is the source of truth.

### 37. Booking was completely dead in production — `time_slots` empty, plus a permanently expiring window ✅ FIXED

- **Reported:** no date on the booking calendar could be selected. Every date greyed out, no error shown.
- **Root cause:** `time_slots` contained **zero rows**. Slots had only ever existed because of a one-off seed run against the **Render** database; the Neon reconstruction (#28) rebuilt products, rates and settings but never the slot table. **The entire booking feature had been non-functional in production since the Neon migration** — not just the six service types from #18, but every booking. Nobody noticed because the failure is silent: the API returns `200` with an empty list and the calendar simply renders nothing selectable.
- **This is the third silent casualty of that migration**, after the service-type constraint and gallery finishes (#36). All three were found by accident.
- **Immediate fix:** a targeted INSERT-only statement generating 976 slots (weekdays, 09:00–16:30, 30-minute intervals, 12 weeks). ⚠️ **The seed file `001_initial_data.js` must NEVER be run against production** — it opens with `del()` on `time_slots`, `product_rates`, `technicians` AND `products`, which would destroy all 24 products with their real pricing, descriptions and image mappings. It is only safe on an empty database.
- **Full table audit run at the same time** to stop discovering these one at a time: products 24 ✅, product_rates 24 ✅, settings 2 ✅, users 2 ✅, time_slots 976 ✅. Empty: bookings, orders, contact_messages (expected — test data), technicians (harmless, display-only), **gallery_photos (NOT harmless — the public Gallery page is empty; see open items)**.
- **Underlying design flaw:** the seed generated a fixed 12-week window from whenever it happened to run, and nothing ever regenerated it. Booking would therefore have died silently again around late October regardless — a permanent fuse, with no error anywhere.
- **Durable fix:** `BookingModel.ensureSlotCoverage()` plus a `SLOT_HORIZON_DAYS = 84` constant. Every availability lookup extends coverage to whichever is further — the rolling horizon or the requested range. Chosen over a cron job specifically because Render's free tier spins the service down when idle, so a scheduled task might never fire, reintroducing the same silent failure. Idempotent: generation starts the day after current coverage, `generate_series` yields nothing when already covered, and `ON CONFLICT DO NOTHING` backs it up. Insert-only, so admin-blocked slots are never reopened. Wrapped in try/catch so a generation failure degrades to serving existing slots rather than blanking the page.
- **A real bug shipped in the first attempt, caught by live testing.** `Joi.date()` coerces query params into **Date objects**, but the horizon was a string. `end > horizonDate` compared a Date against a date string — JavaScript converts the string to `NaN`, so the comparison was **always false**, `target` silently fell back to the horizon, and the top-up inserted nothing. The code read correctly, the SQL was correct, and the feature did nothing. Fixed with a `toISODateString()` helper; the comparison was then proven in Node (old → `false`, new → `true`) before redeploying.
- **Verified live, against numbers predicted in advance:** requesting a range past the horizon moved `MAX(date)` from 2026-10-19 to **2026-10-23** (Friday — weekends correctly skipped), count from 976 to **1040** (+64 = 4 weekdays × 16 slots), and the API payload grew from 48,926 to 52,127 bytes.
- **Status:** ✅ Closed. The window can no longer elapse, because looking at the calendar is what maintains it.

### 38. Gallery uploads had been failing outright — `media_type` column missing ✅ FIXED

- **Discovered:** while attempting to re-add gallery photos manually. Upload failed with `column "media_type" of relation "gallery_photos" does not exist`.
- **Root cause:** `ProductService.uploadGalleryPhoto` has always written `media_type` ('image' | 'video'), and four frontend components read it to decide whether to render `<video>` or `<img>`. But the column exists in **no migration** — it was added by hand to the old Render database and did not survive the move to Neon.
- **Consequence:** the gallery was not merely empty, **the upload path itself was broken**. It could not have been refilled manually even if someone had tried. Fourth instance of the hand-applied-schema-change failure mode, after #18, #36 and #37.
- **Fix:** migration `20240101000015_add_media_type_to_gallery_photos.js` — varchar(20) NOT NULL DEFAULT 'image', a CHECK for ('image','video'), and an index since the public gallery and admin list both branch on it. Idempotent via `hasColumn`.
- **Also verified:** every other column the gallery service writes exists in the migrations, so `media_type` was the only gap.
- **Status:** ✅ Closed.

### 39. Six divergent copies of the category/finish lists ✅ FIXED — now a single shared module

- **Reported:** "Aluminium Fabrications" failed on every gallery upload, plus categories were missing from dropdowns.
- **Root cause:** the same lists were copy-pasted into five pages and had drifted apart. Mapped:

  | List | Categories | Finishes |
  |---|---|---|
  | Admin Gallery | 11 — included invalid `aluminium_fabrications` | **5 of 10** |
  | Admin Products | 10 ✅ | 10 ✅ |
  | Public Gallery | 11 — same invalid entry | **5 of 10** |
  | Public Products | 10 ✅ | **9 — `mill` missing entirely** |
  | Backend Joi / DB | 10 ✅ | 10 ✅ |

  1. **`aluminium_fabrications` is a BOOKING SERVICE TYPE, not a category** — the exact stale-list mistake caught once before in #16. Selecting it failed at the API.
  2. **Gallery could only ever be tagged with 5 of 10 finishes** — clear, brushed, white, wood_effect and natural were unreachable.
  3. **`mill` was missing from the public Products finish filter**, so mill-finish products could not be filtered at all. Never reported by anyone.

- **Fix:** created `frontend/src/data/taxonomy.js` as the single source, imported by all five pages, with filter variants that prepend the "All" option. The lists can no longer diverge. `QuotePage`'s finish list was deliberately left alone — it carries pricing multipliers and mirrors the backend's `FINISH_MULTIPLIERS`, so it is a pricing table, not a taxonomy list.
- **New category added (user decision):** `shower_cubicles`, as both a product/gallery category AND a booking service type — the client's intake form lists it twice as a service and it had never existed (flagged in #23, never actioned). Migration `20240101000016_add_shower_cubicles.js`, mirrored in both backend controllers and the taxonomy module. `aluminium_fabrications` was deliberately NOT promoted to a category; it remains booking-only.
- **Status:** ✅ Closed. Verified live — gallery photos now carry `shower_cubicles`, `clear`, `wood_effect` and `brushed`, all impossible before.

### 40. Gallery edit silently discarded category, finish and image_url ✅ FIXED

- **Reported:** editing a gallery photo's finish showed a success toast, but nothing changed.
- **Root cause:** `updateGallerySchema` permitted only `project_name`, `location`, `description`, `published` — while the edit form sends seven fields. Because `validate()` runs with **`stripUnknown: true`**, `category`, `finish` and `image_url` were silently deleted from the payload before it reached the database. The update then succeeded on the remaining fields and returned 200, so the UI correctly reported success for an edit that had partly not happened.
- **A second bug the fix would have exposed:** the edit form initialises `finish: item.finish || ""`, so a photo with no finish sends `""` — which violates `gallery_photos_finish_check` (the ten values or NULL; `""` is neither). Widening the schema alone would have converted a silent no-op into a 500. The service now normalises `""` → `null` before writing.
- **Also fixed:** the response returned only three fields, giving the client no way to notice fields that had not applied. It now returns the full record.
- **Checked and clean:** the product edit path permits all seven fields its form sends. **Not yet audited:** the order and booking update schemas, for the same form-sends-more-than-API-accepts gap. This is the second confirmed instance (after #10's profile schema), so it is worth a deliberate sweep.
- **Status:** ✅ Closed, verified in the database after a page refresh.

### 41. Email OTP channel live — Brevo configured, and Render's SMTP port block ✅ FIXED

Closes #1 and provides the interim path for #34 (Safaricom SMS blocker).

**Provider decision:** Brevo, not SendGrid. SendGrid retired its permanent free plan in May 2025 — new accounts get a 60-day trial then ~$19.95/month, which would have cost more annually than simply fixing SMS properly. Brevo gives 300 emails/day free with no expiry. `emailService.js` uses plain nodemailer over SMTP rather than a vendor SDK, so switching providers was env-vars only, no code change.

**Configuration (Render environment):**

```
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=2525          ← NOT 587, see below
SMTP_USER=<Brevo SMTP login, 8xxxxxx@smtp-brevo.com>
SMTP_PASS=<Brevo SMTP key — NOT the v3 API key>
FROM_EMAIL=theolanalumint25@gmail.com   ← must match a verified sender exactly
```

**🔴 THE TRAP — Render blocks outbound SMTP ports 25, 465 and 587 on free web services** (policy effective 26 September 2025). Symptom: a clean `Connection timeout` **exactly 120 seconds** after the send attempt. Nothing in the logs mentions ports or blocking, and credentials are never reached — an auth failure would fail fast with a different error, so the timing is the tell.

**Workaround:** Brevo's relay also listens on **port 2525**, which Render does not block. One environment variable, no code change, no cost. Verified working — test email landed in the Inbox, not Spam.

Other options considered: rewriting `emailService.js` to use Brevo's HTTP API on port 443 (free, immune to port blocking on any host — the better long-term answer if 2525 ever stops working), or upgrading Render to a paid instance (~$7/month, also removes free-tier spin-down).

**Known cosmetic issue:** because the sender is a freemail (`@gmail.com`) address, Brevo rewrites the visible From to `theolanalumint25@11759710.brevosend.com`. Functional, but customers see a machine-looking address on OTP and quotation emails. Fixed by authenticating `olanallumint.co.ke` in Brevo — which only needs DNS records at the registrar and does NOT require the website to resolve.

**Verified:** contact-form notification delivered end to end; signup with Email selected as the verification channel delivers the OTP; the "SMS not arriving? Send the code by email instead" rescue path on the OTP page works.

**Status:** ✅ Closed. Safaricom users can now register, verify and reset passwords via email while SMS remains undeliverable to them.

### 42. Scale audit — five silent truncation bugs, plus unbounded table growth ✅ FIXED

- **Prompted by:** a pre-handover question — will anything break as media and records accumulate, and will it generate support calls later?
- **Method:** swept the codebase for hardcoded fetch limits, list pages with no pagination, and tables that grow without pruning.

**Silent truncation found — no errors, records simply stopped appearing:**

  | Where | Was | Broke at | Symptom |
  |---|---|---|---|
  | Admin Orders | no pagination → backend default 20 | 21st order | **Admin could not see older orders at all** |
  | Customer Orders | no pagination → 20 | 21st order | Customer's older orders vanished |
  | Customer Bookings | no pagination → 20 | 21st booking | Same |
  | Quote dropdown | `limit: 100` (the server maximum) | 101st product | Product silently unquotable |
  | Gallery lightbox | `limit: 1000` | 1001st item | Would fall back to local placeholder data |

- **Fixes:** shared `Pagination.jsx` component (page numbers are **windowed**, `1 … 4 5 6 … 20`, so the control stays usable at any size — this also resolves the scaling limitation noted when the admin gallery was paginated); 20-per-page on all three list pages, driven by the server's `pagination.total`. Query schemas were checked to confirm they permit `limit`/`offset` before wiring — otherwise `stripUnknown` would have discarded the params and every page would have returned identical rows (#40's failure mode).
- **Gallery lightbox — the biggest win.** It fetched every photo's metadata on *every* gallery page view, purely so each tile could compute its position via `findIndex` across the full list. The index is now arithmetic (`page * LIMIT + idx`), and the full list loads **only when the lightbox is opened**. Page-load cost is now flat regardless of gallery size.
- **Quote dropdown:** was already at the backend's own maximum, so the server cap was raised from 100 to 500 alongside the client. Documented that the right answer past 500 is a searchable dropdown, not another raise.
- **Unbounded table growth (no pruning existed anywhere):** `UserModel.pruneExpiredAuthRows()` deletes only already-dead rows — used or expired OTPs, revoked or expired refresh tokens — older than a 7-day audit window. Called fire-and-forget from the login path, throttled to once per day per instance, never awaited so it cannot slow or fail a login. Active sessions and valid codes are untouched. Closes the long-standing #2. Chosen over a cron job for the same reason as the slot horizon: Render's free tier spins the service down and scheduled tasks may never fire.
- **Remaining ceilings, deliberate and documented** in `Docs/HANDOVER_OPERATIONS.md`: gallery lightbox at 1000 items, quote dropdown at 500 products, plus all third-party account limits.
- **Status:** ✅ Closed.

### 43. Update-schema sweep — clean, but three built features were unreachable ✅

- **Goal:** verify no other form sends fields its API schema silently discards (the bug behind #10 and #40).
- **Result — no silent discards remain.** Admin Orders sends `{status}`, both cancel buttons send `{status:'cancelled'}`, products and settings were already verified. All accepted.
- **But the sweep found the mirror image:** three features fully implemented in the backend with **no UI able to reach them**.

  1. **Booking reschedule** — `updateBooking` accepted `scheduled_at`, validated the new time, checked conflicts, restored the old slot, marked the new one taken and sent a reschedule SMS. Nothing in the app ever sent `scheduled_at`, so customers could only cancel and rebook.
  2. **Cancellation reason** — `reason` was accepted and passed into the cancellation SMS. Both cancel buttons sent only the status, so every cancellation message went out with no explanation.
  3. **Order milestones** — `transitionStatus` accepted `milestone_title`/`milestone_description` to build the timeline customers see. The admin UI never sent them, so every entry read "Status changed to X".

- **All three wired up, no backend changes required:**
  - Milestone note: optional prompt after confirming a status change, using `prompt()` to match this page's existing `confirm()`/`alert()` idiom. Cancelling the prompt means "no note", not abandoning the change.
  - Cancellation reason: a real field inside the existing confirm dialogs (customer and admin), not a browser prompt.
  - Reschedule: button on scheduled bookings opening a dialog with the existing `DateTimePicker`. Slots fetched **only when the dialog opens**.
- **Gotcha worth remembering:** the booking update schema marks `status` as **required**, so a reschedule must send `status:'scheduled'` alongside `scheduled_at` — sending only the new time is rejected.
- **Reschedule intentionally inherits the 48-hour rule** (reuses `canCancel`). Allowing free rescheduling inside 48 hours would be a way around the cancellation cutoff.
- **Test status — all three verified live:** reschedule ✅; cancellation reason ✅; **milestone notes ✅** — an order was seeded via the API (nothing in the UI creates one, see #45), the admin changed its status with the note *"Frames cut, powder-coating Tuesday"*, and it appeared on the customer's order Timeline in place of the generic "Status changed to confirmed" text.
- **Status:** ✅ Closed and verified.

### 44. Three bugs found while testing the booking flow ✅ FIXED

**1. Cancel dialog was completely unclickable** (pre-existing, both customer and admin pages).

```jsx
<div className="fixed inset-0 z-50 ...">
  <div className="fixed inset-0 bg-black/60" />   ← positioned
  <div className="bg-charcoal-700 ...">           ← static, painted UNDERNEATH
```

The backdrop is `fixed` (a positioned element) while the content box was static, so the backdrop rendered on top and swallowed every click — the dialog looked frozen. Fixed by adding `relative` to the content box. The reschedule dialog built in #43 already had it, which is why that one worked and made the contrast obvious.

**2. Booking times displayed 3 hours late — whole booking flow, not just reschedule.** The picker sends a naive `"2026-08-10T15:00:00"` with no timezone. Node parses that as server-local; Render runs UTC; stored as `15:00+00`. The UI then formatted with `toLocaleDateString`, converting UTC into the viewer's zone (+3 in Kenya) and rendering **18:00**. Pick 15:00, see 18:00 — indistinguishable from "the system chose its own time", which is exactly how it was reported.

- **Fix:** `timeZone: "UTC"` on the display formatters (bookings list, reschedule dialog, admin bookings, admin calendar). These slots are **wall-clock business hours (09:00–16:30)**, not timezone-aware instants, so they should read identically for everyone.
- **Deliberately NOT changed:** `BookingPage`'s review step formats the raw picker string, which parses as local and was already correct — adding UTC there would have broken it. Same-looking code, opposite fix, because the data source differs.
- **Known residue:** the 48-hour cancellation cutoff compares that wall-clock value against real time, so in Kenya it effectively fires at 45 hours. Harmless now; the full fix is making the whole chain timezone-aware (append `+03:00` when building the datetime, convert back when matching slots server-side), which touches slot lookup and needs its own test round.
- **Verified:** bookings now display at the exact slot times chosen (09:00 and 09:30 on adjacent slots).

**3. Cancelled bookings stacked up in the customer's list**, burying upcoming visits. Added **All / Scheduled / Completed / Cancelled** filter tabs matching the Orders page, filtering **server-side** via the existing `status` param so it works correctly with pagination. Empty state adapts ("No cancelled bookings" + *Show all bookings*). ✅ Verified live — all four tabs filter correctly, including the empty state.

**Also confirmed during testing:** double-booking cannot be triggered through the UI, because a booked slot disappears from the available list — prevention rather than error handling. The conflict check remains as a race-condition backstop, already proven at the database level in #9.

### 45. Open gaps discovered during testing 🔴

Recorded so they aren't lost. None are regressions; all are pre-existing.

**1. Nothing in the app can create an order.** `orderApi.create` and `POST /orders` both exist, but **no page ever calls them** — the Quote page has no "place order" step. The entire orders feature is therefore unreachable by customers: status tracking, the timeline, M-Pesa deposits. Orders can only be created by direct API call. **This is the largest functional gap remaining** and needs a product decision before handover: should a customer be able to convert a quote into an order?

**2.** ~~`contact_method` promises a choice the system doesn't honour.~~ ✅ **CLOSED by #46** — notifications now route by the customer's choice, with an email rescue when SMS is rejected. **WhatsApp remains unintegrated** and is treated as SMS; either integrate it or remove the option from the form.

**3.** ~~`smsService` reports success for messages it never sent.~~ ✅ **CLOSED by #46** — and a worse variant was found alongside it: `sendSMS` also reported success for messages the provider explicitly *rejected*, because it never checked the per-recipient status code.

**4. `AdminProductsPage` still uses the dead React Query v5 `invalidateQueries(["key"])` array form** in three places (fixed in AdminGalleryPage, see #26/#39). It over-invalidates rather than failing, so it works by accident.

**5. `_totalPages` in `GalleryPage` is dead code** — computed, never used.

### 46. Booking notifications now honour `contact_method`, with email rescue ✅ FIXED

Closes #45.2 and #45.3, and substantially mitigates #34.

**The problem:** the booking form has always asked "Preferred Contact Method" (SMS / WhatsApp / Email) and stored the answer, but every notification went out by SMS regardless. Combined with Africa's Talking refusing Safaricom traffic (#34), **Safaricom customers received nothing at all** — no confirmation, cancellation or reschedule notice — while the app logged success.

**Routing now:**

1. `contact_method` is `email` and an address is on file → **email**
2. otherwise → **SMS**
3. **SMS did not send and an address exists → email as a rescue**

Step 3 is the important one: a Safaricom customer who chose SMS now receives an email instead of silence, with no dependency on the KES 8,700 sender ID.

**🔴 The bug that blocked all of this — `sendSMS` reported success for rejected messages.**

```js
if (smsData?.Recipients?.length > 0) {
  logger.info('SMS sent successfully', ...);   // ← logged the failure status!
  return { sent: true, ... };
}
```

Africa's Talking returns **HTTP 200 with a per-recipient status**. Only `100 Processed`, `101 Sent`, `102 Queued` mean accepted; `402 InvalidSenderId`, `403 InvalidPhoneNumber`, `405 InsufficientBalance`, `406 UserInBlacklist`, `407 CouldNotRoute` are rejections. The code checked only that *a recipient entry existed*, so a Safaricom rejection returned `sent: true` — and even logged "SMS sent successfully" with the failure status in the same line. That is why the outbox looked empty while the logs looked healthy, and why the first version of the email fallback never fired.

Now checks `statusCode` against the accepted list, handles numeric-string codes, and logs `SMS REJECTED by provider` with a hint naming the unregistered sender ID when the code is 402. **This also makes running out of AT credit visible** (`405`), which would previously have failed just as silently.

**Second masking bug fixed:** `sendSMS` returned `{ sent: true }` when the API key was missing or a placeholder. Every caller logged a happy path for messages that never existed, and no fallback could fire. Now returns `sent: false` with a warning.

**Message wording de-duplicated:** text builders (`buildBookingConfirmationText` and siblings) were extracted from `smsService`, so email and SMS share identical copy and cannot drift. The original `sendBooking*` functions remain and use the builders.

**WhatsApp is still NOT integrated** — the form offers it, and it is treated as SMS (with the same email rescue). Either integrate it or remove the option.

**Verified live:** booking with **Email** selected delivered the confirmation email (BKG007); booking with **SMS** selected on a **Safaricom** number delivered by email via the rescue path.

**Status:** ✅ Closed.

### 47. Orders and payments — the flow the client actually wanted ✅ BUILT & VERIFIED

Closes the largest gap in #45: nothing in the UI could create an order, so the whole orders feature was unreachable.

**Client's answers (WhatsApp, 30 July):** a customer may request a quote online *if they have their own measurements*, but **the official quote comes from the business after a site visit**. Deposit is **40% up front**, the balance "divided as per the process". Payments by **M-Pesa, bank deposit, cheque or paybill**. Customers should track progress.

**Built in three phases:**

1. **Request a quote** — a *Request Official Quote* button on the quote result creates an order at status `quoted`, carrying product, dimensions, finish and the calculator's figure, with notes recording that the measurements are customer-supplied and the price is an estimate. Not logged in → redirected to login.
2. **Official quote** — admin sets the real post-visit price on a `quoted` order; the 40% deposit calculates automatically (`DEPOSIT_PERCENTAGE`, overridable per job). **Pricing locks once the order leaves `quoted`**, so a price can never move under a customer who has committed. Writes a customer-visible timeline entry.
3. **Payments by any method** — admin records bank transfers, cheques and cash; migration 17 added `cheque` to the method constraint. The customer pays the 40% deposit by M-Pesa STK push, which was already built.

**Deliberate choices:** the estimate is labelled "Estimated Price" with a banner until an admin prices it; the payment form prefills the *outstanding deposit* rather than the full balance; "the rest divided as per the process" is handled by recording payments as they arrive rather than hard-coding an instalment schedule.

**Email is now REQUIRED at signup** (both layers). With SMS unusable for Safaricom, email is the only channel guaranteed to reach every customer — it is the fallback for both notifications and OTPs, so an account without one is unreachable.

**Verified end to end:** quote requested → priced at KES 50 (deposit KES 20) → deposit paid by M-Pesa → cheque recorded → payments reversed → overpayment refused at both layers → signup blocked without email at both layers.

### 48. Payment integrity — a cluster of silent money bugs 🔴 ALL FIXED

Found while testing #47. Every one of these lost or misreported money **without any error surfacing**. Recorded individually because the pattern matters more than any single bug.

**1. A lost callback meant money vanished.** `getPaymentStatus` only read its own database row and waited for Safaricom's callback. When the callback never arrived the row stayed `pending` forever — the customer was debited, the frontend polled until timeout, the order was never credited. **Now the poll queries Safaricom directly** when a row is still pending, and applies the payment. Confirmed live: *"M-Pesa (confirmed by status query)"*.

**2. Reconciliation marked SUCCESSFUL payments as cancelled.** `processExpiredPayments` compared `resultCode !== 0` — but Safaricom returns the **string** `"0"`, and `"0" !== 0` is true. There was also no success branch at all. Run as written, it would have written off real money as never paid. Now normalises the code, **credits** successes, and only cancels definite failures.

**3. A failed query was treated as a failed payment.** On any query error it marked the payment cancelled, reasoning "callback likely lost". A failed query says nothing about whether the customer paid. Now left `pending` and retried.

**4. `payments.status` rejected a value the code writes.** The constraint allowed only `('pending','success','failed')` while the code writes `'cancelled'`. Every such write threw and was swallowed, so expired payments could never be cancelled — they stayed pending forever, silently. Migration 18 widened it and added `'reversed'`.

**5. Any payment forced the order back to `confirmed`.** `status: paid_in_full ? 'confirmed' : order.status`, written via `OrderModel.update` so `VALID_TRANSITIONS` never saw it. Under a 40%-deposit model the balance arrives during `fabrication` or `ready` — so orders would have marched **backwards** in normal trading. Now a payment only ever advances `quoted → confirmed`, and only once the deposit is met.

**6. `deposit_amount` was never sent to the client.** It existed in the database and was used to charge the customer, but was absent from the order detail response — so the dashboard could only ever show the total. Reported by the user as "the 40% deposit does not pick in the customer dashboard".

**7. A part payment claimed the deposit was settled.** `paid > 0 → 'deposit_received'`, so **KES 5 against a KES 20 deposit displayed "Deposit Paid"**. Since the 40% deposit is what authorises work to start, this could have sent a barely-paid job into fabrication. Migration 19 added `partially_paid` **and backfilled existing rows**; both the payment and reversal paths now call one `derivePaymentStatus`.

**8. Payments could never be reversed.** `paid_amount_kes` only ever increased and `amount_kes` has a `> 0` CHECK, so a bounced cheque was uncorrectable. Reversal now marks the payment `reversed` (never deletes it) and **recalculates the order total from the surviving successful payments**, so it cannot drift.

**Structural fix underneath all of this:** M-Pesa and manual payments now share one `applyPaymentToOrder`, and payment status comes from one `derivePaymentStatus`. Two code paths handling the same money was how several of these diverged.

**Payments now confirm three ways**, deliberately redundant: the callback (instant), the status query (when the customer's browser polls), and opportunistic reconciliation (when an admin opens Orders, throttled, no cron — Render's free tier can't be trusted with scheduled work).

### 49. M-Pesa sandbox and reversals — reality, recorded 📌

- **Sandbox debits real money.** STK push to a real handset with a real PIN moves actual funds to Safaricom's `Daraja-Sandbox` paybill (shortcode 174379), which **auto-reverses them**, usually within the hour. An earlier claim in this session that "the money goes nowhere" was wrong — it goes, then comes back.
- **Safaricom never notifies the app of a reversal.** Reversals must be recorded by hand or the order balance overstates what was received.
- **Money paid into a till cannot be reversed by the business.** The customer must contact Safaricom, who verify with the till holder; it is often refused. **The "Reverse" button is therefore bookkeeping, not a refund** — it moves no money and calls no payment API. Stated in the confirmation prompt, in the service comments, and in `HANDOVER_OPERATIONS.md` §5.
- **Production Daraja credentials require a registered paybill or till**, which the business does not yet have. Until then the app can only run against the sandbox.

### 50. Technicians — assignment, installation scheduling and management ✅ BUILT & VERIFIED

**The dormant-capability pattern again, at its largest.** The `technicians` table, its seed data, its calendar colour codes and its joins across bookings and orders have all existed since migration 2 — but **nothing ever set `assigned_technician_id`**, on either table. No customer could be told who was attending their site visit, and `scheduled_installation_at` was never set either, so nobody could be told when installation was happening. All the infrastructure, none of the last step.

**Built:**

1. **Technician assignment on bookings** — `PATCH /bookings/:id/technician`. The customer is told who is coming, over their chosen channel.
2. **Installation scheduling on orders** — `PATCH /orders/:id/installation` sets the date, the fitter, or both independently (a date can be agreed before a fitter is allocated). Writes a timeline entry and notifies the customer.
3. **Technician management** — full admin page: add, edit, deactivate/reactivate, delete. Previously staff could only be added with direct SQL, which is not something a business can be handed.
4. **Customers see the technician's name and a tappable phone number** on both bookings and orders — agreed as deliberate: it helps coordination on the day.

**Removal policy.** `assigned_technician_id` is a foreign key with no `ON DELETE` clause, so Postgres refuses to delete anyone ever assigned — correct, since deleting them would erase who attended past jobs. So "remove" **deactivates** (hidden from new assignments, history intact, reversible), and **permanent deletion is offered only for a technician never assigned to anything**, enforced server-side as well as hidden in the UI.

**Bugs found while wiring it up:**

- **`AdminBookingsPage` read `booking.technician_name` — a field returned by no endpoint.** That page had therefore *never* displayed a technician, assigned or not.
- **The same data came back under three different names**: `technician` (admin bookings), `assigned_technician` (client bookings, order detail), and the imaginary `technician_name`. Normalised to `assigned_technician` everywhere rather than documenting the trap.
- **`adminFindAll` for orders never joined `technicians`**, so the admin dropdown could not have prefilled.
- **`getOrderDetail` returned `assigned_technician: null` hardcoded**, with a comment saying "will be populated when admin assigns". Assignment now existed, so without fixing this the customer would still have seen nobody.

**Payment notifications were SMS-only.** `applyPaymentToOrder` called `sendSMS` directly, so **Safaricom customers were never told their money had been received** — the same bug the booking flow had before #46, in a place not previously looked at. `notifyClient` was extracted from `bookingService` into a shared **`notificationService`**, now used by bookings, payments, reversals and installation notices. Four flows, one delivery path, no room to drift.

**Note on time handling:** the installation date **is** a timezone-aware instant (a `datetime-local` converted to ISO), unlike booking slots which are wall-clock business hours. Deliberate — an installation is not constrained to the 09:00–16:30 slot grid. Do not "fix" one to match the other.

**A false alarm worth recording:** the installer dropdown appeared empty during testing. First diagnosis — an empty `technicians` table, by analogy with the empty `time_slots` in #37 — was **wrong**; SQL showed all three rows present. The real cause was simply that the backend commit had not yet deployed to Render. Verify what the API actually returns before theorising about data.

**Verified live:** technician assigned to BKG008 and shown to the customer with phone; installation scheduled on ORD002 (27 Aug, Brian Ochieng) and visible on the customer's order; technician added, edited, deactivated with a job-count warning, and deleted when unassigned.

### 51. WhatsApp option removed ✅

- **The problem:** the booking form offered "Preferred Contact Method — SMS / WhatsApp / Email", but **no WhatsApp integration exists**: no WhatsApp Business API, no provider, nothing. Anyone choosing it silently received an SMS instead — and for a Safaricom customer that meant nothing at all, since Africa's Talking refuses those messages outright (#34).
- **Why removed rather than integrated:** WhatsApp Business API requires Meta business verification plus a provider, so it is weeks of work and an ongoing cost. Meanwhile the email fallback built in #46 already reaches every customer. **Offering a channel the system does not honour is worse than not offering it** — the customer makes a choice, believes it, and is not contacted.
- **What changed:** removed from the booking form's options and from the API's accepted values (`CONTACT_METHODS`).
- **What deliberately did NOT change:** the database CHECK constraint still permits `'whatsapp'`, because existing bookings hold that value and a migration narrowing it would fail against them. `notificationService` still treats it as SMS for those legacy rows. Re-offering it should only happen alongside a real integration.
- **Status:** ✅ Closed. The form now promises only what it delivers.

### 52. Frontend bundle — route splitting and vendor chunking ✅ DONE

**Starting point:** one 610.33 kB bundle (167.83 kB gzipped). Every customer downloaded the entire admin dashboard — nine pages they could never open.

**Change 1 — lazy-load admin routes.** `React.lazy` for all `/admin/*` pages, `AdminLayout`, and the two long static legal pages, behind a single `<Suspense>` boundary. Customer-facing pages stay eager: splitting those would add a round-trip to the paths people actually use.

| | Before | After | Saved |
|---|---|---|---|
| Main bundle | 610.33 kB | 534.59 kB | 75.7 kB |
| **Gzipped** | **167.83 kB** | **154.89 kB** | **12.9 kB (7.7%)** |

**⚠️ The estimate was wrong and that is worth recording.** I predicted 15–25%; the real figure was **7.7%**. The assumption — that the admin pages were a large share of the bundle — was simply false. All twelve chunks together are only ~26 kB gzipped. **The bundle is framework-heavy, not page-heavy**, so further route splitting would achieve very little. Measure before promising.

**Change 2 — vendor chunk** (`manualChunks`: everything from `node_modules` into one `vendor` chunk).

| Chunk | Size | Gzipped |
|---|---|---|
| `vendor` | 357.69 kB | 113.69 kB |
| `index` (app code) | 177.33 kB | 41.11 kB |
| First-visit total | 535 kB | **154.8 kB — unchanged** |

**This does NOT speed up the first visit, by design.** The benefit is cache stability: previously every deploy invalidated the whole 155 kB even for a one-line change, because framework and app code shared a file. Now a returning visitor re-downloads only the ~41 kB app chunk — **roughly 73% less on repeat visits**, which matters because deploys will be frequent after handover.

**One vendor chunk deliberately, not several.** Splitting React, Router and Query apart risks module-initialisation order problems — React and its scheduler must not be separated — for negligible gain.

**Side effect:** Vite's "chunks larger than 500 kB" warning no longer fires, since no single chunk exceeds it. Useful in itself: a future genuine size problem won't be buried in a warning everyone has learned to ignore.

**Remaining size is almost entirely framework** — React, React Router, React Query, Sentry, Zod. Reducing it further would mean removing a dependency, not more splitting. Sentry is the largest candidate if the bundle ever needs to shrink again.

### 53. No seeded product could be edited 🔴 FIXED

- **Reported as:** editing a product's image threw *"Please enter a URL"* for `/media/product_page/balustrade-railing-horizontal-champagne.png`.
- **The actual scope was far wider than the message suggested.** The product catalogue was seeded with **root-relative paths** (`/media/...`), not Cloudinary URLs — those images ship with the site. Two independent layers rejected that:
  1. **Frontend:** the field was `<input type="url">`, and browsers reject anything without a scheme.
  2. **Backend:** `image_url: Joi.string().uri()` — `.uri()` requires a scheme too.
- **Consequence:** because the edit form always sends `image_url` along with everything else, **no seeded product could be saved at all** — not to change its price, name, finish or published state. The entire catalogue was read-only from the admin dashboard, and the error message pointed at Cloudinary, which was never involved.
- **Fix:** a shared `imageLocation` validator accepting **either** a full `http(s)://` URL **or** a root-relative path beginning with `/`, applied to all four schemas that carry an image (product create/update, gallery upload/update). The admin field is now `type="text"` with a label and hint describing both forms. Verified that `javascript:alert(1)`, bare `media/foo.png` and free text are still rejected — loosening a URL validator is an easy way to open an injection hole.
- **Left alone deliberately:** `AdminGalleryPage` keeps `type="url"` because gallery images really are Cloudinary uploads, and `SettingsPage` keeps it for the M-Pesa callback URL, which must be absolute. The backend now accepts both forms everywhere regardless.
- **Lesson:** the misleading label ("Or paste Cloudinary URL") hid the real model — products use bundled images, gallery uses Cloudinary. Naming a field after one implementation makes the other look like an error.

### 54. Dashboards on mobile — no way to log out 🔴 FIXED

- **Reported:** on a phone, the customer dashboard's profile details and **Log Out button were not visible at all**. Once signed in there was no way to sign out.
- **Root cause:** both dashboards render a separate mobile drawer (`lg:hidden`), and **that drawer contained only the logo, "Back to Site" and the nav links** — the user block and Log Out live in the *desktop* sidebar, which is `hidden lg:flex`. So below 1024px those controls did not exist in the DOM. **The admin dashboard had exactly the same defect.**
- **Second defect in the same drawer:** no `overflow-y-auto`. With eleven admin links plus the header, the lower entries were unreachable on a short screen — no scroll, no way to reach them.
- **Third, customer-side only:** `ClientLayout` used `flex min-h-screen` with a sidebar that grew with the page, so on a long orders list the user block and Log Out were pushed far below the fold even on desktop. `AdminLayout` had already been corrected (by the project owner) to `h-screen overflow-hidden` with a scrollable `<main>`; the same treatment is now applied to `ClientLayout`.
- **Fix, both layouts:** the mobile drawer is now `flex flex-col` with a fixed header, a **scrollable** nav (`flex-1 overflow-y-auto`) and a **pinned footer** carrying the user details and Log Out. Logging out also closes the drawer.
- **Note on breakpoints:** the drawer applies below `lg` (1024px), so portrait tablets get it too — appropriate, since a 768px-wide sidebar plus content is cramped. Landscape tablets at 1024px get the full desktop layout.
- **Why this mattered:** most customers will use phones. A dashboard you can sign into but not out of is a trust problem on a shared device, not just an inconvenience.

### 55. Mobile and tablet pass across both dashboards 🔴 FIXED

Most customers use phones; both dashboards were built desktop-first and had never been reviewed at that width. Verified page by page on a real handset.

**🔴 The root cause of most of it — one missing class.** The main content column in both layouts was `<div className="flex-1 flex flex-col">`. A flex item's `min-width` defaults to **`auto`**, so it cannot shrink below its widest child. One `<select>` was enough to push the whole column past the viewport, and because the shell is `overflow-hidden` the excess was **clipped, not scrollable** — cards were cut off at the right edge on every page. Adding **`min-w-0`** fixed all of them at once. The horizontal twin of the `min-h-0` needed for vertical scrolling. *I spent three rounds fixing individual components before spotting it; the giveaway was that the whole card was clipped, not just the control inside it.*

**Could not log out on a phone (#54, both dashboards).** The mobile drawer contained only the logo, "Back to Site" and nav links — the user block and Log Out live in the desktop sidebar, which is `hidden lg:flex`, so below 1024px they did not exist in the DOM. The drawer also had no `overflow-y-auto`, so with eleven admin links the lower ones were unreachable. Both drawers are now a column with a scrollable nav and a pinned footer.

**Pages were enormously long rather than overflowing.** Grids collapsed to a single full-width column on phones, so twelve analytics cards became twelve full-screen rows. Now paired two-up on phones: analytics stat cards, gallery tiles (admin and public), product cards. Card padding is `p-4` on phones and `p-6` from `sm` — a shared change benefiting all 28 files using `.card`.

**Filter tabs wrapped onto three rows** before any content was visible. Now a single horizontally scrollable strip on mobile via a shared `.filter-tabs` class, wrapping normally from `sm` up. Six pages.

**Ten items per page on phones, twenty from `sm`** (`usePageSize`), since each record is a full-width card on mobile. Resets to page 1 if the size flips on rotation.

**Products was a seven-column table** requiring sideways scrolling to reach Price, Status and the buttons, with names wrapping to three lines. Now cards below `sm`, table unchanged from `sm` up.

**Gallery tiles:** the "Published" badge shared the top-right corner with the action buttons (`z-20`) and was covered — it read "Publis…". Badge moved to top-left. Three stacked action buttons overflowed a tile whose image is ~96px tall, so delete hung past the edge — now horizontal on phones. **And the details overlay was `opacity-0 group-hover:opacity-100` — a phone has no hover, so project name, category and finish were NEVER visible on mobile.** Always shown below `sm`.

**Order Detail:** the progress stepper's labels were `whitespace-nowrap` in non-shrinking columns, so the fifth step was clipped to "In…"; labels now wrap within a capped column width. Installer name and phone were cut off because a `flex justify-between` row needs `min-w-0` to let its value shrink. The floating WhatsApp button covered the last card — the page now has bottom padding on mobile.

**Two functional bugs surfaced during the visual review:**

- **Admin Bookings read `data.data.total`** while the API returns `pagination.total`. The count showed 0, `totalPages` computed as 0, so `totalPages > 1` was never true and **the pagination controls never rendered** — every booking past the first page was unreachable. Same family as #26.
- **Login redirected to the previous role's page.** `location.state.from` was used unconditionally, but client routes are `allowedRoles ["client"]` and admin routes `["admin"]` with no overlap — so switching accounts **always** landed on 403. The session was valid; only the destination was wrong, which is why "Back to Home" then worked. Now `from` is honoured only when the role that just logged in can reach it. All eight role/origin combinations verified.

**Verified on device:** both dashboards, every admin page, the customer orders list and order detail, and the full M-Pesa payment flow including the failure state and retry.

**Deliberately left:** `AdminAccountsPage` tables scroll horizontally within their cards (accepted — admin-only, used rarely, though the name column scrolls out of view so you act on an unidentified row). Gallery images use `object-contain`, so portrait photos letterbox; switching to `object-cover` would fill the tile at the cost of cropping.

### 58. Public-facing pages — mobile pass ✅

Home, Products, Gallery, About, Contact, Book a Visit and Get Quote, checked on a handset and a laptop.

**🔴 The Get Quote button was invisible on phones.** On the product catalogue it was `opacity-0 group-hover:opacity-100` — the primary call to action, hidden from every touch user. It appeared in testing only because Android sometimes fires hover on tap, which is not something to rely on. Now always visible below `sm`, hover-revealed on desktop. **This was the last hover-only element in the app**; the codebase was swept to confirm.

**The catalogue is now image-led.** Two earlier attempts were wrong and are recorded because the reasoning matters:
1. *Two-up on phones* — copied from the gallery, but gallery tiles are only images while these cards carry a title, category, description, price and button. At ~165px wide the titles broke across four lines and "From KES 13,500/sqm" fragmented.
2. *Horizontal card with a 96px thumbnail* — compact and readable, but it shrank the photograph to make room for a description that already has a "Read More".

The owner's correction was the right one: **a catalogue sells on the photograph**. One card per row, a 256px-tall image (taller than desktop's), minimal caption, description hidden on mobile behind the existing "Read More".

**🔴 A regression I introduced and did not catch.** Hiding the description with `hidden sm:block … line-clamp-2` broke the clamp on **desktop**: `line-clamp` works by setting `display: -webkit-box`, and `sm:block` overrode it, so every description rendered in full and the cards became enormous. Fixed with `hidden sm:line-clamp-2`, where the clamp itself is the display utility. **No parse check or build can catch this** — only looking at the rendered page. It also broke a rule agreed one exchange earlier: state the desktop impact of every mobile change.

**The floating WhatsApp button covered form controls.** Fixed at `bottom-6 right-6`, it sat on top of the booking form's **Continue** button — the control that advances the booking. `PublicLayout` now has bottom padding on phones, as `ClientLayout` already did. Mid-scroll overlap remains, which is inherent to a floating button.

**Smaller fixes:** `replace("_", " ")` swaps only the FIRST underscore, so `stainless_steel_railings` displayed as "stainless steel_railings" — corrected in **nine places across five files**. The booking review showed "Sms" (raw value through `capitalize`); it now uses the same label the customer selected.

**Team photos added to About.** The `TEAM` array already declared `avatar` paths that the rendering ignored, so every member showed a generic silhouette. Photos now render with an `onError` fallback to that silhouette. **The supplied files were `.jpeg` while the code expected `.jpg`** — all four would have silently fallen back, looking deliberately placeholder-y rather than broken. Paths corrected and the convention documented in `public/images/team/README.md`. The circular crop is biased to 30% from the top, since a centred crop on a portrait photo lands on the chest.

**Confirmed working, unchanged:** the four-step booking flow including the calendar and slot picker, and the quote estimator's live calculation (3.00 m² × KES 22,000 × 1.35 = KES 89,100).

### 59. 🔴 A live database password was committed to GitHub — FIXED

- **Found during the security audit.** `backend/.env.backup` contained a **real PostgreSQL connection string with a genuine password**, tracked in git and pushed to `github.com/DerrickOmwanza/Theolan_WebApp`. Also committed: `backend/.env.render` (placeholders) and `frontend/.env.production`.
- **Root cause — the `.gitignore` pattern style.** It enumerated variants: `.env`, `.env.local`, `.env.*.local`, `*/.env`. None of those match `.env.backup` or `.env.render`. **Naming what to exclude means the next unusual filename slips through.** Now denies `.env*` and re-allows only `.env.example`.
- **Severity: low, by luck.** The credential belonged to the **old Render database**, deleted when the free tier expired (#30). No JWT secrets, M-Pesa keys, Africa's Talking key or SMTP password were in those files, and `ADMIN_SETUP_TOKEN` was a `YOUR_...` placeholder for a route that no longer exists.
- **Files untracked** with `git rm --cached`. **The password remains in git history** — removing it needs `filter-repo` and a force-push. Since the database is gone this is academic, but the rule stands: a leaked live credential must be **rotated**, not deleted.
- **`frontend/.env.production` deliberately kept tracked.** It holds only `VITE_API_BASE_URL`, which Vite compiles into the browser bundle and is public by definition, and **Vercel reads it at build time** — untracking it without first setting the variable in the Vercel dashboard would deploy a frontend with no API URL. Documented in `.gitignore`.

### 60. Security, DPA 2019 and SEO audit ✅

**Security — genuinely solid.** Helmet, CORS with an origin allowlist, global rate limiting plus a stricter auth limiter (20 per 15 min), bcrypt, Joi on every endpoint, Knex parameterising queries. All 14 `db.raw` calls checked: every one is static SQL with no interpolated input. No `dangerouslySetInnerHTML`. Uploads have a MIME allowlist and a 50MB cap. Stack traces are development-only.

*Three items noted, not fixed:* CSP is `undefined` in production (helmet's default applies — verify it does not block Google Fonts); phone numbers and email addresses appear in logs, which anyone with Render dashboard access can read, with no retention policy; and one log line can carry an OTP code (`SMS NOT sent…`, `{ phone, message }`) when Africa's Talking is unconfigured.

**DPA 2019 — where it already complied:** consent checkbox **unchecked by default** (genuine opt-in, the requirement most sites get wrong), Privacy Policy and Terms published and linked, HTTPS enforced, data minimised to what the service needs.

**No cookie banner is required — for now.** The app sets **no cookies** and loads **no third-party trackers**; tokens live in `localStorage`, which is strictly necessary. That position holds only while no analytics or advertising script exists. Adding one makes a banner mandatory. Recorded in the handover notes.

**Fixed: consent could not be withdrawn.** `notification_preference` was accepted by the API and returned by the profile endpoint, but **no UI exposed it** — the dormant-capability pattern again, for the seventh time. Now a control on the Profile page. It also had to be added to `profileSchema`, or zodResolver would have stripped it and the save would have silently done nothing — the #10/#40 failure, avoided by remembering it.

**Fixed: the rights had no procedure.** The Privacy Policy promises access, correction and deletion via email. Legally sufficient — the DPA requires the right be *exercisable*, not automated — but nothing told staff how to fulfil one, and **an unfulfilled request is the actual breach**. `HANDOVER_OPERATIONS.md` §8 now carries verified SQL for each, including an **anonymisation** approach for deletion rather than a hard `DELETE`: bookings, orders and payments reference the user, and Kenyan law requires financial records be kept 7 years. The replacement phone was checked against the table's `^\+254[0-9]{9}$` CHECK constraint so the procedure cannot fail when it is needed.

**SEO — the weakest area, now largely addressed.**

| Item | Before | After |
|---|---|---|
| Page titles | one title for all 7 pages | per-page via `useDocumentTitle` |
| Open Graph / Twitter | none — blank link previews | full set |
| `robots.txt` | absent | added, private areas disallowed |
| `sitemap.xml` | absent | 9 public URLs |
| `LocalBusiness` schema | absent | added — drives local search results |
| Canonical URL | absent | added |
| `<h1>` on About | missing | added |
| Brand name in `<title>` | **"Theolan Aluminium International Ltd"** | **"The Olan Alum-int Ltd"** |

**The brand name was wrong in four different ways** across 18 files — `The Olan Glass and Aluminium` (14×), `The Olan Glass`, `Theolan Aluminium`, `Theolan Aluminium International Ltd` — including the page title Google indexes, the SMS prefix customers receive, email templates, and the heading on both dashboards. Corrected everywhere to **The Olan Alum-int Ltd**; email addresses and internal package names deliberately untouched.

**A limitation that cannot be fixed with tags:** this is a client-rendered SPA. Google executes JavaScript and will read the per-page titles, but **WhatsApp, Facebook and LinkedIn do not** — they read only the static `index.html`. So every shared link shows the same generic preview regardless of the page. Fixing that properly requires SSR or prerendering. Given most Kenyan customers share links over WhatsApp, this is worth knowing before launch.

**And the largest SEO factor is not code at all:** the site runs on `b-app.vercel.app`. Until `olanallumint.co.ke` resolves there is no brand domain and no accumulated authority — every URL in the sitemap, canonical and Open Graph tags points at a domain that does not yet answer.

---

## ✅ Resolved / confirmed fine — no action needed

| Item | Phase | Resolution |
|---|---|---|
| Migrations table query used wrong column name | 0 | Fixed query (Knex uses `id`/`batch`, not `version`) |
| Time slots count (913) looked low vs. "~2,520" estimate | 0 | Original estimate was wrong; 913 available + 2 booked across 61 days is correct |
| Duplicate phone/email signup error reported as generic | 1.1 | Trace was wrong — actual response already returns "Phone number already registered". No fix made. |

---

## 📋 Queued work

### Email fallback for password reset — implementation spec

**Step 1 — Investigate before building:**

```
I want to add an email fallback to the password reset flow, which is currently SMS-only. Before writing any code:
1. Confirm emailService.js is fully configured and working — check if SENDGRID_API_KEY and related env vars are actually set in the Render environment (check via code/config reference, not just .env.example), and whether any other flow in the app currently sends real emails successfully.
2. Check whether the `users` table's `email` column is reliably populated — recall the signup form treats email as optional. Query the DB and tell me what percentage of existing users have an email on file.
3. Propose (don't build yet) how this should work: should email be an alternative to SMS (user picks a channel), a fallback only when phone/SMS fails, or sent alongside SMS every time? Give me the tradeoffs of each before I decide.
Report back, then wait for my decision on the approach before writing any code.
```

**Step 2 (after decision):** fill in a concrete build spec from the findings — don't let it start coding from the investigation prompt alone.

**Open question:** reuse the OTP flow (email an OTP) or a token-based reset link? OTP keeps UX consistent; a link is more standard for email but a bigger lift. Lean OTP unless the investigation surfaces a reason not to.

### Other open items

- **Branded Africa's Talking sender ID** (#34) — deferred by decision, but this is the real fix for Safaricom SMS. Until it's done, SMS-only users on Safaricom are locked out.
- ~~**Admin Gallery pagination**~~ — ✅ closed. Built with windowed page numbers; fixed three bugs on the way (dead v5 `invalidateQueries` form, category tabs derived from the current page only, `replace("_"," ")` replacing just the first underscore). A first attempt shipped a page-navigation bug — `keepPreviousData: true` is v5 syntax that is silently ignored, so `data` went undefined mid-fetch and a clamp effect bounced every page change back to page 1. Fixed with `placeholderData: keepPreviousData` plus a guard on the clamp.
- **Shower cubicles** — mentioned twice in the client's intake form, no product/category exists.
- **M-Pesa fully untestable** without real Daraja credentials (user hasn't signed up).
- ~~**Gallery photo DB rows missing**~~ — ✅ resolved. All photos re-added manually through the admin panel after #38 unblocked uploads. **Back this table up** (`SELECT * FROM gallery_photos ORDER BY created_at` → export CSV to the repo); it has now been lost once and re-entering ~67 photos by hand should not have to happen twice.
- ~~**Audit the order and booking update schemas**~~ — ✅ done, clean. See #43; the sweep instead surfaced three *unreachable* backend features, now wired up.
- **No UI creates orders** (#45) — needs a product decision.
- **`contact_method` offered but not honoured** (#45).
- **`smsService` reports success for unsent messages** (#45).
- ~~**Manual constraint drift**~~ — ✅ closed by #36, which also caught three live bugs this drift had caused.
- **`olanallumint.co.ke` does not serve the site** — DNS/domain config unresolved.
- **Brand colour mismatch** — client requested cream/brown/black; live site uses charcoal/gold/cobalt/silver. User explicitly chose to leave this alone.
- **Stale schema file** — `scripts/002_create_products_and_bookings_tables.js` holds a third, outdated version of the category/service enums. Not active, harmless, confusing if stumbled upon.

---

## Phase completion tracker

| Phase | Status |
|---|---|
| 0 — Environment | ✅ Closed (dashboard env var check still pending, non-blocking) |
| 1.1 Signup | ✅ Pass |
| 1.2 OTP Verification | ✅ Pass |
| 1.3 Login | ✅ Pass |
| 1.4 Forgot/Reset Password | ✅ Pass |
| 1.5 Session handling | ✅ Pass |
| **Phase 1 — Auth** | **✅ CLOSED — 5/5 pass, 0 fixes needed** |
| 2 — Public pages | ✅ Audited — 2 issues found & fixed. Gallery, About, Privacy, Terms pass. |
| 3 — Quote calculator | ✅ Audited — 3 pricing/UX issues found & fixed |
| 4 — Booking flow | ✅ Audited — 7/8 pass, race condition fixed |
| 5 — Orders | ✅ Audited — 4/4 pass. State machine enforcement is application-level (VALID_TRANSITIONS + admin-only auth), not DB-level — this corrects the original technical report. |
| 6 — M-Pesa Payments | ✅ Diagnosed — environment/credentials issue, not a code bug. Dev mode resolves pending payments to "cancelled" after 5 min. Deferred. |
| 7 — Account/Profile | ✅ Audited — 2 of 3 broken, both fixed |
| 8 — Admin pages | ✅ Audited — 6/8 pass, both issues fixed. No new fake-success instances found. |
| **FULL AUDIT** | **✅ COMPLETE — all 8 phases done** |

---

### 61. Security headers, and OTP codes written to the logs 🔴 FIXED

Two items from the audit in #60, both closed here. Neither depended on the
client, which is why they were done first.

**A — the frontend shipped with no security headers at all.**

`frontend/vercel.json` contained only the SPA rewrite. No `X-Frame-Options`, no
CSP, nothing. The attack that made this worth ten minutes: any site could load
the admin dashboard in a hidden iframe and overlay it, so an admin who thought
they were clicking a button on someone else's page was clicking *ours* — with
their session attached. Six headers added; `frame-ancestors 'none'` and
`X-Frame-Options: DENY` are the ones that close it.

Three parts of the CSP are deliberately loose, and `frontend/SECURITY_HEADERS.md`
explains why so nobody "hardens" them and breaks the app:

- `style-src 'unsafe-inline'` — the technician colour swatches and the team
  photo crop are inline `style` attributes. Removing it blanks them.
- `img-src https:` — product images use local `/media` paths and admins paste
  arbitrary Cloudinary URLs.
- `connect-src https:` — so moving the backend off Render doesn't white-screen
  the whole app until someone remembers to edit a header.

Also confirmed the backend never serves HTML (`express.static` count: 0), which
makes the "helmet CSP might block Google Fonts" worry from #60 moot.

**B — a live OTP code was being printed to the logs.**

`authService.js` logged `{ phone, code, purpose }`, and `smsService.js` logged
the whole message body — which *is* the OTP for verification texts. Both land in
Render's logs, which anyone with dashboard access can read, are retained outside
our control, and are exactly the "appropriate technical measures" the Data
Protection Act expects us to have. An OTP in a log is a credential in a log.
Alongside those, 18 further lines wrote full phone numbers or email addresses.

Fixed with `backend/src/utils/redact.js` — `maskPhone` (`+254***678`) and
`maskEmail` (`j***@gmail.com`) — applied to 26 log calls across `authService`,
`smsService`, `emailService` and `userModel`. The OTP `code` is not masked, it is
**removed**: there is no version of a logged credential that is fine.

Masking rather than deleting, because logs still have to be usable. The last
three digits let you recognise a number you already have in front of you, the
email domain still distinguishes "one address bouncing" from "a whole domain
bouncing", and `userId` — already logged beside most of these — remains the
identifier for actual support work. **Rule: log an ID, not an identity.**

`errorHandler.js` was checked and needed no change: its `logMeta` is method,
path, status, errorCode and `userId`, and it never logs `req.body`.

**Verification.** Grep proved zero remaining raw `phone` / `to` / `message` in
log metadata, zero `code` in any log call, and that every file using a mask
imports it. `node --check` passed on all five files. The before/after payloads
were then printed side by side and asserted against the OTP and the full
identifiers — the check is that the *new* payload contains neither.

**Worth knowing:** importing `middlewares/logger.js` hangs in a sandbox with no
writable log path. That is pre-existing and unrelated — it happens with the file
untouched — but it means backend modules cannot be smoke-tested by importing
them there. Test the pure helpers directly instead, as was done here.

---

### 62. Password fields had no way to see what you typed 🔴 FIXED

Raised by the user before the end-to-end customer run: every password field was
masked with no reveal option, so a customer had no way to confirm what they had
entered. Worst at signup, where the rule is "min 8 chars, uppercase, lowercase,
digit" and the field is immediately followed by a *confirm* field — on a phone
keyboard that is two blind attempts at a string you cannot check, and a typo
there becomes a locked-out customer and a phone call to the client.

**11 password fields across 6 files**, so this was done as one shared
`components/PasswordInput.jsx` rather than 11 hand-rolled toggles — login,
signup, reset, admin activation, profile and security all now use it.

Four details in that component are load-bearing, each with a real failure:

1. **`type="button"` on the toggle.** A `<button>` inside a `<form>` defaults to
   `type="submit"`. Without this, clicking the eye on the login page *submits the
   login form* instead of revealing the password.
2. **`forwardRef`.** `register("password")` returns a `ref`, and React Hook Form
   needs it on the real `<input>`. A plain function component swallows it and
   validation silently stops working — the 200-that-does-nothing pattern again.
3. **`pr-12` on the input.** Reserves space for the icon. Without it the typed
   text runs underneath the button and the end of a long password is unreadable,
   which defeats the whole feature.
4. **`autoComplete` set per use.** `current-password` on login and on the
   "confirm it's you" fields, `new-password` on signup, reset and activation, so
   password managers offer the right thing rather than autofilling the old
   password into a new-password box.

Visibility always starts closed and is never persisted.

**Verification.** Grep confirmed zero `type="password"` left outside the
component, all 6 import paths resolve on disk, and 11 usages exist. Babel parsed
all 7 touched files — the import was inserted programmatically, which is exactly
how ProductsPage was broken once before (#36-era), so parsing was not optional.
Every Tailwind colour used was checked against `tailwind.config.js`: an
undefined colour is not a build error, it silently emits nothing, so the build
would not have caught `silver-500` had it not existed. It does, as do
`warmwhite`, `cobalt` and `charcoal-700`.

**`npm run build` passed** — 539 modules transformed, 10.33 s, no warnings. Run
on Windows by the user, because the sandbox has Windows `node_modules` (rollup's
Linux binary missing) and the npm registry is blocked there, so a Babel parse
was all that could be done in-session. Route chunking from #52 survived intact:
admin pages still split out, `index` 182.95 kB and `vendor` 357.69 kB.

**Note for future sessions:** the frontend build cannot be run from the Linux
sandbox against the mounted Windows `node_modules`. Verify with Babel parse
there, then ask the user to run the build on Windows. Do not report a frontend
change as verified on a parse alone.

---

### 63. Login threw customers away from the quote and booking they were mid-way through 🔴 FIXED

Found while writing the end-to-end customer script (#64), by tracing what a
logged-out customer actually experiences when they click "Request Quote".

Three different conventions existed for telling the login page where to return
the customer, and **it understood only one of them**:

| Caller | Sent | Result |
|---|---|---|
| `ProtectedRoute` | `state={{ from: location }}` — object | ✅ worked |
| `QuotePage` | `state={{ from: '/quote' }}` — **string** | ❌ `.pathname` of a string is `undefined`, silently dropped |
| `BookingPage` | `"?redirect=/booking"` — **query param** | ❌ LoginPage never read `searchParams` at all |

So a customer who filled in the entire quote form, hit "Request Quote", and was
asked to log in was returned to **their dashboard** — with the quote gone. Same
for booking. These are the two highest-intent paths in the application, and both
silently discarded the customer at the exact moment they were converting.

Nothing errored. Everything returned success. This is the same shape as the
seven earlier findings: infrastructure fully built, final wiring absent.

**Fixed** by making `LoginPage` accept all three shapes, and converging
`QuotePage` and `BookingPage` on the canonical object form so the conventions
stop drifting.

**Security note:** honouring `?redirect=` makes the destination
attacker-controllable — `/auth/login?redirect=//evil.com` would bounce a
*freshly authenticated* customer off-site. The value is therefore accepted only
if it is an internal path: starts with `/`, and not `//` (protocol-relative).
Verified against `//evil.com`, `https://evil.com` and `javascript:alert(1)`,
all rejected; `/quote` and `/booking` allowed. The existing role check still
runs afterwards, so `/admin/...` is still refused for a client.

**Still open, deliberately not fixed here:**

1. **A first-time customer still loses the destination.** quote → login →
   *Sign up* → OTP → login drops it at three hops (the signup link carries no
   state, signup passes only `{ phone }` to the OTP page, and the OTP page
   navigates to login with none). Threading it through an OTP round-trip is a
   riskier change than the one above and was not worth doing the day before an
   end-to-end run.
2. **The form contents are lost either way.** The fix restores the *route*, not
   the answers — the customer lands on an empty quote form. Persisting a quote
   draft is the real solution and is a product decision, not a defect.

**Verification.** Babel parse on all three files; the internal-path guard was
tested against the hostile inputs listed above. `npm run build` still to be run
on Windows.

---

### 64. Customer journey test script written ✅

`Docs/CUSTOMER_JOURNEY_TEST.md` — signup through deposit payment, as a customer.

Written so that **the expected result is stated before each action**, because
that habit is what caught most of the real bugs in this log; several failures
returned HTTP 200 while doing nothing, and only a stated expectation exposed
them. It also lists the four things that look broken but are not (Safaricom SMS,
`brevosend.com` sender, sandbox M-Pesa self-reversal, Render cold start) so time
is not wasted chasing them, and flags the one step that is **blocked until an
admin sets the official price** — without which the missing pay button reads as
a bug.

Targets specific known regressions rather than generic clicking: the +3 hour
booking-time shift (#44), the 5-second M-Pesa give-up (#57), pagination bouncing
to page 1 (#26/#44), hover-only gallery text (#55), the `stripUnknown` silent
discard (#10/#40), and the quote redirect from #63.

---

### 65. Deposits could be owed but not payable — paybill instructions added ✅

The business registered Co-op Bank's MCollection service, which lets M-Pesa
payments settle into the company bank account. That makes deposits collectable
*now*, without waiting on Safaricom Daraja go-live.

**What I got wrong first.** I told the user a new `'paybill'` payment method and
a migration would be needed. It is not, and migration 17 had already said so:
"Paybill needs no new value: it runs on the same M-Pesa rail." Checking the
schema confirmed the distinction I was worried about already exists — a
manually-recorded payment leaves `mpesa_checkout_request_id` NULL, whereas an
STK-push payment populates it, so Safaricom-confirmed money is already
distinguishable from admin-asserted money. `paymentController` had also long
permitted `'mpesa'` for manual recording, with a comment anticipating this exact
case, and the admin dropdown already read "M-Pesa / Paybill".

**So the backend and admin needed no changes at all.** The one real gap was on
the customer's side: an order could reach "deposit due" with nothing anywhere
telling the customer how to pay it.

**Built:** `components/PaybillInstructions.jsx` on the order page — business
number, account number and the exact amount due, each copyable, with the M-Pesa
menu steps.

Two details that matter more than they look:

1. **The numbers are configuration, not constants** (`config/payment.js`,
   `VITE_PAYBILL_NUMBER` / `VITE_PAYBILL_ACCOUNT`). This is the one place in the
   app where a typo costs real, unrecoverable money. Which paybill pairs with
   the code the bank issued is **not yet confirmed** — 400200 expects a 14-digit
   account number starting 011, while 400222 expects the short MCollection
   business code, and the registration email quoted a 7-digit code, which fits
   400222. Rather than guess, the panel **renders nothing until both values are
   set**, and half-configured counts as unconfigured: a paybill number without
   an account number pays into the bank's suspense account, which is harder to
   recover than a payment never made.
2. **The account number identifies the business, not the order.** Every customer
   pays to the same one, so without a reference staff cannot tell which order a
   payment belongs to. The panel therefore instructs the customer to send their
   M-Pesa confirmation quoting the order reference. This is what makes the money
   *reconcilable* rather than merely received.

**Caught during the work:** `depositOutstanding` was used in the page body but
defined inside `PaymentModal`, a different component — a `ReferenceError` on
every order page with a balance. Recomputed in the page scope, mirroring the
modal so the instructions and the in-app flow can never quote different figures.

**Verification.** Babel parse on all three files; the configured/unconfigured
matrix was tested against both-set, each-missing, undefined, the literal string
`"undefined"`, and whitespace-padded values. `npm run build` still to be run on
Windows.

**To go live:** set the two variables in Vercel and redeploy. No code change.

---

### 66. 🔴 Payment module could double-credit and lose money under concurrency — FIXED

The user's judgement that the payment module is the one that must be right was
correct, and an audit of it found three integrity defects. None would ever have
appeared in single-user testing; all three need two things happening at once,
which is precisely the condition real customers create.

The design around them was already good — three independent confirmation routes
(callback, browser poll, reconciliation sweep), one shared `applyPaymentToOrder`,
one shared `derivePaymentStatus`. The defects were in *how* those good ideas were
implemented.

**1. Double-credit (customer's money).** Each confirmation route guarded with
`if (payment.status === 'pending')` and then acted. That is a check-then-act
race. The browser polls every 3 seconds for 90 seconds and Safaricom's callback
typically lands inside that window, so both could read `'pending'`, both pass
the guard, and both credit the order — halving the customer's apparent balance
for money they paid once. This was the most likely of the three to occur.

*Fixed* with `PaymentModel.markSuccessIfPending` — the condition moved into the
WHERE clause, making the database the arbiter. Exactly one caller can transition
pending → success; the losers get zero rows and must not apply anything. All
three routes now claim-then-apply and log when they lose the race.

**2. Lost update (the business's money).** `applyPaymentToOrder` read
`paid_amount_kes`, added the amount in JavaScript and wrote it back. Two
payments applied concurrently both read the same starting figure and the second
overwrote the first — the customer paid twice, the business recorded once, and
nothing anywhere would have revealed it.

*Fixed* by wrapping the whole operation in a transaction that takes the order
row with `SELECT ... FOR UPDATE` first, so a second application waits and reads
what the first wrote.

**3. No transactions at all** — `db.transaction` appeared zero times in
`paymentService.js`. The order update and the timeline event that explains it
could diverge. Both now commit together or not at all. The customer
notification is deliberately left OUTSIDE the transaction: it must not hold a
row lock open across a network call, and must never fire for work that then
rolls back.

**`reversePayment` was given the same lock.** It recomputes from the sum of
successful payments (a better pattern than subtracting) but took no lock, so a
reversal and an incoming payment could interleave and overwrite each other.
Both writers now serialise on the same row — hard rule #10 in practice.

**Verification.** A forced-interleaving simulation reproduced both races and
then showed them fixed: double-credit 80,000 → 40,000, lost update 25,000 →
65,000. ESLint `no-undef` across the touched files caught a real
`ReferenceError` I had introduced — `paymentStatus` left scoped inside the
reversal transaction but used in the response and the log. `node --check` does
not catch that class of bug; scope analysis does.

`backend/scripts/verify-payment-concurrency.js` proves the same guarantees
against a real PostgreSQL, which matters because **`forUpdate()` silently does
nothing outside a transaction** — a failure invisible except under real
concurrency. It refuses to run without `ALLOW_CONCURRENCY_TEST=yes` and refuses
any `DATABASE_URL` containing "prod"; both guards were tested.

**Not run here:** no PostgreSQL, Docker or npm registry access in the sandbox,
and a concurrency test that writes payment rows must never be pointed at the
live database.

**Manual payment methods were kept** (bank transfer, cheque, cash). The user's
instruction was to focus on M-Pesa, not to delete these. Manual recording is not
a competing rail — it is the safety net for M-Pesa itself: audit #48 records
that a lost callback once meant money debited with no record, and Kenyan
customers routinely pay a paybill directly rather than through an in-app button.

---

### 67. M-Pesa go-live checklist for the client ✅

`Docs/MPESA_GO_LIVE_CHECKLIST.md` — the exact five values needed, where each is
found, and how to send them.

Three things it makes unambiguous, each because getting them wrong costs weeks:

- **Paybill, not Till.** Not a preference: a Till has no account-number field,
  so payments cannot be matched to orders, and the app already sends
  `CustomerPayBillOnline` with `PartyB` = shortcode. A Till would need a code
  change to get a worse result.
- **Getting the Paybill is not the last step.** A Daraja app must be created and
  taken live and linked to it. Clients routinely stop at the Paybill and cannot
  understand why the prompt does not work.
- **The credentials must not come by WhatsApp.** Consumer key, secret and
  passkey let anyone initiate payment requests in the business's name. If they
  are ever sent through a chat app they should be regenerated. The passkey is
  shown once on approval and is the one people lose.

---

### 68. Analytics was not dormant — it was measuring the wrong thing 🔴 FIXED

The client asked for the analytics page to "work" rather than sit dormant.
Tracing it end to end found the opposite of the expected problem: routes match
(`/api/v1/admin/analytics/*`), all 12 model methods exist, the controller is
complete, and the page already renders live API data. **Nothing was unwired.**
The cards read KES 0 because the database holds little real activity yet.

The actual defect was worse than a blank page.

**1. "Total Revenue" was not revenue.** It summed `total_price_kes` across all
non-cancelled orders — the value of orders PLACED. Under the client's model
(40% deposit, balance in stages) most live orders are part paid, so the figure
counted money that had not arrived. An owner reading "KES 2,000,000 revenue"
with KES 800,000 actually received would plan against money that does not
exist. This page is explicitly for running the business, so a confidently wrong
number is more damaging than an empty one.

*Fixed:* revenue now sums successful `payments`. Reversed payments drop out
automatically because their status is no longer 'success'. Two honest companions
were added rather than folding everything into one number — **Still Owed** and
**Order Book** — so the order book can never be mistaken for income.

**2. The monthly trend attributed revenue to the wrong month.** It grouped order
totals by `orders.created_at`, so an order raised in January and paid in March
counted entirely in January. Now grouped on `payments.paid_at`, falling back to
`created_at` for historic rows so nothing disappears.

**3. Added, for the client's stated goals:**
- **Top customers by spend** — ranked on money actually PAID, because a reward
  based on orders placed would benefit someone who ordered and never paid.
  This is the data behind "award or gift customers based on their performance".
- **Most requested products** — joined via `orders.product_id`, falling back to
  'Other / custom' so older rows still count. This is "customer preferences"
  derived from what customers actually bought.
- **Honest empty states.** A blank panel reads as broken; "No orders recorded
  yet" reads as working-and-waiting. The wall of KES 0 gave no way to tell
  which it was.

**Behavioural tracking was deliberately NOT built.** The client's phrasing
("pick up data from the user across the entire site") suggests page-view and
browsing tracking. The user chose business-data-only, which is the right call:
recording what individuals browse is new personal data under the Data
Protection Act 2019 and would require a lawful basis, a privacy-policy update
and a consent mechanism — undoing part of the compliance work in #60. Every
metric here comes from data the business already holds for the purpose of
fulfilling orders, so the DPA position is unchanged.

**Verification caught a real bug.** Generating the SQL through knex without a
database connection revealed that
`.sum(db.raw('total_price_kes - COALESCE(...) as total'))` emits
`sum(... as total)` — the alias INSIDE the aggregate, which is a Postgres syntax
error. That would have 500'd the entire revenue endpoint, taking the page from
empty to broken. Rewritten as `select` + `raw` so the alias lands outside.
Every column referenced was checked against the migrations (`users.deleted_at`
and `users.role` live in `create_auth_tables`, not a `create_users` file).
ESLint `no-undef` clean; Babel parse clean.

**Still true:** the page will show zeros until there are real orders and
payments. That is correct behaviour, and the empty states now say so.

---

### 69. Three bugs found by the mobile end-to-end run 🔴 FIXED

All three were found by testing on a real phone against real data, and none
would have surfaced any other way. Notably, **my diagnosis in #68 was wrong** —
I concluded the analytics page read zero because the database was nearly empty.
It was not. A real booking, a real order and a real KES 12 payment all existed
while the page insisted there were none.

**A. Analytics unwrapped the API response one level short.**

The axios interceptor returns `response` untouched and the API wraps every
payload as `{ success, data }`, so metrics live at `response.data.data` — the
convention every other page follows (`data?.data?.data` in `OrdersPage`,
`OrderDetailPage`, `AdminOrdersPage`). `AnalyticsPage` used `revenueData?.data`,
which is the envelope, so every field was `undefined` and the `|| 0` fallbacks
rendered a full page of zeros **regardless of what was in the database**.

This is the most dangerous shape of bug in this codebase: it is indistinguishable
from "no data yet". It defeated me in #68 precisely because zeros are a
*plausible* correct answer for a new business. The giveaway, which the user's
testing supplied, was that metrics I had never touched — Total Bookings — were
also zero while a booking demonstrably existed.

**B. Admin order status filter returned "No orders found" for every status.**

`orders` and `technicians` BOTH have a `status` column. When `adminFindAll`
gained its technicians join (installation scheduling, #50), the existing
unqualified `.where({ status })` became `WHERE "status" = ?` across a joined
query — "column reference status is ambiguous". Postgres rejected it, the
endpoint 500'd, and the frontend's `data?.data?.data || []` fell back to an
empty array, so the UI politely reported no orders. "All" kept working because
it applies no filter, which made it look like a display quirk rather than a
500.

Fixed by qualifying as `orders.status`, in both the data and count queries.
`bookingModel` was audited for the same defect and is already correct
(`bookings.status`); `findByClient` has no joins and is safe.

**C. 403 from the mobile menu's Account button.**

`/account/profile` is `allowedRoles: ["client"]`, and admins have their own copy
at `/admin/account/profile` — App.jsx even carries the comment "Without these,
an admin hitting /account/profile is bounced to /403". The mobile menu's
Dashboard link was made role-aware; the **Account** link directly beneath it was
not, so every admin who tapped it was refused.

Also made `/403` recoverable. It offered only "Back to Home", which strands a
signed-in user: pressing browser-back returns to the page that just refused
them, which is why this read as an inescapable loop in testing. It now offers a
role-aware "Go to my dashboard".

**Lesson recorded:** an empty UI state and a failed request look identical when
the fallback is `|| 0` or `|| []`. Both bugs A and B hid behind exactly that.
Where a fallback masks an error, the page should distinguish "no data" from
"could not load" — the empty states added in #68 were a step toward this but
they sit on the same silent fallback and so reported "no orders yet" for a
request that had actually failed.

---

### 70. 🔴 `product_id` was silently discarded on every order — hard rule #7, third occurrence — FIXED

Confirmed by the working analytics page: "Most Requested Products" reported
**every** order as "Other / custom · Uncategorised", while "Revenue by Product
Category" happily showed windows and partitions. Two panels reading the same
orders disagreed, which is what exposed it.

`orders.product_id` was NULL on every row. The chain was broken in **three**
places at once:

1. `QuotePage.buildOrderPayload()` never included `product_id`, though the
   calculator holds it in `form.product_id`
2. `createOrderSchema` omitted it, so `stripUnknown: true` deleted it from any
   request that did send it
3. `orderService.createOrder` never destructured or persisted it

The column and its index have existed since migration 10. So the schema was
ready, the frontend knew the answer, and the value was thrown away at the API
boundary — HTTP 200, data discarded.

**This is hard rule #7 for the third time** (profile updates #10, gallery edits
#40, now order creation). The rule as written says "a form must never send
fields its Joi schema omits". This occurrence inverts it: the form *should* have
sent a field and the schema *should* have accepted it. Worth restating as: when
a column exists, something must be proven to write it — an unwritten column is
indistinguishable from a missing feature, and here it quietly defeated the
client's entire reason for wanting analytics.

**Also fixed: "Revenue by Product Category" was not revenue.** It totalled
KES 75,080 directly beneath a "Revenue Received" card reading KES 62. Two
defects:
- it summed `total_price_kes` (order value) under a heading saying Revenue —
  the same error corrected in #68 for the headline figure
- it had **no cancelled-order filter**, so ~KES 45,000 of cancelled work counted
  as income, which is why it exceeded even the order book

Now sums successful payments, excludes cancelled, and derives category from
`products.category` where available with the text-matching fallback retained for
historic rows.

**Historic rows are not stranded.** Both category and product name fall back to
parsing `product_summary` (whose first comma-separated segment is the product
name, by the calculator's own construction), so the 3 existing orders will
classify properly rather than waiting for new data.

**Verification.** All four raw SQL blocks structurally checked (balanced parens,
aggregate + GROUP BY present); `node --check` on all three backend files; Babel
parse on QuotePage; and the product_id chain confirmed present at all three
layers — frontend send, schema accept, service persist. The earlier fix would
have been half-done had only the backend been changed, since the frontend was
never sending it either.

---

### 71. Migrations restructured; separated from `npm start` / server.js 🟡 (BL-05 — partial, blocked on plan)

- **The problem, long-standing:** `backend/package.json`'s `start` script was
  `node scripts/run-migrations.js && node src/server.js`, and `start.sh` and the
  `Dockerfile` CMD each ran `migrate:latest` before the server too — three
  overlapping copies. A broken migration crash-looped the backend (took prod
  down once, #15), and the risk grows every time a migration is added.
- **What was done:**
  - `npm start` is now just `node src/server.js`. `server.js` never touches
    migrations (confirmed by grep — no `migrate` anywhere in `src/`).
  - One migration entry point: `npm run migrate:deploy` →
    `scripts/run-migrations.js` (exits non-zero on failure).
  - `Dockerfile` CMD: `sh -c "node scripts/run-migrations.js && node src/server.js"`
    — migration as an explicit first clause, cleaner than the old raw
    `migrate:latest`.
  - `start.sh` reduced to a labelled local helper.
- **What could NOT be done — and why it's only partial.** A clean fix needs
  migrations in a *separate deploy phase* that fails the deploy without touching
  the live service. On Render that is the **Pre-Deploy Command** — but it is
  **paid-instance only** (confirmed in the dashboard: "available for paid
  instances only"). Docker services have no free Build Command either. So on the
  current **free Docker** service, migrations still run at container start.
- **What protects prod now:** `run-migrations.js` exits non-zero → server never
  starts → new container fails `/health` → Render's zero-downtime deploy keeps
  the **previous** container live and fails the new deploy.
- **The remaining hole:** a free service spins down after ~15 min idle. A broken
  migration deploying while the service is **cold** has no warm container to fall
  back to → cold start crash-loops on the migration → outage. This is precisely
  the #15 scenario. **Mitigation for now:** warm `/health` before deploying a
  migration and watch the deploy log (documented in `HANDOVER_OPERATIONS.md` §9).
- **The real fix (either):**
  - **BL-04** — paid Render instance: removes spin-down *and* unlocks the
    Pre-Deploy Command.
  - **BL-30** — switch backend to a native Node service (has a free Build
    Command). Cost: new service URL → update `VITE_API_BASE_URL`, `CORS_ORIGIN`,
    M-Pesa callback URL.
- **Safe to ship now:** DB is at 19/19, nothing pending, so the immediate deploy
  applies nothing. But **before BL-11** the migration path must be exercised on a
  warm service with the log watched.
- **Verification:** `node --check` on `run-migrations.js` + `server.js`; no
  `migrate` refs in `src/`; backend lint clean (pre-existing `setSentryUser`
  unused warning only).

---

### 72. Booking double-book backstop restored as a migration ✅ DEPLOYED & VERIFIED (BL-11)

- **Confirmed missing in production.** `pg_indexes` on the live Neon database
  showed no `idx_bookings_unique_scheduled_active`. The partial unique index
  from #9 — the only thing that makes the booking conflict check race-safe —
  was created by hand on the old Render DB and lost in the Neon move. Fifth
  instance of the hand-applied-schema pattern (#18, #37, #38, and the constraint
  audit in #36).
- **Until this, a TOCTOU race could double-book a site visit.**
  `BookingModel.findConflict()` runs a `SELECT ... WHERE scheduled_at = ? AND
  status <> 'cancelled'` and then the caller inserts — two requests for the last
  slot can both pass and both insert.
- **Fix:** migration `20240101000020_add_booking_unique_slot_index.js` —
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_unique_scheduled_active ON
  bookings (scheduled_at) WHERE status <> 'cancelled'`. The predicate matches
  `findConflict`'s `.whereNot('status', 'cancelled')` exactly, so a cancelled
  booking frees its slot and scheduled / completed / no_show hold it.
- **Pre-flighted against production before shipping:** grouped non-cancelled
  bookings by `scheduled_at` — zero groups of >1, so the index builds cleanly
  (15 rows total, 7 active). If a future environment has a violation the CREATE
  fails loudly rather than silently picking a winner. Idempotent via
  `IF NOT EXISTS`; plain build (safe in knex's migration transaction).
- **Deployed under the BL-05 interim procedure:** warmed `/health` (200,
  `database: healthy`, ~88 s uptime) before pushing `ee87226`; watched the
  redeploy.
- **Verified after deploy (against the live Neon DB):**
  - `knex_migrations` latest row is `20240101000020_add_booking_unique_slot_index.js`.
  - `pg_indexes` shows exactly:
    `CREATE UNIQUE INDEX idx_bookings_unique_scheduled_active ON public.bookings
    USING btree (scheduled_at) WHERE ((status)::text <> 'cancelled'::text)`.
  - `/health` back up on the new container, `database: healthy`.
  - The "insert a duplicate and watch it bounce" step from #9 was **not** re-run
    here — it would write a junk row into the production `bookings` table, and
    `pg_indexes` confirming a `UNIQUE` index with the right predicate is
    conclusive on its own (a UNIQUE index enforces uniqueness by definition; the
    #9 test only existed because that index was applied through an unreliable
    manual path). Left as a check to run on a Neon branch or staging if ever in
    doubt.
- **Also confirms BL-05's container-CMD migration path works end to end:** the
  new container ran `run-migrations.js`, applied migration 20, then started the
  server — first real migration through that path.

---

### 73. Public catalogue & gallery GETs made cacheable; `no-store` scoped (✅ BL-08)

- **Before:** `server.js` set `Cache-Control: no-cache, no-store, must-revalidate`
  on **every** `/api/` response, plus ETags disabled globally. Added long ago to
  kill a bug where axios returned an *empty body* on a `304` revalidation. Blunt:
  the public product catalogue and gallery — read-only, identical for every
  visitor, changed only by an occasional admin edit — hit the (sleepy, single,
  free) backend and the database on every single page view and every pagination
  click.
- **Change:** `src/middlewares/cache.js` —
  - `noStore` — the unchanged default, now applied via
    `app.use('/api/', noStore)`.
  - `publicShortCache` — opts a route into `Cache-Control: public, max-age=60`,
    applied to `GET /api/v1/products` and `GET /api/v1/products/gallery` only.
- **Why it can't bring the 304 bug back:** `max-age` with **no** revalidation
  directive and **no** ETag (ETags stay globally off). When the 60 s entry
  expires the browser issues a plain GET, never a conditional one — there is no
  `304` code path. And the header is only set on a **2xx** response (the wrapper
  checks `res.statusCode`), so a transient 4xx/5xx is never cached — the
  `no-store` default stands for those.
- **Scope kept deliberately tight:** only the two genuinely-public, rarely-
  changing GETs. Auth, orders, bookings, payments, admin and quote all keep
  `no-store`. Booking `available-slots` left alone — it changes as people book.
- **Payoff now vs later:** on the current free single instance the gain is
  browser-side only (repeat views, fast pagination, opening/closing the gallery
  lightbox which fetches `?limit=1000`). It compounds once a CDN or Redis sits in
  front (BL-04 / BL-07) — `public` responses become shareable across users.
- **Trade-off:** an admin catalogue edit can take up to 60 s to show on the
  public page. Documented in the middleware. A hard refresh bypasses it.
- **Verification:** `tests/cache.test.js` (5 cases: no-store default; public
  header on 2xx; *not* cached on 500 with the upstream default intact; override
  ordering; body still returned) — all pass. `node --check` + targeted lint
  clean on the four touched files. Behaviour also confirmed by an isolated
  driver script before the test was written. **Confirmed in production after
  deploy (`5a69390`):** `GET /api/v1/products` and `.../products/gallery` return
  `Cache-Control: public, max-age=60` with **no `ETag`**; a non-public route
  (`GET /orders` → 401) keeps `no-cache, no-store, must-revalidate`.
- **Noted, not caused here:** `backend npm run lint` already fails with one
  pre-existing `eqeqeq` **error** in `orderService.js:434` (from commit
  `a3bc002`), so the CI `lint` job is red independently of this change — logged
  as BL-32.

---

### 74. Backend CI lint gate was red — one `eqeqeq` error ✅ (BL-32)

- **Found while running `npm run lint` during BL-08.** `backend` lint exited
  non-zero on a single error: `orderService.js:434`,
  `deposit_amount_kes != null` vs the repo's `eqeqeq: ["error", "always"]`.
  From commit `a3bc002` (the quote/pricing feature), so **the CI `lint` job has
  been failing on every push since then** — a red gate hides new errors.
- **Fix:** `updatePricing`'s deposit default now reads
  `typeof deposit_amount_kes === 'number' ? deposit_amount_kes : <40% default>`.
  Behaviourally identical: `updatePricingSchema` is
  `Joi.number().positive().allow(null).optional()` and Joi runs with the default
  `convert: true`, so by the time the service sees it the value is a number,
  `null`, or `undefined` — never a string, and `!= null` vs `typeof === 'number'`
  treat all three real cases the same. Dropped the now-redundant `Number(...)`.
- **Verification:** `node --check` clean; `npm run lint` now **exits 0**
  (0 errors, 18 pre-existing `no-unused-vars` warnings left alone). No test
  covers `updatePricing`; the change is provably equivalent for every input Joi
  can produce.

---

### 75. Repo cruft removed; stale analysis docs marked superseded ✅ (BL-17, BL-18)

**BL-17 — deleted (all verified dead first):**

| File | Why it's gone |
|---|---|
| `diff_client.txt`, `diff_public.txt` | Stale `git diff` dumps from when `WhatsAppButton` was added to the layouts — the change shipped long ago. |
| `tmp/admin_login.json`, `tmp/login_test.json` | Ad-hoc login payloads — **and they contained a test credential** (`{"phone":"+254712345679","password":"AdminPass123!"}`) committed to the repo. `tmp/` removed. |
| `backend/scripts/002_create_products_and_bookings_tables.js` | The **third divergent copy** of the category/finish enums (5 values each, pre-#39). It lives in `backend/scripts/`, not `backend/migrations/`, and `knexfile.js` only runs `./migrations` — so it never executed. Confirmed nothing imports it. |
| `scripts/import-images.ps1` | A `.ps1` file containing a *bash* script with broken absolute paths (`/images`, `/frontend/public/images`). Superseded by the proper fix in #19. |
| `admin-final.json`, `admin-upgrade.json`, `run-admin-setup.bat` (local, already git-ignored) | Empty stubs / a script calling the **removed** `/admin/setup` endpoint (#31), with a real-looking phone + email in it. |

`.gitignore` gained `/tmp/`, `diff_*.txt`, `*_test.json`, `*_login.json` so this
class of artefact can't be committed again.

**Not actioned (noted for a later pass):** `backend/BACKEND_STATUS.md`,
`backend/SETUP.md`, `backend/QUICK_START.md` are all "Week 1" (June 2026) docs
and reference the old `002_...` migration numbering. Stale but harmless and
internal — left for a future BL-18 expansion rather than deleted here.

**BL-18 — stale analysis docs.** `Docs/archive/superseded/FULL_SYSTEM_ANALYSIS_REPORT.md` and
`Docs/archive/superseded/GO_NO_GO_CHECKLIST.md` (both June 2026, both naming Railway/SendGrid and a
"ready to launch" verdict) were **kept as historical record** but now open with a
prominent `⚠️ SUPERSEDED` block linking to `SYSTEM_ANALYSIS_2026-09.md`,
`IMPROVEMENTS_BACKLOG.md` and `AUDIT_LOG.md`. Deleting them would lose a
point-in-time snapshot for no real gain.

---

### 76. Positioning widened from "aluminium only" to "aluminium & interior" ✅ (BL-01)

- **The client's point:** the site framed the company as an aluminium fabricator
  only, while it also does interior work — gypsum walls/ceilings, kitchen &
  wardrobe cabinets, floor tiling, frameless glass, stainless steel railings,
  shower cubicles. The product carousel and the About "Our Story" copy already
  listed all of it; the **framing** — headline, eyebrow, page titles, meta —
  said "aluminium".
- **Hero (both desktop and mobile blocks):**
  - eyebrow `Nairobi's Premier Aluminium Fabricator` →
    `Nairobi's Aluminium & Interior Specialists`
  - H1 `Precision Crafted / Aluminium Solutions` →
    `Precision Crafted / Aluminium and Interior Solutions` (cobalt highlight now
    spans "Aluminium and Interior"), the exact phrase the client asked for
  - sub-copy rewritten to name the interior trades explicitly
- **Other surfaces:** `useDocumentTitle` on Home / Products / Quote / Gallery;
  the 3× "Aluminium Product Catalogue" → "Product Catalogue" + its intro; Footer
  blurb; `FeaturedProjects` + `ImageGalleryItem` fallback captions; About hero
  intro and two VALUES lines; `OrdersPage` "Track your fabrication projects" →
  "Track your projects and installations".
- **Static SEO in `index.html`:** `<title>`, meta description, OG + Twitter
  title/description, and the `LocalBusiness` JSON-LD `description` — all widened.
  These are what WhatsApp/Google actually read (client-rendered SPA).
- **Backend:** `emailService.js` OTP subject said `Olan Aluminium` (wrong brand
  *and* aluminium-only) → `The Olan Alum-int Ltd`.
- **Left alone deliberately:** product-specific descriptors that are genuinely
  aluminium ("aluminium windows", "Hinged Aluminium Door", "source premium-grade
  aluminium"), the client-approved About "Our Story" / Mission / Vision text
  (audit #23), and taxonomy data keys.
- **Verification:** frontend `eslint` + `npm run build` clean; backend
  `node --check` + `npm run lint` clean; **checked in the browser** — Home hero
  (desktop + mobile) and Products page render correctly, headline wraps cleanly
  as a 3-line designed heading, no layout break. A first `replace_all` missed
  the 3rd "Aluminium Product Catalogue" (different indent) — caught in the
  browser check, then fixed.
- **Found on the way, logged not fixed:** `emailService.js` hard-codes
  `https://theolan.co.ke/orders/...` as the order-tracking link and
  `FROM_EMAIL` defaults to `noreply@theolan.co.ke` — a domain the business does
  not control (see #1). BL-33.

---

### 77. Social media links added to the footer ✅ (BL-02)

- The site linked to none of the company's social profiles.
- **`config/social.js`** — single list of `{ key, label, url }`. A platform is
  rendered only if its `url` starts with `https://`; an empty or placeholder
  value is skipped, so a platform can be listed before its URL is known and no
  dead link ever ships. `facebook`, `instagram`, `x`, `tiktok`, `youtube`,
  `linkedin` are declared; **only Facebook has a URL so far**
  (`https://www.facebook.com/Theolanalumintltd`, supplied by the client 9 Sep).
- **`components/SocialLinks.jsx`** — icon row, inline single-path brand marks
  (CSP blocks external icon CDNs — `SECURITY_HEADERS.md`). 40 px targets,
  `target="_blank" rel="noopener noreferrer"`, per-link `aria-label`. Renders
  nothing when nothing is configured. Placed in the footer under the brand
  blurb.
- **`index.html`** — added `"sameAs": ["https://www.facebook.com/Theolanalumintltd"]`
  to the `LocalBusiness` JSON-LD so Google ties the business to the same
  profile. Keep this array in step with `config/social.js` as URLs are added.
- **To add the rest:** put the URL in `config/social.js` and in the `sameAs`
  array — that is the whole change, no component edit.
- **Verification:** eslint + `npm run build` clean, JSON-LD parses, **browser-
  checked** — the Facebook mark renders once in the footer, hover state works,
  no console errors, the other five platforms correctly render nothing.
- **Update (10 Sep):** client supplied Instagram, X, TikTok and LinkedIn. Added
  to `config/social.js` and the `sameAs` array. The URLs came as mobile share
  links with tracking/session params (`utm_*`, `stkn`, `_r`, `_t`) — **stripped
  to canonical profile URLs** (the session tokens in particular should not be
  published). LinkedIn is the **founder's personal profile**
  (`/in/fredrick-omondi-…`), not a company page — the business has none;
  used as given, noted in the config. YouTube still unset. Browser-verified:
  5 icons render as a clean 40 px row (351 px wide at 375 vp, no wrap).

- Backend is the source of truth: `DEPOSIT_PERCENTAGE = 0.40` (client-specified),
  balance paid in stages (audit #47), methods M-Pesa / bank transfer / cheque /
  paybill (#47, #65).
- **`ContactPage.jsx`** FAQ said *"M-Pesa, bank transfer, and cheques. A **30%**
  deposit … to **begin fabrication**, with the balance **due upon
  installation**."* — three things wrong at once. → *"M-Pesa, bank transfer,
  cheque and paybill. A **40%** deposit … to **start work**, and the balance is
  **paid in stages as the job progresses**."*
- **`TermsOfServicePage.jsx`** §3 was one line (*"Deposits paid are
  non-refundable once fabrication begins."*). Retitled *"Deposits & Payment"*
  and expanded to state the 40%, the staged balance, the accepted methods, and
  the non-refundable-once-work-has-begun clause — matching the rest of the app
  and the client's model rather than inventing policy.
- Swept the rest: `OrderDetailPage` ("A 40% deposit starts the work",
  "Deposit to start (40%)") and `AdminOrdersPage` ("Deposit (40%)") were already
  correct. No other `30%` / "begin fabrication" / "due upon installation" copy
  anywhere; notification/email templates quote computed amounts, not a %.
- **While in `ContactPage`:** fixed a pre-existing `react/no-unescaped-entities`
  lint error on line 170 (`We'll` → `We&apos;ll`). The frontend `npm run lint`
  has **5 more** pre-existing errors of the same class in other files — the CI
  "Lint Frontend" job is red, same situation as BL-32 was for the backend.
  Logged as BL-34.
- **Verification:** `eslint` on both files + `npm run build` clean.

---

### 79. Frontend CI lint gate was red — 6 trivial errors ✅ (BL-34)

Frontend twin of #74/BL-32. `frontend/npm run lint` exited non-zero, so the CI
"Lint Frontend" step has been failing on every push.

- `hooks/useDocumentTitle.js:40` — `previousDescription != null` →
  `!== null && !== undefined` (`eqeqeq`; the two hold the same values here).
- Unescaped `'` in JSX text (`react/no-unescaped-entities`) → `&apos;`:
  `ContactPage.jsx:170` (done in BL-16), `PrivacyPolicyPage.jsx:85`
  ("Africa's Talking"), `ProfilePage.jsx:120, 189, 190`.
- All zero-risk — `&apos;` renders as `'`, and the comparison change is
  semantically identical.
- **Verification:** `npm run lint` (frontend) now **exits 0**; `npm run build`
  clean. Backend lint was already green (#74), so both CI lint jobs now pass.
- 3 `no-unused-vars` warnings remain (non-blocking).

---

### 80. Products page — mobile filter bar ate a third of the screen ✅ (BL-35)

- **Reported by the client** from the live phone deployment: the Products page
  filter bar is `sticky`, and on a phone the three dropdowns
  (`flex-col md:flex-row`) stacked into ~230 px of a ~730 px viewport plus a
  product-count line — "covering almost half the phone view", "a nagging
  effect", "not professional". Sticky itself was fine; the footprint was not.
- **Fix (`ProductsPage.jsx`, mobile only — `< md`):** the sticky bar is now a
  single compact row — a **"Filters" toggle** (with an active-count badge) plus
  the result count. The three dropdowns live in a panel that is revealed on tap,
  **absolutely positioned** (`top-full`) so opening it overlays the grid instead
  of shoving it down. "Clear filters" sits in the panel and also closes it.
  Selecting a filter keeps the panel open so several can be set in a row.
- **Desktop (`md+`) is untouched** — all three dropdowns stay inline, always
  visible, with the count on the right.
- Compact bar is ~56 px vs the old ~230 px, so a whole product card is visible
  below the sticky header while scrolling.
- **Verified in the browser at 375 px:** compact bar sticks correctly; tapping
  Filters overlays the panel; picking "Doors" → badge shows "1", count →
  "4 of 4", URL `?category=doors`; Clear filters resets and closes; desktop
  layout unchanged. `eslint` + `npm run build` clean.

---

### 81. Same collapsible mobile filter bar on the Gallery page ✅ (BL-36)

Client asked for the #80 treatment on `GalleryPage.jsx` too — it had the same
`flex-col md:flex-row` sticky bar but with **four** stacked controls on mobile
(category, finish, a text search, clear), so the footprint was even worse
(~280 px).

- Mobile (`< md`): compact `Filters` toggle + active-count badge (counts
  category / finish / search) + a `"16 of 57"` result count. The two selects,
  the search box and Clear open in the same absolutely-positioned overlay panel.
- Desktop (`md+`): the inline row is unchanged — DOM check at 1280 px confirms
  the mobile bar is `display:none` and the desktop row is `display:flex` with all
  3 controls.
- **Verified in the browser at 375 px:** compact bar sticks; panel overlays;
  finish → "Black" gave badge "1", count "12 of 12", `?finish=black`, filtered
  grid behind the panel; Clear resets + closes. `eslint` + `npm run build` clean.
- The two pages now share the pattern but each keeps its own component copy
  (Products has a sort dropdown + a product count, Gallery has a search box) —
  not worth a shared abstraction for two call sites.

---

### 82. Gallery page — hero and "Featured Projects" had no visual break ✅ (BL-37)

- **Client, from the live site:** the Gallery hero ("Our Work / Project Gallery
  / …") ran straight into the "Featured Projects" block with no separation,
  unlike About / Contact / Products where the hero is a dark band and the next
  section steps to a lighter tone with a divider.
- **Cause:** `FeaturedProjects.jsx` used
  `bg-gradient-to-b from-charcoal-900 to-charcoal-800` — its *top* edge is
  `charcoal-900`, identical to the hero, so the seam was invisible.
- **Fix:** `FeaturedProjects` section is now solid `bg-charcoal-800` with
  `border-y border-charcoal-600` — matching the site pattern (hero `charcoal-900`
  → content `charcoal-800` + a `charcoal-600` rule, exactly as `AboutPage`'s
  hero→stats). Both the loading and loaded states.
- Component is only used on the Gallery page, so the change is scoped.
- **Verified in the browser** at desktop and 375 px: clear divider + tone step
  between the hero and Featured Projects, and a matching bottom rule against the
  sticky filter bar. `eslint` + `npm run build` clean.

---

### 83. Emails hard-coded `theolan.co.ke` — a domain the business doesn't own ✅ (BL-33)

Found during BL-01 (audit #76). `theolan.co.ke` is not the company's domain
(they are registering `olanallumint.co.ke`, and the site is on Vercel today —
see audit #1).

- **`emailService.js` L59** — the "Order Status Update" email said *"Track your
  order at `theolan.co.ke`"* linking to `https://theolan.co.ke/orders/${id}`, a
  **dead link**. Now `<a href="${SITE_URL}/orders/${id}">Track your order</a>`,
  where `SITE_URL = (process.env.FRONTEND_URL || 'https://olanallumint.co.ke')`
  with a trailing slash trimmed — the same source `adminController.js` already
  uses for invite links. `FRONTEND_URL` is set on Render (to the Vercel URL,
  audit handoff), so the link now actually resolves.
- **`emailService.js` L13 / `contactService.js` L9** — `FROM_EMAIL` (and the
  contact-notification recipient) defaulted to `noreply@theolan.co.ke`. Now:
  - `emailService` `FROM_EMAIL` → `theolanalumint25@gmail.com` (the address that
    is actually a verified Brevo sender, audit #41).
  - `contactService` recipient → `CONTACT_NOTIFY_EMAIL || FROM_EMAIL ||
    theolanalumint25@gmail.com` — a `noreply@` address is a bad default for mail
    a human must read, and the new env var lets enquiries be routed elsewhere
    without a code change.
- These defaults are normally overridden by env vars in production; the point is
  that the *code* no longer bakes in a domain the business does not control.
- **Not touched (noted for a cleanup pass):** `emailService.js` still carries
  SendGrid-era defaults — `SMTP_HOST` `smtp.sendgrid.net`, `SMTP_PORT` `|| 587`
  (**contradicts hard rule #1** — 587 fails silently on Render), `SMTP_USER`
  `apikey`, `SENDGRID_API_KEY`. All overridden by Render env vars (Brevo,
  port 2525), so inert, but the fallbacks are wrong and should be updated to the
  Brevo values.
- **Verification:** `node --check` + full backend `npm run lint` (exit 0);
  grep confirms no functional `theolan.co.ke` left; `SITE_URL` trailing-slash
  join tested.

---

### 84. Email config: SendGrid-era fallbacks replaced with Brevo ✅ (BL-38)

The project moved from SendGrid to Brevo in audit #41, but `emailService.js`
still carried SendGrid defaults that were only masked by the Render env vars.

- `emailService.js` lines 9–12:
  - `SMTP_HOST` fallback `smtp.sendgrid.net` → `smtp-relay.brevo.com`
  - `SMTP_PORT` fallback `587` → **`2525`** — 587 **contradicts hard rule #1**
    (Render blocks it, silent 120 s timeout)
  - `SMTP_USER` `|| 'apikey'` dropped (a SendGrid convention; Brevo's login is
    `8xxxxxx@smtp-brevo.com` and has no generic default)
  - `EMAIL_PASS` `|| process.env.SENDGRID_API_KEY` dropped — `SENDGRID_API_KEY`
    is dead. `createTransporter` still guards on `!EMAIL_PASS`, so an unset key
    still means "don't send" rather than a crash.
- `backend/.env.example` — the email block was pure SendGrid
  (`SENDGRID_API_KEY`, `smtp.sendgrid.net`, port `587`, `SMTP_USER=apikey`).
  Rewritten to the Brevo values with the port-2525 warning inline, `FROM_EMAIL`
  set to the verified sender, and the new optional `CONTACT_NOTIFY_EMAIL`
  documented. A dev copying this file now gets a working starting point instead
  of one that fails silently on Render.
- All inert in production (Render env vars override everything), so no
  behaviour change — this removes a trap for the next fresh environment.
- **Verification:** `node --check` + backend `npm run lint` (exit 0); grep
  confirms no functional SendGrid / port-587 references remain in `src/`.

---

### 85. Environment variable audit ✅ (BL-20)

Long-standing open item (audit #3). Read every `process.env.*` /
`import.meta.env.*` in the codebase and produced **`Docs/ENV_VARS.md`** — the
authoritative list: each var, whether it's required, its production value or
where to get it, and the exact failure mode when it's wrong. Supersedes the
stale env tables in `DEPLOYMENT_GUIDE.md`, which got a "partly superseded"
header pointing at the new docs.

**Verified live (8 Sep):**

- `GET /health` → `environment: production`, `database: healthy`,
  `redis: "disabled"` (confirms `REDIS_HOST` unset — expected).
- CORS: `Origin: https://theolan-web-app-qour.vercel.app` → `200` with the
  origin echoed; `Origin: https://evil.example.com` → `403 Forbidden`. So
  `CORS_ORIGIN` on Render includes the Vercel URL and the allow-list is
  enforced. (Closes the audit #3 concern about `CORS_ORIGIN`.)
- `frontend/.env.production` (git-tracked) carries
  `VITE_API_BASE_URL=https://olan-backend-alsj.onrender.com/api/v1`.

**Bugs / drift found and fixed:**

- **`backend/scripts/verify-cloudinary.js` checked the wrong var names**
  (`CLOUDINARY_KEY` / `CLOUDINARY_SECRET`) — the app uses
  `CLOUDINARY_API_KEY` / `_API_SECRET`. It also never called
  `cloudinary.config()`, so it could not have worked. Rewritten to mirror
  `services/cloudinary.js` and use `cloudinary.api.ping()`.
- **`.env.example` (both):** removed dead vars — `FRONTEND_URL_PROD`,
  `NGROK_AUTHTOKEN`, `SENDGRID_API_KEY` (already gone from code in #84),
  `VITE_APP_NAME`. Added the ones the code reads but the example omitted —
  `DATABASE_URL` (with the "prod uses DB_* not this" note), `CORS_ORIGIN_PATTERNS`.
  Fixed stale example values: `SAFARICOM_CALLBACK_URL` and the
  `VITE_API_BASE_URL` production comment pointed at `api.olanallumint.co.ke`,
  which does not exist → the real Render host.
- **Documented gotcha:** with `NODE_ENV=production`, `knexfile.js` uses the
  individual `DB_*` vars, **not** `DATABASE_URL` (the URL is only parsed for
  dev/staging/test). Both are set on Render belt-and-braces; only `DB_*` matter.

**Left for the client / dashboard access** — a checklist at the end of
`ENV_VARS.md` (is `DB_HOST` the `-pooler` host, is `SMTP_PORT` exactly 2525, is
`AFRICASTALKING_SENDER_ID` still blank, are the Sentry DSNs set, remove the dead
vars, etc.). These can only be ticked with Render/Vercel access.

**Client cross-checked (10 Sep):** all 6 Render spot-checks correct;
`DB_HOST` **is** the `-pooler` host. Vercel has only `VITE_API_BASE_URL` —
**no `VITE_SENTRY_DSN`, so the frontend has no error tracking** (→ BL-09).
`ADMIN_SEED_PASSWORD` / `ADMIN_SETUP_TOKEN` are still set on Render and are
dead (the `/admin/setup` endpoint was removed in #31) — to be deleted.

---

### 86. CI workflow — dead deploy job removed, frontend tests added ✅ (BL-10)

`.github/workflows/ci-cd.yml` had a `deploy` job that:
- ran `amondnet/vercel-action` — **redundant**: Vercel deploys the frontend
  natively via its own GitHub integration on push to `main`;
- had a dead `echo "Configure Railway deployment…"` step — the backend is on
  **Render** (native GitHub integration, autoDeploy "On Commit"), not Railway.

So the workflow was doing CI + a broken/duplicate CD.

- **Removed the `deploy` job entirely.** A header comment now states plainly that
  deployment is native to Vercel and Render.
- Triggers narrowed to `main` only (there is no `develop` branch).
- Renamed the pipeline `CI/CD Pipeline` → `CI`. File kept as `ci-cd.yml` (a
  rename loses run history and is referenced in old progress docs).
- Split the old single `test` job's concerns: `lint` (both), `test-backend`
  (with the Postgres service, unchanged), and a new `frontend` job that runs
  **`npm run test:coverage`** (28 tests, verified passing locally — the frontend
  suite was **never run in CI before**) then `npm run build`.
- Jobs run in parallel now (no `needs`) for faster, clearly-attributed feedback.
- YAML validated (`yaml.safe_load`). Backend jest sanity-checked locally
  (pure-unit suites pass); the DB-backed suites run against the CI Postgres
  service as before.

---

### 87. Products page hero was taller than every other page ✅ (BL-39)

Client-reported: the Products page hero banner had noticeably more vertical
height than Gallery, About, Contact, Quote, Booking, etc.

- **Cause:** the hero's inner `<div>` carried `py-20 w-full` on top of the
  `<section className="bg-charcoal-900 py-16">` wrapper — an extra 5rem top and
  bottom that no other page's hero has. Every other page uses a bare
  `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` inner div with the section's `py-16`
  as the only vertical padding.
- **Fix:** dropped `py-20 w-full` from the inner div in all three copies of the
  hero in `ProductsPage.jsx` (main return, loading state, error state). Now
  byte-identical to the Gallery hero markup.
- Browser-verified at desktop width: Products and Gallery heroes now end at the
  same y-offset. `npm run build` passes.

---

### 88. About page stats now count up on every visit ✅ (BL-40)

Client asked for the four About-page stats (`8+`, `500+`, `98%`, `24/7`) to
animate from zero on page load and on every revisit.

- New `frontend/src/components/CountUpStat.jsx` — parses a stat into
  `prefix / number / suffix` (`"500+"` → `0…500` + `"+"`; `"24/7"` → `0…24` +
  `"/7"`; a value with no leading digit renders unchanged), then animates the
  number with `requestAnimationFrame` + an ease-out curve over 1.4s.
- Honours `prefers-reduced-motion: reduce` — jumps straight to the final value.
- `tabular-nums` on the number so the layout does not jitter as digits change.
- Replays on every mount, so it fires on client-side navigation to `/about` and
  on a hard refresh. `AboutPage.jsx` swaps the static `<p>{stat.value}</p>` for
  `<CountUpStat value={stat.value} … />`.
- Browser-verified (caught mid-count at `257+` / `50%`, settled on the exact
  `500+` / `98%`). Lint + `npm run build` clean.

---

### 89. Wrong brand domain throughout the codebase ✅ (BL-41)

The client registered **`theolanalumint.co.ke`** (HostAfrica, 10 Sep 2026,
renews 10 Sep 2027, KSh 346.84). It matches the existing
`theolanalumint25@gmail.com`. Every domain reference in the repo was an earlier
guess — **`olanallumint.co.ke`** (double-L, no "the") — including one that was
live-wrong: the booking-cancellation SMS told customers to *"Book a new visit at
olanallumint.co.ke/booking"*.

- Swept `olanallumint.co.ke` / `olanalumint.co.ke` → `theolanalumint.co.ke`:
  - **Code:** `smsService.js`, `emailService.js` (`SITE_URL` fallback),
    `adminController.js` (invite-link fallback), `routes/admin.js` (comment),
    `frontend/index.html` (canonical, `og:url`, `og:image`, `twitter:image`,
    JSON-LD `url` / `logo` / `image`), `backend/.env.example` (`CORS_ORIGIN`),
    `scripts/setup-production-db.js` (seed admin email).
  - **Docs:** every live + historical `.md` **except this file** — the audit log
    keeps its history; earlier entries still read `olanallumint.co.ke` as they
    were written. The handoff summary at the top was updated (current state).
- **Deleted `railway.json`** — dead deploy config (backend is on Render, never
  Railway; BL-10 already removed the dead Railway CI step). It carried a stale
  `api.olanalumint.co.ke`.
- Not changed: npm package names (`olanallumint-backend` / `-frontend` — internal
  identifiers, not URLs); `backend/coverage/` (regenerated output).
- Production `FRONTEND_URL` / `CORS_ORIGIN` on Render still point at the Vercel
  URL, so the corrected fallbacks are latent until the DNS cutover (BL-23). The
  `index.html` canonical/OG now point at `theolanalumint.co.ke` before it
  resolves — deliberate: it was already pointing at a non-resolving domain, and
  this one is correct for the cutover.
- Verified: `npm run build` + frontend/backend lint clean; built `dist/index.html`
  has 8 correct refs and 0 old ones; `node --check` on every touched backend file.

---

### 90. Branded email sender — display name + Reply-To + safe notify inbox ✅ (BL-42)

`theolanalumint.co.ke` is now **authenticated in Brevo** (DKIM `brevo1`/`brevo2`
`_domainkey` CNAMEs, DMARC `p=none`, branded `send.` subdomain — all verified
green, 11 Sep 2026, records live in HostAfrica DNS). Prep for sending
transactional mail from the brand domain instead of `theolanalumint25@gmail.com`.

**Code (`emailService.js`):**
- `from` was a bare address on all 5 sends → now `{ name: FROM_NAME, address:
  FROM_EMAIL }`, so the inbox shows **"The Olan Alum-int Ltd"**, not a raw
  address. `FROM_NAME` env, default `The Olan Alum-int Ltd`.
- **`replyTo` added to every send.** These emails send from a noreply address, so
  a reply must go somewhere real: `REPLY_TO_EMAIL` → `CONTACT_NOTIFY_EMAIL` →
  the business Gmail. Never the noreply address itself.
- `FROM_EMAIL` fallback stays the Gmail so a fresh/local environment still sends.

**Code (`contactService.js`):** the enquiry-notification recipient no longer
falls back to `FROM_EMAIL`. In production that becomes
`noreply@theolanalumint.co.ke` and contact-form messages routed there would be
lost. Now `CONTACT_NOTIFY_EMAIL || <business Gmail>` only.

**Not a behaviour change yet** — Render still has `FROM_EMAIL` = the Gmail. Goes
live when the dashboard vars are set (checklist in `ENV_VARS.md`):
add `noreply@theolanalumint.co.ke` as a Brevo sender (auto-validates — domain is
authenticated), then set `FROM_EMAIL`, `REPLY_TO_EMAIL`, `CONTACT_NOTIFY_EMAIL`
on Render.

`node --check` + backend lint clean (0 errors); nodemailer accepts the
`{name,address}` + `replyTo` shape (smoke-tested). No test asserts on the `from`
header.

**Live and verified (11 Sep 2026).** Brevo sender `noreply@theolanalumint.co.ke`
added; Render env set (`FROM_EMAIL` / `REPLY_TO_EMAIL` / `CONTACT_NOTIFY_EMAIL`).
Receiving side: `info@theolanalumint.co.ke` forwards to the business Gmail via
**ImprovMX** (free) — MX `mx1`/`mx2.improvmx.com` + a merged SPF
`v=spf1 include:spf.brevo.com include:spf.improvmx.com ~all` in HostAfrica DNS.
A real Contact-form submission arrived in the **Gmail inbox** (not spam) with:
`From: "The Olan Alum-int Ltd" <noreply@theolanalumint.co.ke>`,
`Reply-To: info@theolanalumint.co.ke`, `signed-by: theolanalumint.co.ke` (DKIM
passes). Every transactional email shares this send path, so OTP / order-status /
quotation / booking emails inherit the same branding and auth.

**Handover risk:** the ImprovMX account is under a personal Gmail
(`janganyaderrick@gmail.com`). Before final handover, transfer it to a business
account or recreate the forwarding under one — email receiving on the domain
currently depends on that personal account. Noted in `HANDOVER_OPERATIONS.md` §7.

**Optional later:** `p=none` DMARC can tighten to `p=quarantine` after a few
weeks of clean sending; a "Send mail as `info@`" identity in Gmail needs
ImprovMX's paid SMTP (replies currently go out from the raw Gmail address).

---

### 91. Service-account ownership documented ✅ (BL-43 opened)

Every third-party account (GitHub, Vercel, Render, Neon, Cloudinary, Brevo,
ImprovMX, Africa's Talking, HostAfrica, Sentry, Daraja) is under the developer's
personal email — a handover risk (billing continuity, recovery, asset ownership).
New doc **`Docs/SERVICE_ACCOUNTS.md`**: per-service purpose / plan / cost / what
breaks if lost / transfer method, plus a prioritised transfer checklist, a cost
summary, and credentials-vault guidance. Target: consolidate under
`theolanalumint25@gmail.com`, billing on the client's card, developer re-added as
team member. Tracked as **BL-43** (pre-handover). No code change.

---

### 92. Documents & reporting — spec consolidated from the client's real samples ✅ (BL-27/28 unblocked)

The client sent two real quotation documents (from a phone app, "Quotation
Maker"). New doc **`Docs/DOCUMENTS_AND_REPORTS_SPEC.md`** reconciles them with the
two aspirational `.docx` specs. **The samples override the specs where they
differ.** Findings:

- **No VAT** on either sample — `GRAND TOTAL` is a plain sum. → no 16% VAT engine,
  **no eTIMS integration**. The `.docx` spec's "VAT (16%)" assumption is dropped.
  Removes the biggest unknown in BL-26a. (Still want written confirmation.)
- Line items are **admin-authored free text** with free-form units ("3.1 M²",
  "91.25 square foot", "2"), not structured catalogue rows. → add an editable
  `order_line_items` table; pre-fill from the calculator, keep every field
  editable. Resolves the open "parse text vs add structure" question in BL-27.
- Renderer confirmed **`@react-pdf/renderer`** (pure JS) — matters more now that
  hosting is a 1 GB VPS; Puppeteer would OOM.
- Exact template captured (header block, To-block, itemised table, single
  GRAND TOTAL, payment-instructions block, signature). 9 static-content /
  scope questions for the client listed in the doc's Part C.

No code yet — this is the design that BL-27/28 build against.

---

### 93. BL-27 data model + migration — built and verified against the real schema ✅

Foundation for the documents feature: `backend/src/constants/documents.js` (single
source for the type/status enums, `OQ-`/`OI-`/`OR-` number prefixes, `VAT_RATE = 0`,
`formatDocumentNumber()`) and migration
`20240101000021_create_order_documents.js` — three tables, per
`Docs/DOCUMENTS_AND_REPORTS_SPEC.md`:

- `order_line_items` — admin-editable free-text line items (description,
  quantity, free-form unit, unit price, line total), FK CASCADE to `orders`.
- `order_documents` — one row per generated document (type, gapless `number`,
  status, `grand_total_kes`, notes, `pdf_url`, `created_by`). **No VAT column.**
- `document_counters` — one row per type holding `last_number`, seeded at 0;
  the service will increment it under `SELECT ... FOR UPDATE` (same locking
  pattern as the payment code, CLAUDE.md rule 10) for gapless numbering.
- `updated_at` triggers on all three.

**Verified end-to-end against a local scratch database running the project's
actual PostgreSQL 16, with the real `orders`/`users` tables** (not stubs):
`migrate:latest` → 21/21 migrations clean → `migrate:rollback` (full batch,
exercises every `down()` including the new one) → `migrate:latest` again, clean.
Then, against the live schema: inserted a document + 2 line items matching the
client's actual `Quote-2401` sample — totals matched exactly (`58,520.00`); the
`updated_at` trigger fired on update; the counter-lock pattern incremented
correctly; all three negative tests (bad `type`, duplicate `number`, negative
money) were rejected by their CHECK/UNIQUE constraints as designed; deleting the
parent order cascaded to both child tables while `document_counters` (not
order-scoped) stayed untouched. Scratch database dropped after.

(Getting to this point required resetting a lost local Postgres password —
see the session transcript; unrelated to the schema itself.)

`node --check` + backend lint clean (0 new errors, 18 pre-existing warnings).
No service/route/UI yet — next slice is the line-items + document-generation
service layer.

---

### 94. BL-27 service layer — line items + document generation, built and load-tested ✅

`OrderLineItemModel` / `OrderDocumentModel` (`backend/src/models/`),
`DocumentService` (`backend/src/services/documentService.js`), `DocumentController`
+ 5 routes nested under `orders.js` (all `protect, authorize('admin')` — no
customer-facing surface yet, that comes with the PDF slice):

```
GET   /api/v1/orders/:id/line-items
PUT   /api/v1/orders/:id/line-items          (full replace)
POST  /api/v1/orders/:id/documents           (generate)
GET   /api/v1/orders/:id/documents
PATCH /api/v1/orders/:id/documents/:documentId   (void only, for now)
```

Design decisions:
- **`line_total_kes` is always computed server-side** (`quantity × unit_price`),
  never accepted from the request — CLAUDE.md rule 10. Load-tested: a spoofed
  `line_total_kes: 999999` in the request body is silently discarded and the
  correct total (`200`) is stored instead.
- **`replaceLineItems` is a full replace**, not a patch — matches the admin's
  one-form-one-save workflow and keeps `position` always dense.
- **Numbering uses `OrderDocumentModel.lockAndIncrementCounter`** —
  `SELECT ... FOR UPDATE` on the counter row inside the same transaction as the
  document insert (same pattern as `applyPaymentToOrder`).
- Cannot generate for a cancelled order, or with zero line items.
- Voiding never deletes or reuses a number — mirrors how the client corrects a
  paper quotation today.

**Load-tested against a real scratch database** (not mocked): reproduced the
client's exact `Quote-2401` sample end to end (grand total `58,520.00` to the
shilling); a spoofed line total was ignored; 61 line items were rejected;
generation on a cancelled/missing order was rejected with the right error;
**5 concurrent `generateDocument` calls on the same order all received 5
distinct, sequential numbers (`OQ-0003`…`OQ-0007`) with no dupes and no gaps** —
proves the row-lock actually serializes under real concurrency, not just in
theory; a second document type (`invoice`) got its own independent series
(`OI-0001`); voiding kept the number retained rather than reused.

`node --check` + backend lint clean (0 new errors). No renderer/UI yet — next
slice is `@react-pdf/renderer` + the branded template + the admin
"Generate Quotation" button + the customer download button.

---

### 95. BL-27 PDF template — renders and reproduces both real client samples exactly ✅

`backend/src/pdf/documentTemplate.js` (plain `React.createElement`, not JSX —
the backend has no JSX transpiler at runtime) + `DocumentService.renderPdf()` +
`GET /api/v1/orders/:id/documents/:documentId/pdf` (admin only for now).
Added `@react-pdf/renderer` + `react` (pure JS renderer, no headless browser —
required for the 1 GB VPS). Company logo copied to `backend/src/assets/logo.png`
and embedded as a base64 data URI — a raw file path made the renderer's image
resolver attempt a `fetch()` and silently drop the logo; the data URI needs no
filesystem/network access at render time at all.

Layout follows the client's real samples (`Docs/DOCUMENTS_AND_REPORTS_SPEC.md`
Part A1) — header (logo, company block, doc title), To-block, itemised table,
single GRAND TOTAL, admin notes (if any), payment-instructions block, signature
area. `type` swaps the title/number-prefix/intro line (QUOTATION vs INVOICE vs
RECEIPT). Recipient block pulls name/phone/email from `users`; company/address
lines render only if present — the app doesn't collect those fields today, so
they are never fabricated.

**Verified by actually rendering both real client samples and reading the
output PDFs back:**
- `Quote-2401` (MAS INTIMATES KENYA, 2 line items) — rendered `Ksh 28,520.00` /
  `Ksh 30,000.00` / grand total `Ksh 58,520.00`, matching the client's document
  to the shilling. Confirmed the `INVOICE` variant of the same order swaps the
  title, `Invoice#` label and intro line correctly.
- `Quotation-2403` (Evans Orego, individual customer, single line item,
  "91.25 square foot") — rendered `Ksh 91,250.00` grand total, matching exactly;
  confirmed the no-email/no-company case omits those lines cleanly rather than
  printing blanks, and that admin `notes` render in their own box.

Every render produced a well-formed PDF (`%PDF-` header, `%%EOF` trailer);
first attempt (before the data-URI fix) logged `fetch failed` twice per render
and silently omitted the logo — output bytes went from ~3.8 KB to ~35 KB once
fixed, confirming the image is actually embedded, not just non-erroring.

`node --check` + backend lint clean. Next: the admin "Generate Quotation"
button and the customer download button + delivery (email attachment via the
existing Brevo path).

---

### 96. BL-27 admin UI — "Manage Documents" panel, walked through end-to-end in a real browser ✅

Added to `AdminOrdersPage.jsx` (existing per-order-card idiom — inline state,
`useMutation` + `alert()`/`confirm()`, no new modal component) plus 6 new
`orderApi` methods in `services/api.js`:

- **"Manage Documents" toggle** on any non-cancelled order → an editable
  line-items table (description / qty / unit / unit price, add/remove rows, a
  live client-side running total) → **Save Line Items** → **Generate
  Quotation** / **Generate Invoice** (disabled until items are saved) → a
  **Documents Issued** list with number / type / status / total / date /
  **Download PDF** / **Void**.
- PDF download is a blob fetch through the existing authenticated axios
  instance (`responseType: "blob"`, then `URL.createObjectURL` +
  `window.open`) — a plain `<a href>` can't carry the JWT header.

**Walked the entire flow in a real browser against a real backend + database**
(scratch Postgres, seeded admin/client/order, `npm run dev` frontend pointed at
a local backend instance — not production):
- Typed the exact `Quote-2401` line items into the new table; the live running
  total read **KES 58,520** before saving — matching the client's real document.
- **Save Line Items** → **Generate Quotation** → list showed `OQ-0001 · draft ·
  KES 58,520`.
- **Download PDF** → network trace confirmed a real authenticated
  `GET .../documents/:id/pdf` → **200 OK**, ~35 KB binary (the logo-embedded
  size established in audit #95) — `window.open` itself was popup-blocked by
  the automated test harness, a harness quirk, not an app defect; the
  request/response cycle that matters completed correctly.
- **Void** → status flipped to `void` in the list, the Void action correctly
  disappeared, Download PDF stayed available, the number was retained.
- **Generate Invoice** on the same saved line items → `OI-0001` — confirmed
  independent from the quotation series (`OQ-0001` stayed voided, unaffected).

Native `confirm()` dialogs are suppressed by the browser test harness
(always resolves `false`) — expected, since this app's existing idiom relies on
them throughout; verified the code path is correct by temporarily overriding
`window.confirm` for the test rather than by weakening the app's UX pattern.

Test scaffolding (scratch database, seed script, a temporary `.env.local`
pointing the dev frontend at the local backend) was entirely disposable — all
removed afterward; confirmed with `git status` that only the two real source
files changed.

Frontend lint + `npm run build` clean.

---

### 97. BL-27 customer download + delivery — the feature is now end-to-end ✅

**Delivery (`DocumentService.sendDocument`):** renders the PDF, uploads an
immutable copy to Cloudinary as a **raw** resource (new `uploadDocument` in
`services/cloudinary.js`, kept separate from `uploadImage` so image-only
defaults never apply to a PDF), sets `pdf_url` + status → `sent` (leaves
`accepted` alone — a resend after acceptance doesn't regress the status), adds
an order-timeline event, then emails the PDF as an attachment via a new
`EmailService.sendDocument` (reuses the branded sender/Reply-To from BL-42;
deliberately bypasses `notificationService.notifyClient` — a PDF cannot ride
SMS, so this is the delivery mechanism itself, not a status notification).
**The render + Cloudinary upload happen BEFORE the DB transaction**, so a
failed upload leaves the document exactly as it was — no half-sent state.
Rejects a voided document, and a customer with no email (with a message
explaining the document still exists and is admin-downloadable).

**Customer access:** two new routes, `protect` only (no `authorize('admin')`),
enforced in the service instead —
`GET /orders/:id/my-documents` and `GET /orders/:id/my-documents/:documentId/pdf`.
Only `sent`/`accepted` documents are visible; a draft or voided one returns
`NotFoundError` even to the owner (doesn't confirm existence/state to a
prober); a non-owner gets `AuthorizationError`.

**Admin UI:** a **Send**/**Resend** button (green) added to each row in the
existing Documents Issued list — "Send" while `draft`, "Resend" once
`sent`/`accepted`, hidden once `void`.

**Customer UI:** a new **Documents** card on `OrderDetailPage.jsx` — renders
nothing at all until at least one document is visible, then lists
type · number · total · date with a **Download** button (same authenticated
blob-fetch pattern as the admin one).

**Verified two ways, since this environment has no real Cloudinary/Brevo
credentials to test against:**

1. **Orchestration logic**, against a real scratch database (11 assertions,
   all passing): a draft document is invisible to its own owner and rejects
   download with `NotFoundError`; sending with no customer email is rejected
   and the row is left untouched; sending a voided document is rejected;
   **sending with Cloudinary unconfigured fails loudly and leaves the document
   row completely untouched** — proving the pre-transaction ordering actually
   holds, not just in theory; after manually marking a document `sent`
   (simulating a successful delivery), the owner can list it and download a
   valid PDF, a *different* client is blocked with `AuthorizationError`, and
   listing another client's order documents is blocked the same way.
2. **The two new UI surfaces**, walked through live in a real browser against
   the same database: logged in as the owning customer → the Documents card
   showed `Quotation · OQ-0001 · KES 100`, clicking Download produced a real
   `200 OK` network round-trip on both `my-documents` and the PDF endpoint;
   logged in as admin → the same document showed **`sent`** in green with a
   **Resend** button (not "Send" — confirms the status-based label logic).

Test scaffolding (scratch database, seeded fixtures, temporary local
`.env.local`, and the backend process) was disposable and fully removed
afterward — confirmed via `git status` that only the 8 real source files
changed.

Backend + frontend lint clean; `npm run build` clean.

---

### 98. M-Pesa online payment made dormant ahead of launch ✅ (feeds BL-21)

The client hasn't gone live with Safaricom yet (no production Paybill/Daraja
app) — with launch imminent, the in-app STK-push "Pay Deposit/Balance" button
needed to stop being reachable so a real customer can't trigger a request that
can only fail against sandbox credentials.

`OrderDetailPage.jsx`: new `MPESA_PAYMENTS_ENABLED` flag reads
`VITE_MPESA_PAYMENTS_ENABLED === "true"` — unset (the case everywhere right
now) means dormant, matching the existing "unconfigured = hidden" convention
already used by `config/payment.js` for the manual-paybill panel. `canPay` now
requires it. **Re-enabling later is a one-line Vercel env var, no redeploy of
code.**

Split `canPay` into a broader `paymentDue` (order has money owed and is in a
payable state) used three ways: (1) `canPay = MPESA_PAYMENTS_ENABLED &&
paymentDue` gates the STK button; (2) the manual-paybill panel now gates on
`paymentDue` directly, independent of the M-Pesa flag, so it can go live on
its own later without needing the STK push; (3) a new notice — "Online payment
isn't available yet. Call 0712916504…" — shows only when *neither* channel is
available, so a customer with a balance owed is never left looking at a bare
number with no way to act on it.

Deliberately did **not** touch `config/payment.js` / set the paybill env
vars — that file's own comment flags a live, unresolved ambiguity (does
Paybill 400200 pair with account `1118887` or with `01102423741001`?) with
real financial risk if guessed wrong. Worth a quick, explicit confirmation
with the client before flipping that on — separate from today's change.

Frontend lint + `npm run build` clean.

---

### 99. Admin gallery grid showed "No media available" for a just-uploaded video ✅

Client-reported: uploading a video from the admin Gallery page (local file or
pasted Cloudinary URL) appeared not to work at all.

**Investigation, against live production:** queried the live `gallery_photos`
table directly — the upload HAD succeeded. A real row existed:
`media_type: 'video'`, a correctly-formed Cloudinary video URL
(`.../video/upload/.../*.mp4`), `published: true`. Confirmed by curling the
raw video, the transcoded (`vc_h264,ac_aac,f_mp4,q_auto`) version, and the
poster thumbnail directly — all **200 OK** with plausible byte sizes. Then
opened the live public Gallery page in a real browser: the video tile
displayed correctly there (poster + play badge), and the lightbox loaded it.
**So the upload pipeline and the customer-facing page were never broken.**

**The actual bug, isolated to the admin grid tile:** it embedded a live
`<video src=".../vc_h264,ac_aac,f_mp4,q_auto/...">` for every video item —
the heavy re-encoded stream, not a thumbnail. Cloudinary generates that
derivative on the *first* request; measured **14.2 seconds** for an
uncached transform on this exact video. An admin looking at the grid in the
seconds right after upload hit that cold-generation window and saw the
"No media available" fallback the whole time. The public
`ImageGalleryItem.jsx` never had this problem because it shows a cheap
poster-frame image (`so_0,w_400,h_300,c_fill,f_jpg`) with a play badge
instead of loading the full video — that transform is far faster and is
what actually rendered instantly when checked.

**Fixed:** `AdminGalleryPage.jsx` grid tile now uses the identical
poster-image + play-badge pattern as the public page, falling back to a real
`<video>` only when no poster URL can be derived (a non-Cloudinary video
link). No backend change — the upload/storage code was already correct.

Frontend lint + `npm run build` clean. Not yet re-verified live in the admin
UI (needs the client's own upload session) — the fix is proven by matching
already-working code, and by direct confirmation that the underlying video +
poster URLs serve correctly.

---

### 100. Gallery lightbox video: sized wrong and "was it playing?" was ambiguous ✅

Follow-up to #99. The grid thumbnail fix was correct — client confirmed the
poster + play badge now shows. But opening the video (the lightbox) still
didn't look right: a small, cramped video box, stuck at `0:00`.

**Ruled out a codec/asset problem first.** Navigated a browser tab directly
to the exact transcoded URL the lightbox requests
(`vc_h264,ac_aac,f_mp4,q_auto`) and read the real `<video>` element's
properties: `duration: 64.09`, `videoWidth: 848`, `videoHeight: 480`,
`readyState: 4`, `error: null`. The asset itself is completely valid — this
was never a Cloudinary/codec/HEVC issue.

**The real bug, in `GalleryPage.jsx`'s lightbox:**
- The `<video>` only had `max-w-full max-h-[80vh]` — a CAP, not a sizing
  rule. Without an explicit width, a `<video>` renders at its intrinsic size
  (small here: 848×480) rather than filling the modal, unlike the sibling
  `<img>` in the same conditional, which looks fine only because photo
  originals are large enough that the same "cap-only" classes read as
  "fills the space." Fixed: `w-full` (was `max-w-full`).
- `autoPlay` + `muted` made "is it playing?" genuinely ambiguous — some
  browsers/engagement-score heuristics silently refuse autoplay even when
  muted, leaving a paused video with no visible cue that a tap was needed.
  Dropped both — the native play button is already visible; pressing it now
  starts playback **with sound** (matches what "press play" means
  everywhere else, rather than silently starting and needing a second tap to
  unmute).

**Verified by actually playing it**: ran a local dev frontend against the
live production API (read-only), opened the exact video in the fixed
lightbox — it now renders full-width with the correct `0:00 / 1:04` duration
showing immediately, and pressing play advanced it to `0:26 / 1:04` with the
pause icon showing and the frame visibly changed — genuinely playing, not
just displaying controls.

Frontend lint + `npm run build` clean.

---

### 101. Root-caused #99/#100's real trigger: Cloudinary's cold-transcode delay, fixed at upload time ✅

Client tried two more uploads (paste-own-Cloudinary-URL, then local file) and
reported both still not playing. Checked the live DB: two new rows, both
pointing at the same underlying video content, both structurally correct
(`media_type: 'video'`, valid URL, `published: true`) — so, again, not a
storage/detection bug. Curled the browser-facing derivative
(`vc_h264,ac_aac,f_mp4,q_auto`) directly: **11–24 seconds** to generate on
first request, every time, for a brand-new upload's unique public_id.

**This is the actual recurring cause of both #99 and #100.** Cloudinary
builds that browser-compatible derivative on-demand, the first time anyone
requests it. Whoever opens the video within that ~10–25s window — almost
always the admin, seconds after uploading — hits the cold generation and
sees exactly what looks like a broken video (no duration, stuck at 0:00).
Every #99/#100 fix so far addressed *display once ready*; nothing yet made
it ready sooner.

**Fixed at the source — `services/cloudinary.js` `uploadVideo()`:** added
`eager: [{ raw_transformation: 'vc_h264,ac_aac,f_mp4,q_auto' }]` +
`eager_async: false`. Cloudinary now generates that derivative
*synchronously, during the upload call itself* — the admin is already
waiting on the upload to finish, so the cost lands there once instead of on
whoever views it first. The transformation string is written to match
`getGalleryVideoSrc` (`frontend/src/utils/galleryMedia.js`) **exactly** — a
mismatched string warms a derivative nobody requests, and the cold-start
still happens on first view.

**The pasted-URL path never calls `uploadVideo()`** (it just stores the URL
verbatim), so it can't warm the cache the same way. Added a **best-effort,
fire-and-forget** GET to the same derivative URL right after accepting a
pasted Cloudinary video link, in `productController.js`'s
`uploadGalleryPhoto` — never blocks the response, never fails the upload if
it errors.

**Trade-off, stated plainly:** a video upload now takes noticeably longer
(the ~11–24s transcode happens inside the upload request instead of on the
first viewer) — worth it, since the admin already waits for "Uploading…"
regardless, and every viewer afterward gets an instant, cached response.
**Risk noted, not solved today:** a slow connection + a larger video could
push total upload time close to a proxy/request timeout; if uploads start
timing out, the real fix is `eager_async: true` + a webhook or polling for
"processing" status — bigger scope, deferred unless it actually bites.

**Not independently verified against real Cloudinary** — this sandbox has
no Cloudinary credentials, so the fix rests on `eager`/`eager_async` being a
standard, well-documented Cloudinary upload feature, and on the
transformation string matching the delivery code exactly. Needs confirming
on the client's next real upload once deployed: it should take longer to
upload, and then play instantly, immediately, the first time it's opened.

Backend `node --check` + lint clean.

---

### 102. THE actual cause of #99/#100/#101: `media-src` was missing from the CSP ✅

Client sent the real browser console output — the missing piece every prior
fix lacked. It named the exact blocker:

> Loading media from `https://res.cloudinary.com/.../*.mp4` violates the
> following Content Security Policy directive: `"default-src 'self'"`. Note
> that `'media-src'` was not explicitly set, so `'default-src'` is used as a
> fallback. The action has been blocked.

`frontend/vercel.json`'s CSP had `img-src 'self' data: blob: https:`
(deliberately permissive — Cloudinary images and admin-pasted URLs, per
`SECURITY_HEADERS.md`) but **no `media-src` directive at all**. `<video>` and
`<audio>` are governed by `media-src`, a *separate* directive from `img-src`
— when unset it falls back to `default-src 'self'`, which allows same-origin
only. Gallery videos have **never** been able to play, since before this
session — not a Cloudinary problem, not a codec problem, not sizing or
autoplay. The browser was blocking the request outright, every time, for
every visitor, admin included. Audit #99, #100 and #101 were all real,
worthwhile fixes (grid thumbnail, lightbox sizing/autoplay, cold-transcode
latency) — none of them could have fixed *this*, because this blocks the
resource at the browser security layer before any of that code runs.

Also visible in the same console output, now explained: the admin upload
form's local-file preview uses a `blob:` URL — also blocked by the same
missing `media-src` fallback (`img-src` explicitly allows `blob:`;
`media-src` didn't exist to allow it for video). And Vercel's own
`vercel.live` feedback-widget script tripping `script-src 'self'` — expected,
harmless, not our code.

**Fixed:** added `media-src 'self' blob: https:;` to the CSP in
`vercel.json`, matching `img-src`'s existing policy exactly and for the same
stated reason (Cloudinary + admin-pasted URLs). Documented in
`SECURITY_HEADERS.md` with a note for next time: each CSP fetch directive
governs only its own resource type and silently falls back to `default-src`
if never set — adding a new embedded-media type means checking whether its
directive exists, not assuming `img-src`'s permissiveness extends to it.

JSON validated. This is a Vercel platform header, not part of the JS
bundle — takes effect on the next Vercel deploy, no build-step change needed.
`ERR_CONNECTION_CLOSED` on the same console output is unrelated — coincided
with the backend redeploying from audit #101's push moments earlier, not a
CSP issue.

---

### 103. Admin gallery edits looked stale, and drafts were invisible to admins ✅

Client, right after confirming #102: deleting an image or video in the admin
dashboard needed a manual refresh of *both* the dashboard and the
customer-facing gallery before the change showed — "not the seamless flow
we are after."

Two separate bugs, both in how the admin Gallery page fetched data:

1. **`AdminGalleryPage.jsx` was calling the *public* `GET /products/gallery`
   endpoint** — the same one customers hit, and the one `publicShortCache`
   puts a `Cache-Control: public, max-age=60` header on (BL-08 / audit #73).
   React Query's `invalidateQueries` after a delete/update correctly
   triggered a refetch, but that refetch could still be served from the
   *browser's own HTTP cache*, not the network — React Query has no
   visibility into or control over that layer. The admin was, in effect,
   seeing their own edits blocked by their own browser cache. Products
   already avoided this: `GET /products/admin` is a separate, uncached route
   from the public `GET /products`. Gallery never had the equivalent split.

2. **`findGalleryPhotos` unconditionally filtered `published = true`** — so
   even with a fresh fetch, an admin could never see a draft item through
   this endpoint. There was no way to review unpublished work before
   publishing it.

**Fixed**, mirroring the existing Products pattern:
- New model method `findAllGalleryPhotos` (`productModel.js`) — identical to
  `findGalleryPhotos` minus the `published = true` filter.
- New service method `getAllGallery` (`productService.js`) wrapping it.
- New controller method `getAllGalleryPhotos` (`productController.js`).
- New route `GET /products/gallery/admin` (`routes/products.js`), `protect`
  + `authorize('admin')`, declared before the public `/gallery` route so the
  admin path can't be shadowed — no cache middleware applied, so it inherits
  the app-wide `no-store` default.
- New API client method `adminGetGallery` (`frontend/src/services/api.js`).
- `AdminGalleryPage.jsx`'s query now calls `adminGetGallery` instead of
  `getGallery`.
- `publicShortCache`'s `max-age` (`backend/src/middlewares/cache.js`) cut
  from 60s to 15s — this endpoint is still legitimately public and cached
  (a customer's browser has no reason to bypass it), but 60s meant repeated
  refreshes inside the window kept serving the same stale response, which
  read as "broken" rather than "slow." 15s still absorbs rapid repeat
  requests (a filter click, re-opening the page) while making an edit
  visible to *every* visitor, not just the admin, within 15s instead of 60.

**Verified end-to-end against a scratch database** (local Postgres,
`theolan_migtest`, all 21 migrations applied cleanly): seeded one admin user
and two gallery rows, one published and one draft. Started the backend
against it and hit both endpoints with a real JWT —
`GET /products/gallery` returned only the published item with
`Cache-Control: public, max-age=15`; `GET /products/gallery/admin` returned
both the published and draft items with `Cache-Control: no-cache, no-store,
must-revalidate`. Both matched the intended behaviour exactly. Cleaned up
the scratch DB and seed script afterward.

`backend/tests/cache.test.js` updated to expect `max-age=15`; all 5 cache
tests pass. Backend `node --check` clean on every changed file. Frontend
`npm run build` clean.

Not addressed here: the "page jumps to top on refresh" report from the same
message — investigated separately, see #104 below.

---

### 104. Customer-facing pages jumped to the top on refresh, instead of staying put ✅

Client, same message as #103: "when refreshing a frontend interface —
customer facing, the immediate effect is that the page skips/moves to the
top upon refresh, not to the footer."

Grepped the codebase first for anything setting scroll position — nothing.
No `window.scrollTo`, no `ScrollRestoration`, no `history.scrollRestoration`
anywhere. That ruled out app code and pointed at the browser's own native
scroll restoration (`history.scrollRestoration`, default `"auto"`) failing
silently.

**Verified empirically** against both a local dev frontend and production,
using the Claude Browser tool: scrolled a content-heavy page (Gallery, ~58
items) most of the way down, then did a genuine `window.location.reload()`
(not an SPA route change) and read `window.scrollY` afterward. It was
consistently `0`, confirming the report exactly. `history.scrollRestoration`
read back `"auto"` (the browser's own default was in effect and failing) —
this is not a case of some prior code disabling it.

**Root cause:** this is an SPA. The browser's one native restore attempt
happens early in the reload, while the page is still a loading skeleton —
well short of the height needed to scroll to where the user was. By the
time React Query's fetch resolves and the real content (and the page's true
height) arrives, the browser has already made its one attempt and doesn't
retry. The restore silently clamps to 0 and nothing else happens. This
matches a well-known limitation of native scroll restoration in
client-rendered apps with async data.

**Fixed** with a small dedicated component,
`frontend/src/components/ScrollRestoration.jsx`, mounted once in
`main.jsx` (inside `<BrowserRouter>`, alongside `<App />`, so it lives for
the whole app session rather than remounting per route):
- Takes over from the browser: sets `history.scrollRestoration = "manual"`.
- Saves `window.scrollY` to `sessionStorage`, keyed by pathname, on every
  scroll (rAF-throttled).
- On its own first mount only (a real page load, not an SPA route change —
  guarded by a ref so it can never re-fire on later in-app navigation) reads
  the saved value for the current path and retries restoring it — checking
  whether the document is now tall enough to reach that offset — every
  100ms for up to 5s, long enough to cover a normal load without hanging
  indefinitely on, say, a Render cold start.

**Caught in testing, not obvious from reading the code alone:** `styles/
index.css` sets `html { scroll-behavior: smooth }` globally, for anchor-link
navigation. A plain `window.scrollTo(0, y)` inherits that and animates —
meaning every refresh would visibly scroll-animate from the top down to the
saved position, which is arguably worse than the original bug. Fixed by
calling `window.scrollTo({ top, left: 0, behavior: "instant" })` explicitly
in the restore path only; anchor-link smooth-scrolling elsewhere is
untouched.

**Verified end-to-end** against the local dev frontend pointed at the
production API: scrolled the Gallery page to `scrollY ≈ 5470` (near the
footer, confirmed by screenshot), reloaded for real, and the page landed
back at `scrollY = 5470` — footer visible on load, matching the client's own
description of the desired behaviour. Also confirmed SPA in-app navigation
(clicking a nav link) is untouched by this change: the restore effect only
ever fires once, on the very first mount.

**Follow-up, same component, requested right after:** SPA navigation to a
*different* page was carrying over the previous page's scroll offset
instead of landing at the top — pre-existing, not introduced by the fix
above (confirmed no scroll-reset-on-navigate code existed anywhere before
this). Added a second effect to `ScrollRestoration.jsx`, keyed on
`location.pathname`: scrolls to top (`behavior: "instant"`, same reasoning
as above) on every path change **except** the very first one, which is a
real page load and must be left to the restore effect — a ref
(`isFirstPathRef`) guards that. The two effects don't race: the restore
effect only ever runs once, guarded by its own `hasRestoredRef`, for
whatever path was current at first mount.

Verified in-browser end-to-end: scrolled Gallery to `scrollY = 5470`,
clicked the Products nav link — landed at `scrollY = 0`. Then on Products,
scrolled to `1000`, did a genuine reload — landed back at `1000`, confirming
the two behaviours (reset on navigate, restore on refresh) coexist
correctly. No console errors either way.

Backend not touched. `npm run build` clean.

---

### 105. #104's fix silently did nothing on either dashboard ✅

Client, after confirming #104 on the public site: asked whether the same
smoothness applied to the customer dashboard — "the most important
dashboard of all." Went to verify rather than assume, since #103 already
taught this codebase that per-user data and public catalogue pages don't
share behaviour by default.

**They don't share this either.** `ClientLayout.jsx` and `AdminLayout.jsx`
both pin the shell to the viewport (`h-screen overflow-hidden`) and scroll
*inside* their own `<main class="... overflow-y-auto ...">` instead — the
same structural pattern already on record for the horizontal case
(`min-w-0`, audit #55). `ScrollRestoration.jsx` from #104 only ever read and
set `window.scrollY` / `window.scrollTo`. On `/orders`, `/orders/:id`,
`/bookings`, `/account/*`, and every `/admin/*` route, `window` never moves
at all — the component was saving and restoring a value that was always 0,
for a target that never scrolls. It worked purely by coincidence on the
public site, where `PublicLayout` and `AuthLayout` have no such wrapper and
the window genuinely is the scrolling element.

**Fixed** by making the component detect the real scroll owner instead of
assuming `window`:
- `getScrollContainer()` — `document.querySelector('main.overflow-y-auto')`,
  falling back to `window`. Checked this selector is unambiguous first: it's
  the only `<main>` in the app carrying that class; every other
  `overflow-y-auto` use in the codebase is a modal, dropdown, or sidebar nav
  list, not a page-level scroll container.
- Small helpers (`getScrollTop`, `getMaxScroll`, `scrollContainerTo`) treat
  `window` and a regular `Element` uniformly so the rest of the component
  doesn't need to branch.
- The save listener is now **one** capturing listener on `window`
  (`{ capture: true, passive: true }`). `scroll` doesn't bubble, but a
  capture-phase listener still sees it on the way down to whatever element
  actually scrolled (`event.target`) — so it catches window scrolls AND
  inner-container scrolls without needing to rebind per route, and needs no
  special-casing for the container not existing yet on a route that hasn't
  rendered its layout.
- The restore retry loop re-resolves `getScrollContainer()` on every
  attempt (not just once), which also absorbs the admin/client layouts
  being lazy-loaded (`lazy(() => import(...))`, audit #56): right after a
  hard refresh on `/admin/orders`, the Suspense fallback renders first with
  no `<main>` in the DOM yet, so the lookup falls back to `window`, whose
  tiny loading-spinner height can't satisfy the target — the loop keeps
  retrying until the real layout mounts and the lookup starts finding it.
- The reset-to-top effect (SPA navigation) uses the same lookup, which
  matters most here: sibling dashboard routes (`/orders` -> `/bookings`)
  share one persistent `<main>` — same reason `window` used to carry
  position across public-page navigation before #104's second half.

**Verified end-to-end** against a scratch database (local Postgres,
`theolan_migtest`) seeded with one client and 12 orders + 12 bookings — the
`OrdersPage` list needed real height to scroll, so a couple of rows wasn't
enough. Logged in through the actual UI (not just an API token) as that
client, hit `/orders`:
- Confirmed `main.overflow-y-auto` really is the scrolling element
  (`scrollHeight` 2389 vs `clientHeight` 534) and that `window.scrollY`
  stays `0` throughout, exactly as diagnosed.
- Scrolled the list to `scrollTop = 800` — the capture listener saved
  `"800"` under `scrollPos:/orders`.
- Did a genuine reload: `<main>` landed back at `scrollTop = 800`.
- Clicked "My Bookings" in the sidebar: `<main>` (the same DOM node,
  confirmed by the shared-container reasoning above) reset to `scrollTop =
  0` on arrival at `/bookings`.
- Re-ran the original #104 public-site check (Gallery, window-scrolled) to
  confirm the rewrite didn't regress it — scrolled to `1000`, saved
  correctly under `scrollPos:/gallery`.
- No console errors in any of the above.

**Also checked while in there, since the client's message specifically
named "clicks or selections":** the customer dashboard's own mutations
(`BookingsPage` cancel/reschedule, `OrderDetailPage` document download)
already disable their triggering button and show pending text via React
Query's `isPending` — no gap found. And unlike the admin Gallery bug in
#103, `/orders` and `/bookings` were never at risk of the same
public-cache staleness: `publicShortCache` (`backend/src/middlewares/
cache.js`) is applied only to the two `/products` routes — grepped
`backend/src/routes` to confirm no other route opts into it, so orders and
bookings keep the app's `no-store` default and always fetch fresh.

Scratch DB and seed script cleaned up afterward. `npm run build` clean.

---

### 106. Pre-VPS readiness sweep: dependency CVEs, an open-redirect gap, a dead sitemap domain ✅

Client asked, before committing to VPS hosting: what's left that could cause
downtime, a security hole, or a crash under heavy concurrent load. Full
findings (including the ones judged out of scope for a code fix) are in the
readiness report handed back separately — this entry covers what was
actually changed.

**Dependency CVEs (`npm audit`).** Backend production deps carried 7 known
vulnerabilities, two of them high severity and both directly relevant to
this app's own attack surface:
- `multer <=2.2.0` — DoS via crafted multipart uploads. Live surface: every
  gallery/product image upload endpoint accepts multipart form data.
- `nodemailer <=9.1.0` — recipient-domain validation bypass (mail sent to
  an attacker-controlled domain) and a quadratic-time DoS in address
  parsing. Live surface: every OTP, booking, and order-status email.
- `joi 17.1.1–17.13.5` — prototype pollution via a crafted `__proto__`
  message key or `rename()` target. Live surface: nearly every write
  endpoint in the app validates its body with Joi (CLAUDE.md rule #9).
- `morgan <1.12.0` — log forging via unescaped Unicode line separators.

Fixed all four with same-major patch/minor bumps — `multer` 2.2.0→2.3.0,
`nodemailer` 9.0.1→9.1.1 (9.1.1 is outside the vulnerable range, so no need
for the breaking 9→10 jump), `joi` 17.13.4→17.13.8, `morgan` 1.11.0→1.12.1.
Confirmed with a live registry check that each is a non-major bump, then
ran the full backend suite before and after (73/73 both times) plus a
direct module-load check on the upload and email code paths.

**Left unfixed, deliberately:** `express`/`qs` (moderate — DoS via crafted
query strings) has no fix inside Express 4; only Express 5 resolves it,
and a framework major-version migration right before a hosting cutover is
the wrong moment to take that risk. `react-router-dom` (moderate — open
redirect via backslash, GHSA-wrjc-x8rr-h8h6) has no fix inside v6 either;
same reasoning, and see below — the specific exploitable surface in *this*
app is closed at the application level regardless of the library patch.

**Open redirect, closed at the app level.** `LoginPage.jsx` already had
hand-rolled protection against `?redirect=//evil.com` (added deliberately,
per its own comment, after a previous account-switch bug), rejecting any
candidate that doesn't start with exactly one `/`. It did NOT reject a
leading backslash (`/\evil.com`) — which is the *exact* bypass named in the
react-router CVE above: browsers normalise backslashes to forward slashes
when parsing a URL, so `/\evil.com` can resolve as protocol-relative to
`evil.com` the same way `//evil.com` does. Added `!candidate.includes("\\")`
to the existing guard. This closes the real risk in this app's one
attacker-reachable redirect surface without needing to wait on or risk the
library upgrade.

**Dead sitemap domain.** `frontend/public/robots.txt` and `sitemap.xml`
still pointed every URL at `olanallumint.co.ke` (double-L) — the wrong
domain identified and swept out of the rest of the codebase in audit #89.
`index.html`'s canonical, Open Graph, and JSON-LD tags were all already
correct (`theolanalumint.co.ke`); these two files were the only ones
missed. A sitemap telling Google to index a domain the client doesn't
serve from is actively counter-productive for the ranking goal stated when
this was raised — fixed both files to match.

**Verified.** Backend: `node --check` on the touched middleware files,
direct import of the upload middleware, full Jest suite (73/73) run both
before and after the dependency bumps. Frontend: `npm run build` clean.

No backend routes, DB schema, or deployed infrastructure touched.

---

### 107. PM2 + Nginx config for the VPS cutover ✅

Follow-on from #106's readiness report — that report's #1 finding was that
nothing restarts the backend if it crashes once it's off Render, since
`server.js` deliberately shuts the whole process down on any uncaught
exception. This closes that gap with the actual config, plus the reverse
proxy in front of it. Not yet run against a real VPS — there isn't one to
run it against yet — but every piece was checked as far as it can be
without one.

**`backend/deploy/ecosystem.config.cjs`** — PM2 process definition.
`.cjs`, not `.js`: `backend/package.json` has `"type": "module"`, and PM2's
config loader expects `module.exports`, which a plain `.js` file here would
not get under that setting. Verified it actually loads (`require()`'d it
directly, printed the resolved config, `cwd` resolves correctly to the
backend root).

Defaults to **one instance, fork mode** — deliberately, not cluster mode.
The VPS's core count isn't confirmed yet, cluster mode buys nothing on a
single core, and it's the less-tested combination with an ESM entry script.
The config's own trailing comment documents exactly what to revisit
(`DB_POOL_MAX` is per-instance — 4 instances at the current max:20 default
is up to 80 connections to Neon; `express-rate-limit`'s in-memory store is
per-instance too) before ever raising `instances` past 1. `kill_timeout` is
set to 12s specifically because `server.js`'s own graceful shutdown force-
kills itself after 10s — PM2's own kill signal needs a longer fuse than
that or it cuts the app off before its own shutdown path finishes.

**`backend/deploy/deploy.sh`** — the release step. Installs deps with
`npm install` (not `ci` — `package-lock.json` is gitignored in this repo,
so there's no lockfile on the server to check against), runs
`scripts/run-migrations.js` as a distinct step before anything else touches
the running process (this already existed, built for exactly this —
BL-05), then `pm2 reload` (start on the very first run) so a redeploy
doesn't drop in-flight requests, then hits `/health` once and prints the
result — a clean exit code alone was explicitly not trusted here, per this
project's own "a success log is not evidence" habit. `bash -n` clean;
`chmod +x` applied and the executable bit forced into the git index
directly (`git update-index --chmod=+x`), since Git for Windows silently
drops it otherwise and a non-executable script fails on the actual Linux
VPS.

**`backend/deploy/nginx-api.conf`** — reverse proxy for `api.theolanalumint.
co.ke` only; the frontend stays on Vercel (confirmed against
`Docs/SERVICE_ACCOUNTS.md` and `Docs/HANDOVER_OPERATIONS.md` §7 before
writing this — apex + `www` are already pointed at Vercel, only the `api.`
subdomain is new). HTTP block redirects to HTTPS but keeps the ACME
challenge path open for certbot's renewals. `client_max_body_size 12m`
deliberately matches server.js's own `express.json({ limit: '10mb' })` with
headroom, so Nginx doesn't reject a valid request with its own 413 before
Node ever sees it. `proxy_set_header X-Forwarded-For`/`X-Forwarded-Proto`
matter concretely here: `server.js` already has `app.set('trust proxy', 1)`
— this Nginx hop is the one hop that setting trusts. No `nginx -t` available
in this sandbox to run; the setup doc's own step 4 runs it on the real VPS
before the config is ever live, which is the real check.

**`Docs/VPS_SETUP.md`** — new, ties the above together as the one-time
provisioning walkthrough (Node 20, PM2, Nginx, ufw, certbot, env vars,
`pm2 startup` for reboot survival, `pm2-logrotate`, wiring an uptime monitor
to `/health`) plus the "every future deploy" two-liner. `Docs/
DEPLOYMENT_GUIDE.md` and `Docs/PRODUCTION_CHECKLIST.md` both still describe
Railway, which was never actually used — left alone rather than folded in,
since untangling two stale docs wasn't what this ask was for.

Not done here, and flagged in `VPS_SETUP.md` rather than silently skipped:
this cannot be tested end-to-end without a real VPS to run it on. First real
signal is the `/health` line `deploy.sh` prints on the actual first deploy.

---

### 108. External uptime monitor is live — and caught a real false-positive risk in its own setup ✅

Closes BL-09's monitoring half (frontend `VITE_SENTRY_DSN` stays open,
tracked separately). Client set up an UptimeRobot monitor against `/health`
directly.

First attempt pointed it at `theolanalumint.co.ke` (reasoning: avoid
configuring it twice before the VPS cutover). Checked it live before
agreeing that was fine — it wasn't, for two independent reasons:

1. `curl` returned `HTTP status 000` for both `theolanalumint.co.ke/` and
   `.../health` — not a 404, no response at all. The domain's only DNS
   record is the placeholder A-record from the email setup (`Docs/
   HANDOVER_OPERATIONS.md` §7); it was never actually added to the Vercel
   project, so Vercel's edge doesn't recognise it and refuses the
   connection. The monitor would have sat permanently red for a reason
   having nothing to do with the app's real health.
2. Even once DNS is fixed, that domain only ever serves the static
   frontend — no `/health` route, no DB check. It can't answer the
   question this monitor exists to answer.

Corrected to `https://olan-backend-alsj.onrender.com/health` — the backend
that's actually live today. Re-pointing this at `api.theolanalumint.co.ke`
after the VPS cutover (audit #107) is a one-field edit to the *same*
monitor, not new setup, which is what the "avoid doing it twice" instinct
was really asking for.

**The monitor's own first hour caught the exact risk flagged when it was
being set up.** A `curl` against the live endpoint measured a 33.5s response
during a Render cold start; UptimeRobot's default timeout (~30s) is shorter
than that, and sure enough the monitor logged one false "down" incident
(6m 47s) before the timeout was corrected to 60s. Confirmed after the fix:
timeout is 60s, interval 5min, and a direct `curl` at the time read
`{"status":"ok",...}` in under 3 seconds with the instance already warm.

`Docs/IMPROVEMENTS_BACKLOG.md` BL-09 updated to DONE for the monitor itself.

---

### 109. First VPS deploy: migrations timed out connecting to Neon — Node bug, not the network ✅

First real deploy attempt on the actual VPS (HostAfrica, plan C2 — see
project memory). System packages, Node 20.20.2, PM2, Nginx, ufw all
installed clean; the repo cloned via a dedicated read-only GitHub deploy
key (HTTPS clone failed outright — the repo is private and the VPS has no
stored git credential, which is correct; a deploy key scoped to this one
repo, no write access, is the right fix rather than putting a personal
token on the server). `.env` populated by hand over SSH directly on the
box — deliberately not pasted through chat.

`./deploy/deploy.sh` then failed at the migration step:
`AggregateError [ETIMEDOUT]` from `internalConnectMultiple`, trying to
reach Neon.

**Diagnosed methodically rather than guessed at, in order:**
1. `getent hosts` on the Neon hostname returned only IPv6 (AAAA) addresses
   — no A record — and a raw `/dev/tcp` connect over that IPv6 address
   succeeded instantly. Looked like a missing-IPv4 issue at first.
2. But Node's own `dns.lookup()` (no family forced) returned BOTH real AWS
   IPv4 addresses and the same IPv6 ones — so Node itself can see IPv4
   fine; `getent`'s narrower answer was a red herring, not the cause.
3. Raw IPv4 TCP connect from the VPS, straight to one of those IPv4
   addresses, port 5432 — succeeded instantly. General IPv4 egress
   (tested against 8.8.8.8) also fine. So the network path is not broken
   in either family.
4. A minimal `net.connect({host, port})` in plain Node — no pg, no knex —
   reproduced the failure on its own in under a second. The same call with
   `family: 4` forced connected in 482ms.

**Root cause: Node 20's dual-stack "Happy Eyeballs" connection logic**
(`autoSelectFamily`, confirmed on by default in this exact build via
`net.getDefaultAutoSelectFamily()` → `true`) hangs on this host/DNS
combination even though a single-family socket to the identical address
connects almost instantly. Not this app's code, not Neon, not a real
network block — a known category of Node 18-20 bug triggered by a
hostname with both A and AAAA records in certain environments.

**Fixed at the process-environment level, not in application code** — this
is a property of *this specific VPS's* Node/network combination, not of
the app itself, and the same code runs fine on Render without ever hitting
this. `NODE_OPTIONS=--no-network-family-autoselection` (the exact flag
name pulled from `node --help` on this box, not guessed) added to:
- `backend/deploy/ecosystem.config.cjs`'s `env` block, so the PM2-managed
  server always starts with it.
- `backend/deploy/deploy.sh`'s migration step, since that runs standalone
  via `npm run migrate:deploy`, outside PM2, and needs the same flag
  independently.

Re-ran the migration after the fix — connects immediately, no timeout.
Deploy log for the actual successful run follows in the next entry once
the full first deploy is confirmed healthy end-to-end.

Worth remembering if this ever resurfaces on a *different* VPS or provider:
the diagnostic path that actually found it was comparing a raw socket
against Node's own `net.connect` for the identical address — reproducing
inside plain Node before touching pg/knex is what separated "Node bug" from
"network problem" and "Neon problem," which all look identical from the
outside (a bare `ETIMEDOUT`).

---

### 110. First VPS deploy actually confirmed healthy end-to-end — two more deploy-script rough edges found along the way ✅

Direct continuation of #109. After the `NODE_OPTIONS` fix landed, re-ran
`deploy.sh` on the VPS: migrations applied clean, PM2 started the app —
and `deploy.sh`'s own health check still reported failure. This time the
app itself was fine; the script was wrong.

**Log evidence the app was actually healthy:** `pm2 logs` showed Sentry
init, CORS origins loaded, and `"API server started"` with `database:
healthy` — all present, no errors. A manual `curl localhost:3000/health`
run moments later returned `{"status":"ok",...,"database":{"status":
"healthy"}}` in 0.33s. The process itself: 0 restarts, 0 unstable
restarts, stable uptime.

**Why the script's own check still failed:** it slept a fixed 2 seconds
then curled once. The first real connection this fresh process makes to
Neon measured close to 3 seconds (a genuine first-connection cost, not a
bug — pool setup + SSL handshake on a cold pool, distinct from #109's
autoSelectFamily issue). 2s wasn't enough. Same shape of mistake as
#108's uptime-monitor timeout — a fixed, too-short wait misread a slow
success as a failure — different layer this time (a deploy script instead
of an external monitor). Fixed by replacing the fixed sleep with a
10-second retry loop (1s between attempts, stops as soon as one succeeds).

**Second, smaller thing caught in the same log output:** `pm2 start/reload
... --env production` was warning `Environment [production] is not
defined in process file` on every run. The config's `env` block already
sets `NODE_ENV`/`NODE_OPTIONS` unconditionally — the `--env production`
flag only does anything if a matching `env_production` key exists, which
it never did, so the flag was pure noise. Dropped it from `deploy.sh` and
from the ecosystem file's own usage comment.

**Confirmed after both fixes:** re-ran `deploy.sh` again — migrations
apply (already-applied, correctly no-op), PM2 reloads clean, health check
passes within the retry loop, script exits 0. This is the first time the
actual backend has served a real request from the VPS, connected to the
live production database, entirely independent of Render.

Not yet done: `pm2 startup` (reboot survival), `pm2-logrotate`, and Nginx
+ certbot in front of this — still ahead in `Docs/VPS_SETUP.md`. Nothing
is reachable from outside the VPS yet; this was verified over `localhost`
on the box itself.

---

### 111. VPS reboot-survival confirmed; Nginx live and reachable from the public internet over HTTP ✅

Continuation of #109/#110, same session.

**`pm2 startup` + `pm2 save`, then actually tested, not assumed working:**
rebooted the VPS for real, waited for it to come back, and checked —
`theolan-api` was already `online`, 0 restarts, `/health` returned
`database: healthy` with no manual intervention at all. This is the actual
guarantee this whole VPS effort was for (see the "Downtime" section of the
Cutover Inspection report and the Kubernetes/multi-instance discussion):
the app survives its own process crashing (PM2) and now also survives the
whole machine restarting (systemd + `pm2 save`), which a crash-only
restart policy does not cover on its own.

**`pm2-logrotate` installed** (`max_size 20M`, `retain 7`) — PM2's own log
files grow forever otherwise, which matters more on a 50GB disk than it did
in the abstract.

**Nginx: DNS for `api.theolanalumint.co.ke` isn't pointed yet** (checked —
`nslookup` returns NXDOMAIN), so the full config in `backend/deploy/
nginx-api.conf` can't go live as-is: its HTTPS server block references
certificate paths that don't exist until certbot issues one, and certbot's
HTTP-01 challenge itself needs the domain resolving here first. Deployed an
interim HTTP-only version instead (same upstream, same proxy headers, no
HTTPS block) — not committed to git, since the committed file is the
correct target state once a real cert exists, not this transitional one.

**Verified genuinely end-to-end, not just on the box:** `curl` from outside
the VPS entirely (a different machine, over the real public internet) with
`Host: api.theolanalumint.co.ke` against the VPS's public IP —
`{"status":"ok",...,"database":{"status":"healthy"}}`, 200, 0.38s. That
request crossed the firewall, matched Nginx's `server_name`, proxied to
PM2, hit production Neon, and came back — everything except DNS itself and
TLS.

**What's left, entirely non-code from here:**
1. Add an `api` A record for `theolanalumint.co.ke` → `102.68.86.114` in
   HostAfrica's DNS management (client's own action — this is their DNS
   account).
2. Once that resolves, run `certbot --nginx -d api.theolanalumint.co.ke` —
   this both issues the certificate and rewrites the Nginx config in place
   to the full HTTPS version (matching the file already committed at
   `backend/deploy/nginx-api.conf`).
3. Only then: update `CORS_ORIGIN`/`FRONTEND_URL` on the VPS and
   `VITE_API_BASE_URL` on Vercel, re-test M-Pesa's callback URL, and the
   cutover itself is just those env var flips — everything upstream of that
   has now been proven to actually work.

---

### 112. `api.theolanalumint.co.ke` is live over HTTPS with a real certificate ✅

Direct continuation of #111. Client added the `api` A record in HostAfrica
DNS (`102.68.86.114`) themselves.

**Checked propagation properly before spending a certbot attempt on it** —
4 independent public resolvers (Cloudflare, Quad9, OpenDNS, and HostAfrica's
own authoritative `ns1.host-ww.net` directly) all returned the correct IP.
Google's 8.8.8.8 alone kept returning `NXDOMAIN` — a stale negative cache
from a lookup made earlier in this same session, *before* the record
existed, not a sign anything was wrong. Proceeded on the other four rather
than wait out Google's specific negative-cache TTL.

`certbot --nginx -d api.theolanalumint.co.ke --non-interactive --agree-tos
--redirect`, notification email set to the business Gmail (matching every
other service account in this project) — succeeded first try. Cert expires
2026-12-10; certbot's own systemd timer for renewal was already installed
alongside the package.

Certbot edits the *live* config in place rather than replacing it, and the
version it had to work with was #111's interim HTTP-only one (missing gzip,
the `/health` access-log suppression, and the specific proxy timeouts from
the real committed file). Swapped in the actual `backend/deploy/
nginx-api.conf` from git immediately after — confirmed its hardcoded
certificate paths matched exactly what certbot had just created before
reloading, rather than assuming the placeholder paths were right.

**Verified against the real domain, not just the VPS's IP:** local DNS
resolver here hadn't caught up yet (separate from the 4 resolvers checked
above — expected, not a repeat of the same issue), so used `curl --resolve`
to pin the hostname to the known IP without waiting on that. Confirmed:
- `https://api.theolanalumint.co.ke/health` → 200, valid certificate
  (curl validates TLS by default; this was not run with `-k`), `database:
  healthy`.
- `http://api.theolanalumint.co.ke/health` → 301 to the `https://` URL.

`certbot renew --dry-run` kicked off to confirm auto-renewal actually works
before trusting it — result pending, follow-up entry once it returns.

**What's left is now genuinely just the cutover itself:** update
`CORS_ORIGIN`/`FRONTEND_URL` on the VPS, `VITE_API_BASE_URL` on Vercel,
re-test the M-Pesa callback, and decommission Render. No infrastructure
work remains before that.

---

### 113. Certbot renewal verified for real; two more copies of the wrong double-L domain found and fixed in live env vars ✅

**`certbot renew --dry-run` completed:** `Congratulations, all simulated
renewals succeeded` — auto-renewal genuinely confirmed working, not just
assumed because certbot's installer says so.

**Checking the VPS `.env` before touching it for the actual cutover
surfaced two more copies of the known-wrong `olanallumint.co.ke` (double-L)
domain**, carried over verbatim from Render's environment (mirroring Render
exactly was deliberate per audit #109-111, but nobody had actually
re-examined the values themselves since):
- `SAFARICOM_CALLBACK_URL=https://api.olanallumint.co.ke/api/v1/payments/
  mpesa-callback` — pointed at a domain that was never going to receive a
  real Safaricom callback, on either the old or new backend. Low urgency
  today only because `SAFARICOM_ENV=sandbox` and M-Pesa is still dormant in
  the UI (per the earlier M-Pesa work), but wrong regardless of urgency.
- `CORS_ORIGIN` included `https://olanallumint.co.ke` as an allowed
  origin — harmless (an extra unused allow-list entry, not a hole), but
  wrong.

**Fixed both** with a backed-up `.env` (`cp .env .env.bak-<timestamp>`
before editing — reversible) and `sed`, correcting the domain spelling in
place. `FRONTEND_URL` deliberately left untouched — it still correctly
points at the working `theolan-web-app-qour.vercel.app`, and changing it to
the custom apex domain now would break every invite/reset-password link
generated in the meantime, since that domain isn't confirmed live for the
frontend yet (still returns connection-refused — see the SEO section of the
Cutover Inspection report).

**`pm2 reload` warned `Use --update-env to update environment variables`**
— worth understanding, not just dismissing: that warning is about PM2's own
cached copy of the env it was first started with. It does **not** apply
here, because `server.js` calls `dotenv.config()` itself and reads the
physical `.env` file fresh on every process start — confirmed directly:
the reload's own startup log showed the corrected
`https://theolanalumint.co.ke` in the CORS origins list, not the stale
value. A brief `502` appeared in a curl run right at the reload's restart
gap (SIGINT logged, new process logged ~6s later) — same false-alarm shape
as #108 and #110, not a real failure; confirmed healthy again seconds
later.

**Also visible in the logs at this point:** automated bot scans already
hitting the new public IP/domain (`GET /.env`, `GET /.git/HEAD`,
requests with no `Host` match) — normal internet background noise for any
newly-public IP, correctly returning 404 with nothing exposed. Not an
incident, just confirmation the server is genuinely internet-reachable and
already being probed the way every public IP is.

**What's left is exactly one action, and it's the client's:** set
`VITE_API_BASE_URL=https://api.theolanalumint.co.ke/api/v1` on Vercel and
redeploy (Vite bakes this in at build time — changing the dashboard value
alone does nothing until a new build runs). Once that's live, a real smoke
test against the production frontend is next, then `FRONTEND_URL` can
follow once the frontend's own custom-domain DNS is confirmed working.

---

### 114. Cutover live and verified end-to-end — production frontend is genuinely calling the VPS backend ✅

Client set `VITE_API_BASE_URL=https://api.theolanalumint.co.ke/api/v1` on
Vercel (as `Config`, not `Secret` — Vercel won't let a `Secret`-typed
variable convert in place, so the existing one was deleted and recreated
with the right type) and redeployed.

**Verified in three independent layers, not just "the deploy succeeded":**
1. Pulled the live production JS bundle directly (`curl` the deployed
   `index-*.js`) and grepped it for either backend's URL — found
   `https://api.theolanalumint.co.ke/api/v1` baked in, no trace of the old
   Render URL. Confirms the build actually picked up the new value.
2. Loaded the real production site (`theolan-web-app-qour.vercel.app/
   products`) in a live browser session — real catalogue data rendered
   (23 products, real names and KES prices), which only happens if some
   backend actually answered.
3. That still isn't proof of *which* backend, or that CORS actually
   accepted the cross-origin call — checked the VPS's own PM2 logs
   directly and found the real request: `GET /api/v1/products?limit=12&
   offset=0 → 200, 963ms`, from the browser session that just loaded the
   page. This is the only one of the three checks that can't be fooled by
   a stale cache or a coincidence — the backend's own log recording the
   request is what actually closes the loop.

Cutover is live: the production frontend now serves real customer traffic
through the VPS backend, not Render. Render can be decommissioned once
this has run for a comfortable observation period with no surprises —
not deleted today off the back of one successful page load.

Still open, unrelated to this cutover: `FRONTEND_URL` on the VPS (waiting
on the frontend's own custom-domain DNS), the SEO/DNS items from the
Cutover Inspection report, and the standing branded-SMS-sender-ID item.

---

### 115. `theolanalumint.co.ke` itself is live — the actual business domain, not just the API subdomain ✅

Client asked for proof the site is actually reachable by a customer typing
the real domain in, not the raw Vercel URL. It wasn't yet: DNS pointed at
Vercel's IP, but the domain had never been added inside the Vercel
*project's* own domain settings — a separate step from DNS, and the gap
that was actually blocking this the whole time.

**First attempt landed backwards.** Client added both domains in Vercel but
connected `www.theolanalumint.co.ke` to Production and set the bare apex to
redirect to `www` — the opposite of what's already baked into the code.
`index.html`'s canonical tag, Open Graph tags, and the `LocalBusiness`
JSON-LD all declare the bare `theolanalumint.co.ke` (no `www`) as canonical;
having `www` be the real site would have fought that on every page. Caught
from the screenshot before any DNS work was done on top of it, and swapped:
apex → Production, `www` → 308 permanent redirect to apex.

**DNS still showed "Change Recommended" on both after the swap** — not
because anything was broken (Vercel's own message: "the legacy records...
will continue to work"), but because it now recommends a newer IP range.
Updated anyway rather than leave a permanent nag: apex `A` record
`76.76.21.21` → `216.198.79.1`; `www` `CNAME` (was pointing at the apex
domain itself, a leftover from the original placeholder zone) → the
project-specific target Vercel's own panel gave
(`9138e1555c795765.vercel-dns-017.com`). Both cleared to "Valid
Configuration" once propagated; Vercel issued its own certificates
automatically — no certbot involved on this half, unlike the API subdomain.

**Verified the same way as every other step in this cutover — not from the
dashboard's checkmarks:**
- `curl https://theolanalumint.co.ke/` → `200`, real page `<title>`.
- `curl https://www.theolanalumint.co.ke/` → `308` to the apex URL.
- Loaded `https://theolanalumint.co.ke/products` in a live browser session
  — real catalogue data rendered.
- Checked the VPS's own PM2 logs directly for that exact request: two
  `GET /api/v1/products` hits, both `200`, from that browser session. This
  is what actually proves the real business domain's frontend is talking to
  the real VPS backend, CORS included — not just that two independent
  systems each happen to work in isolation.

The site is now genuinely reachable, functional, and secured at the actual
business address a customer would type or find.

---

### 116. Sitemap had a real bug: wrong XML namespace, found by Google Search Console ✅

Client submitted `sitemap.xml` to Search Console after verifying the
domain (DNS TXT record, "Domain name provider" method). First submission
showed `Couldn't fetch` — checked headers, `Content-Type`, and content with
both a plain `curl` and one spoofing Googlebot's exact user-agent; all
came back clean, so treated it as a stale first-attempt timing artifact
(the DNS/SSL work had all landed within the same hour) and had the client
resubmit rather than chase a phantom problem.

**The resubmit surfaced a real, pre-existing bug the first check couldn't
have caught:** "Sitemap can be read, but has errors — Incorrect namespace,"
pointing at line 7, the `<urlset>` tag. `frontend/public/sitemap.xml`
declared `xmlns="http://www.sitemap.org/schemas/sitemap/0.9"` — the
official sitemap protocol namespace is `sitemaps.org` (plural), not
`sitemap.org`. A one-character typo, present since this file was written,
that a browser or `curl` will never flag (the XML is well-formed either
way, and no traffic before now had a validator strict enough to notice) —
found only because Google's own sitemap parser checks the declared
namespace against its exact expected value.

Fixed the single character. `npm run build` clean. This is a static file
served directly by Vercel — no deploy step beyond the normal push-to-`main`
auto-deploy already in place.

Once Vercel picks this up, resubmitting in Search Console should move past
"has errors" — all 9 URLs were already being discovered correctly even
with the wrong namespace, so this was a validation-strictness issue, not a
content or reachability one.

**Confirmed after resubmission:** "Sitemap processed successfully," 9/9
pages discovered, no errors. Google Search Console setup is fully closed
out — domain verified (DNS TXT), sitemap submitted and clean. Indexing
itself now runs on Google's own schedule, outside anything this project
controls.

---

### 117. Google Business Profile claimed and verified ✅

Last item from the Cutover Inspection punch list. Client claimed and
verified "The Olan Alum-int Ltd" on Google Business Profile — category
"Glass & mirror shop," phone and location matching the site's own
`LocalBusiness` JSON-LD (`index.html`). Verified instantly (no postcard
wait needed for this account).

Not this project's code to finish, but worth tracking since it was raised
as part of the same SEO effort: profile strength shows incomplete (photos,
full service list, description still to fill in) and the review-request
link is available but unused until real customers are asked. Both are the
client's own ongoing action, not a one-time setup step.

This closes every item from the original readiness report's punch list
that was actionable without further real-world waiting (DNS, PM2/Nginx,
uptime monitor, dependency/security fixes, sitemap, Search Console, GBP).
Remaining open items are all either standing (branded SMS sender ID) or
inherently slow (Google indexing/ranking, accumulating real reviews).

---

### 118. Production data cleaned up: two months of test accounts and orders cleared, one admin login retained ✅

Client wanted "a clean slate" and a single admin login ahead of real
customers using the live site. This touched the **production** database
directly — the one now actually serving traffic since the cutover — so
treated with the same care as every infra change this session: investigate
first, confirm scope explicitly, snapshot before writing, verify after.

**Investigated before assuming anything.** Queried the real data rather
than guess from memory: 2 admin accounts, 4 client accounts, 4 orders, 16
bookings, 13 payment records, 23 products, 60 gallery photos. Checked which
client accounts actually had orders/bookings attached, and it turned out
almost everything traced back to one account — "John Murphy," phone
`+254713211010` — which is the client's own phone number (matching the
M-Pesa payment for the VPS earlier this session) under a fake test name.
Two other accounts ("Fredrick Omondi" / "Fredrick Omondi Olang'") used the
business's own published contact numbers and looked genuinely ambiguous —
asked rather than assumed, and one of them turned out to be real, with a
real upcoming booking.

**Checked the actual foreign-key rules in the live schema before writing
anything**, not recalled from memory — this caught a real blocker in
advance: `gallery_photos.uploaded_by` has `NO ACTION` on delete, and the
admin being removed had uploaded one gallery photo. Deleting that admin
without handling it first would have either failed outright or (worse)
silently left a gallery photo attributed to a deleted user. Reassigned it
to the remaining admin as the first statement in the transaction.

**Snapshotted the production branch before writing**
(`pre-cleanup-2026-09-12-remove-test-accounts`) — a free, reversible safety
net for an operation with no other undo.

**Executed as one atomic transaction** (7 statements: reassign the gallery
photo, delete the 13 test payments, delete the 4 test orders, delete the
test-account users in dependency order, delete the extra admin) — all-or-
nothing, verified with a fresh count query afterward rather than trusting
a clean exit:

| | Before | After |
|---|---|---|
| Admins | 2 | 1 (Derrick Omwanza) |
| Clients | 4 | 1 (the one confirmed real) |
| Orders | 4 | 0 |
| Bookings | 16 | 1 |
| Payments | 13 | 0 |
| Products | 23 | 23 (untouched) |
| Gallery photos | 60 | 60 (untouched, correctly attributed) |

No code changed. This is a data-only entry, recorded here because the rest
of this project's history lives in this file and a change of this size to
production data belongs in that same record.

---

### 119. Login/signup: the whole page scrolled away, header included — fixed ✅

Client's own read of the live site: on both auth pages the entire page
(logo/header included) scrolled together with the form, which felt
unpolished on signup, and login — a genuinely short form — had no reason
to scroll at all on any real screen size.

**Root cause:** `AuthLayout.jsx` used `min-h-screen` with header, form, and
footer flowing in one column — completely ordinary until the form was
taller than the viewport, at which point everything scrolled as one unit,
carrying the header off-screen with it. Same category of layout bug as the
dashboards' original `min-w-0`/`min-h-0` gaps (audit #55) — a container
that grows with its content instead of owning a fixed frame with one
scrollable region inside it.

**Fixed** by switching to the same shape already proven correct on
`AdminLayout`/`ClientLayout`: `h-dvh overflow-hidden` on the shell, header
and footer `flex-shrink-0` so they're never the thing that gets squeezed,
and only `<main>` (`flex-1 min-h-0 overflow-y-auto`) scrolls. Vertical
centering uses `my-auto` on the inner wrapper rather than `items-center` on
the flex parent — deliberately, since centering an overflowing flex child
is a well-known bug where the browser clips it from both ends instead of
leaving it scrollable from the top; `my-auto` degrades cleanly to
top-aligned-and-scrollable exactly when content doesn't fit.

**Verified empirically, both pages, mobile and desktop — not assumed from
reading the CSS:**
- Login: zero scroll (`main.scrollHeight === main.clientHeight`) confirmed
  from 1366×768 down to 360×600 — the realistic low end for a phone in
  portrait. One follow-up trim was needed to get there: `main`'s own
  padding was cut from a flat `py-8` to `py-4 sm:py-8`, closing a 12px gap
  found by measuring the actual overflow at the tightest size tested
  rather than guessing at spacing.
- Signup: header and footer confirmed to stay visually pinned while
  scrolling through the form on both a phone-sized and laptop-sized
  viewport — screenshotted mid-scroll to confirm, not inferred from the
  CSS alone.
- Checked and disclosed the honest limit rather than hidden: extreme
  phone-landscape heights (well under 400px) still fall back to an
  internal scroll on login specifically, since the header alone doesn't
  leave enough room otherwise. Accepted as a reasonable degradation for a
  rare orientation to log in from, rather than shrinking the logo or type
  to chase a case that's unlikely to matter in practice.
- Confirmed live on production against the actual deployed bundle (not the
  previous one — the first propagation check caught a stale cached bundle
  before the real one had rolled out, worth re-checking rather than
  trusting the first "it changed" signal).

No backend involved. `npm run build` clean.

---

### 120. Password reset OTP boxes silently dropped a pasted code ✅

Found while the client was actually resetting their own password (the
login investigation two messages up — the account existed and was active,
so the login failure was a genuine forgotten password, confirmed once
reset worked). Copying the 6-digit code from the email and pasting it into
the OTP boxes only kept the last digit — each box's `onChange` did
`value.slice(-1)`, and nothing intercepted the paste to spread it across
all six.

`OtpPage.jsx` (signup phone verification) already solved this correctly.
`ResetPasswordPage.jsx`'s OTP boxes were a separate, later implementation
that never got the same fix. Copied the identical pattern: an `onPaste` on
the first box strips non-digits, distributes up to 6 characters across the
inputs, and focuses the last one filled. Added `autoComplete="one-time-
code"` and per-box `aria-label`s to match `OtpPage.jsx` while touching this
block anyway.

Verified by dispatching a real `ClipboardEvent` in the browser (not just
reading the code) — pasting "177308" filled all six boxes correctly,
screenshotted to confirm visually too. `npm run build` clean.

---

### 121. No favicon was declared, so Google and every browser tab showed a generic globe ✅

Client shared a Google result for the site: the round icon beside the URL
was a grey globe instead of the logo.

**Root cause:** `index.html` had no `<link rel="icon">`, and `public/` had no
favicon file. Browsers fall back to requesting `/favicon.ico`, which does not
exist — but Vercel's SPA rewrite answers *every* unmatched path with
`index.html`. Confirmed by `curl -I`: `200 OK`, `Content-Type: text/html`,
`Content-Disposition: filename="index.html"`. A 200 that is not an image, so
nothing rendered and the "OK" status hid the problem.

**Fixed** by declaring `rel="icon"` and `apple-touch-icon` pointing at the
existing `/images/logo.png` (206×206 PNG) instead of generating a new asset.
Verified it serves as a real `image/png`. Google refreshes its own cached
favicon on its own crawl schedule (days to a couple of weeks), so the search
result will not change immediately.

---

### 122. Homepage slideshow: two cards reused another card's image, and one card led to an error ✅

Client noticed "Aluminium Fabrications" and "Stainless Steel Railings" showed
the same photo and asked for a suitable image for the former.

**Audited the whole `products` array in `HomePage.jsx` rather than just the
reported pair.** Two duplicate pairs, not one:
- Aluminium Fabrications and Stainless Steel Railings — same railings photo
  (reported).
- Windows and Doors — same floor-to-ceiling sliding-*door* photo (not
  reported; the Windows card was showing a door). Four window photos already
  existed in `public/media/product_page/` (added Jul 18, after the homepage
  mapping was written), so no new asset was needed: Windows now uses
  `window-sliding-2panel-black.png`.

**A worse bug behind the reported one.** The Aluminium Fabrications card
linked to `/products?category=aluminium_fabrications`. The API rejects that
value (`VALIDATION_ERROR`, allowed list excludes it) — confirmed against the
live endpoint, and in the browser it showed "Failed to load products. Please
try again later." `data/taxonomy.js` already documents why:
`aluminium_fabrications` is a booking *service type*, not a product or gallery
category — the same mistake fixed earlier on the Gallery pages, with this
homepage card the last leftover. No products or gallery photos exist under it.

**Where the card now goes.** Proposed the quote page first, then checked:
`QuotePage` prices catalogue products per square metre and has no fabrication
item, so it cannot quote custom work. `BookingPage` lists Aluminium
Fabrications as a service and custom work starts with a site visit, so the
card links to `/booking` (via a new optional `to` on the card data; other
cards keep the category link). A follow-up could add `?service=` preselection
to the booking form — not done, since it touches the booking flow.

**New image.** Prompt written to match the existing set (photoreal, portrait
2:3, bronze/champagne finishes, calm lower third because the card puts a dark
gradient and title over the bottom ~40% and crops to a near-square). The
generator's "Made with AI" badge sat in the top-right sky corner and clipped a
sliver of the wall's diagonal edge. Removed with `sharp` in a scratch folder
(not a project dependency): sky rebuilt from a quadratic gradient fitted to the
surrounding sky pixels; the hidden stretch of wall edge fitted from 50 visible
edge points (max residual 0.8px) and its highlight rim cloned from the visible
part of the same edge. The first pass left a slightly wobbly edge — caught by
viewing the corner at 3× and redone. Saved as
`aluminium-fabrications-facade.webp` (1024×1536, 189KB) rather than PNG: the
existing PNGs are palette-quantised, which would band on a photographic sky,
and a full-colour PNG would be ~10× larger.

**Verified** in a real browser locally, then on production: all 11 homepage
cards have unique images (script check, zero duplicates), the new image serves
as `image/webp` with the exact byte size, clicking the card opens "Schedule a
Site Visit", no console errors. `npm run build` clean.

**Follow-up to #122 — booking preselection (done).** `BookingPage` now reads
`?service=` and seeds `form.service_type` from it, and the homepage card links
to `/booking?service=aluminium_fabrications`. The value comes from the URL, so
it is checked against `SERVICE_TYPES` and ignored if it does not match — the
form then starts empty exactly as before. Note the allow-list is service types,
not product categories: `curtain_walls` (category) does not match
`curtain_wall` (service type), which is the same mix-up that broke the card in
the first place.

Tested in a real browser, not by reading the code: valid value → one tile
highlighted of 13 and Continue advances with no "Select a service type" error;
a made-up value and the category spelling `curtain_walls` → nothing selected; a
plain `/booking` visit → starts empty and a manual pick still works. Then
end-to-end on production by clicking the actual card. Two of my own test
scripts were wrong along the way (one tested an in-page URL change that the form
never re-reads; one navigated away before returning its result) — both were
redone properly rather than counted. Not done: other homepage cards still go to
the product catalogue, since they are real product categories.

---

### 123. Quotation/invoice logo was too small to read — improved, but the real fix needs the client's original file ✅ (partial)

Client feedback: the logo on quotations and invoices "is not that clear."

**Diagnosis, from rendering the actual documents rather than guessing.** Built
sample quotation/invoice PDFs through the real template and viewed them at
zoom. The logo was drawn in a 44pt box beside an ~105pt-tall company block, so
it read as a small smudge and its wordmark ("THE OLAN / ALUM-INT LTD") was
unreadable. Two compounding causes:
1. **Only 47% of the logo file is artwork.** The file is 206×206 but the art
   is 137×145px; the rest is transparent padding — so the 44pt box showed a
   mark only ~30pt wide.
2. **The source itself is 206px.** Every version in git history (June onward,
   both the `.jpg` and `.png`) is 206×206, so a larger original has never been
   in this project. No amount of code can add detail that was never supplied.

**Fixed as far as the source allows.** Added `backend/src/assets/logo-document.png`
— the same logo with the padding trimmed and upscaled 3× (Lanczos + light
sharpen; 429×453) — and draw it 84pt tall, matching the company block's
height. The box is sized from the file's own PNG header, so replacing the file
with a true high-resolution logo of any aspect ratio needs no code change. The
original `logo.png` is untouched. Wordmark now legible; edges are still
somewhat soft because the source is. Cost: PDFs grew from ~35KB to ~179KB
(fine for an email attachment).

**Same commit, my miss from earlier:** the header still printed both raw Gmail
addresses even though the decision was "use info@ everywhere" — my earlier
sweep covered the frontend only. Now `info@theolanalumint.co.ke`. Other backend
hits (`emailService`, `contactService`) are only fallbacks for env vars that
are set correctly in production, so left alone.

**Quotations, invoices and receipts share one template**, so all three are
fixed by this. **Not touched, deliberately:** 3 documents already emailed to
customers (`OQ-0001`, `OI-0001`, `OI-0002`) keep the frozen Cloudinary copy
they were sent with — issued records shouldn't be silently rewritten. The 4
drafts/void regenerate on demand and pick up the new look. Re-issue if the
client wants new-looking copies.

**Verified, including production.** Rendered before/after through the real
template and compared at zoom; invoice checked too; full backend suite 73/73.
Deployed to the VPS (`deploy.sh`, health check passed) and then rendered a
quotation *with the code running on the VPS* — identical output, byte-for-byte
the same file size as local. Test tooling notes: my first PDF rasteriser
(pdfjs + @napi-rs/canvas) segfaulted, so I viewed PDFs with PDF.js in the
browser pane instead; temporary render script removed from the repo and from
the server afterwards.

**Still open — needs the client:** the original logo as a vector (`.svg`,
`.ai`, `.eps`, or a PDF) or a PNG at least ~1000px wide, from whoever designed
it. That is the only way to get truly crisp results, in documents *and* on the
website (whose header logo and favicon come from the same 206px file).

---

### 124. Homepage slideshow cards were blank on a fresh visit or refresh — fixed ✅

Client report: on the phone, the slideshow images are blank when you refresh the
homepage and scroll to that section; they show up after a wait, or when touched.

**Diagnosis — what I could and could not reproduce.** I cannot throttle the
network in this environment, so I did not reproduce the slow phone connection
itself. What I measured on the live site instead:
1. **Weight.** The 11 cards loaded **6.1 MB** of images — every one a
   1024×1536 file shown at ≤384px wide (the "8-bit colormap" PNGs from the
   original set, plus the new facade WebP).
2. **Lazy loading.** Every card image was `loading="lazy"`, so on a phone each
   image started downloading only as the section neared the screen — all
   together, all heavy. (On desktop Chrome, on a fast link, the browser fetched
   them early anyway, which is why this is not obvious on a laptop.)
3. **Caching.** Vercel served them with `Cache-Control: max-age=0,
   must-revalidate` (confirmed with `curl -I`), so on *every refresh* the
   browser had to ask the server about each file before it could show it — even
   though it already had it. The hashed JS bundle has the same header, so this is
   site-wide, not specific to these images.
The "shows when I touch it" symptom fits: `.carousel-container:hover` pauses the
animation, and on a touch screen a tap counts as hover, so the cards stop moving
and the still-arriving images get time to appear.

**Fix (frontend only).**
- Right-sized WebP copies for the cards only — `frontend/public/media/
  home_cards/`, short side 768px (covers a 2× phone screen), quality 74 —
  **6.08 MB → 0.51 MB (92% smaller)**. Checked the two most at-risk files (fine
  tile veining, smooth ceiling gradients) by eye: no banding or blockiness. The
  originals in `media/product_page/` are untouched (the catalogue uses them).
- Each filename carries a content hash, so it can be cached forever safely: if an
  image is ever changed, its filename changes.
- `vercel.json`: `Cache-Control: public, max-age=31536000, immutable` for
  `/media/home_cards/*`. Rule merges with the existing security-headers rule —
  confirmed on production that HSTS and `nosniff` are still sent.
- `HomePage.jsx`: removed `loading="lazy"` from the card images (they're ~50KB
  each now, and the strip scrolls itself); added `decoding="async"`.

**Verified.** Built clean; in a phone-sized layout locally, all 22 card images
(the strip is duplicated for the loop) were loaded and decoded on arrival while
the section was still below the fold, none lazy, no console errors. Then on
production after a real reload (`navigationType: "reload"`): all 11 card files
served **from cache with no network request**, 22 of 22 painted at once — while
`logo.png` (old headers) still made a 300-byte revalidation round trip, the exact
cost each card used to pay.

**Not done, and worth knowing:**
- No slow-network simulation — the evidence is the payload/caching numbers and
  the zero-network refresh, not a measured phone-on-3G before/after. The first
  visit on a slow connection still has to download ~0.5MB, just no longer 6MB.
- The same `max-age=0, must-revalidate` applies to the site's JS/CSS bundles and
  its other images. A one-line rule for the hashed `/assets/*` files would make
  every repeat visit faster site-wide. Not done because it wasn't the complaint.
- The catalogue pages still use the large original images.
- The touch-pauses-the-carousel behaviour is unchanged.

---

### 125. Catalogue pages loaded ~7 MB of images per page; repeat visits re-checked every JS/CSS file — fixed ✅

Follow-up to #124, which listed both as open.

**Diagnosis (measured on production).** `GET /products` returns 23 products, each
pointing at `/media/product_page/<name>.png` — 1024–1536px PNGs of 0.36–0.92 MB,
shown in slots ≈340×256px. Page 1 (12 products) is **6.74 MB** of images; all
23 are ~14 MB. Vercel served them, and the hashed JS/CSS bundles, with
`max-age=0, must-revalidate`.

**Fix (frontend only — the database is untouched).**
- `frontend/public/media/catalogue/` — 800px-wide WebP (q74) copies of all 37
  bundled photos, content-hashed filenames: **21.1 MB → 1.8 MB (92% smaller)**.
  Compared originals against copies side by side for the three smallest outputs
  (14–15 KB, smooth surfaces) and a detailed one (glass-wall fittings): no visible
  difference.
- **Why a lookup and not a data migration.** `frontend/src/data/catalogueImages.js`
  maps each original path to its copy, applied by `utils/catalogueImage.js` at the
  moment of display. The `products.image_url` values, the admin form (which sends
  `image_url` back to the API — rule 7) and any old link keep working, and there
  is no ordering hazard between the Vercel deploy and the manual VPS deploy.
  Anything not in the map (Cloudinary uploads, placeholder) passes through
  unchanged. Wired into `ProductsPage` (cards + modal) and the two admin
  thumbnails. **If a new bundled photo is added, add it to the map** — otherwise
  it simply displays at full size, nothing breaks.
- The originals in `media/product_page/` are kept (they are what the DB stores).
- `vercel.json`: `Cache-Control: public, max-age=31536000, immutable` for
  `/media/catalogue/*` and for `/assets/*` (Vite emits content-hashed filenames
  there, so a changed file always gets a new URL).

**Verified.** Build clean. Locally against the real API data: 12/12 catalogue
images decoded, all from `/media/catalogue/`, **zero** requests for
`/media/product_page/`, 12 files = 0.69 MB (was 6.74 MB for the same page).

**Verified on production** (`theolanalumint.co.ke`, after Vercel deployed):
`curl -I` on a catalogue WebP and on the hashed JS and CSS bundles shows
`Cache-Control: public, max-age=31536000, immutable` with HSTS/`nosniff` still
present; `index.html` is still `max-age=0, must-revalidate` (it must be, or
visitors would never see new deploys). Real reload of `/products`
(`navigationType: "reload"`): 12/12 cards painted, 0 `product_page` requests; first
load pulled the 12 new files (0.71 MB); the **next reload cost 0 bytes** for
them. The JS/CSS bundles showed 0 bytes on reload once stored under the new
headers — bundles a browser cached *before* this deploy revalidate (300 bytes)
one last time, then stop. That transition was observed, not assumed.

**Not done / caveats.**
- Cloudinary images an admin uploads later are not resized by this — they use
  Cloudinary's own `quality: auto` on upload only. Serving them at display size
  would need a URL transform (`w_800,f_auto`); not done, none exist yet.
- No slow-network simulation, same limit as #124.
- `/assets/*` immutable: after a deploy, a browser holding an *old* `index.html`
  that requests a chunk hash which no longer exists gets the SPA fallback page
  (existing behaviour) — that dead URL is now cached as long as the header
  says. It was already broken; a reload fetches the fresh `index.html`.
- `vitest` is not installed in this checkout, so no unit tests were run.

---

### 126. Uploaded (Cloudinary) images were delivered at full upload size — now requested at display size ✅

Follow-up to #125, which listed it as not done. **Scope correction:** all 23 products
use bundled `/media/` photos (handled in #125); the Cloudinary images are the
**gallery** — 58 items, all on Cloudinary — plus any product photo an admin uploads
later.

**Cause.** `uploadImage` applies `quality: auto` but never resizes, so a photo is
stored, and delivered, at whatever size the admin's phone/camera produced, then
squeezed into a ~400px tile.

**Fix (frontend, display only).** `getGalleryImageSrc(url, width)` in
`utils/galleryMedia.js` inserts `f_auto,q_auto,w_<n>,c_limit` after `/image/upload/`:
best format the browser supports (WebP/AVIF), automatic quality, no wider than
`width`, never upscaled. 800 for grid/featured tiles and product photos (2× a phone
screen), 1600 for the lightbox. Used in `ImageGalleryItem`, `FeaturedProjects`, the
`GalleryPage` lightbox, and — as a fallback after the bundled-photo map — in
`utils/catalogueImage.js`. Passes through unchanged: local paths, videos (posters
already had their own transform), other hosts, and URLs that already carry a
transformation. **Never written back:** the admin forms keep the original
`image_url` (audit #10, #40 — a form must not send altered fields).

**Measured on the live data (57 gallery photos, all returned 200):** 7.18 MB →
2.86 MB (**60% smaller**). That is a modest gain *today*, because the existing
uploads were already small (largest original 270 KB). The larger benefit is
protection: a 4–8 MB phone photo uploaded tomorrow is now delivered at ~50–100 KB
instead of 4–8 MB, with no change to how the admin uploads.

**Verified locally against the real API:** all 20 gallery photos requested with
the transform and painted, none wider than 800px; the lightbox requested `w_1600`
and displayed at the source's own 728px (`c_limit` does not upscale). Helper checked
for plain, already-transformed, video, local, other-host, empty and undefined
inputs. Production check recorded below.

**Caveats.**
- Depends on Cloudinary allowing on-the-fly transformations (it does on this
  account — every transformed URL returned 200). If "strict transformations" were
  ever enabled on the Cloudinary account, these URLs would return 401 and images
  would break; the fix would be to allow `f_auto,q_auto,w_*,c_limit`.
- First view of each size makes Cloudinary generate it (slightly slower once, then
  cached at their CDN). Cloudinary's free tier is metered in shared credits
  (storage, bandwidth and transformations — `HANDOVER_OPERATIONS.md`). Smaller
  deliveries cut *bandwidth*, the credit that grows with visitors; the cost is a
  small number of extra derived files (two sizes per photo). Net effect on credits
  was not measured — I have no access to the Cloudinary usage dashboard.
- Not addressed: the admin gallery/product pages still show the original URL in
  their small thumbnails.

---

### 127. Admin thumbnails loaded full-size images, and every product thumbnail twice ✅

Follow-up to #125/#126 (which listed the admin pages as not done).

**Cause.** The admin Gallery and Products pages used the raw `image_url` for their
tiles and thumbnails: a 48px product thumbnail pulled a 0.4–0.9 MB PNG, and a
gallery tile pulled the full Cloudinary upload. On top of that,
`AdminProductsPage` renders both a phone card list and a desktop table and hides
one with CSS; a hidden image that is not `loading="lazy"` still downloads, so every
thumbnail was fetched **twice** (24 `<img>` for 12 products).

**Fix (frontend, display only).**
- Admin gallery tiles → `getGalleryImageSrc(url, 800)` — deliberately the *same*
  URL the public gallery uses, so a photo seen in one place is a browser-cache hit
  in the other.
- Admin product thumbnails → `catalogueImage(url, 128 | 160)`: bundled photos map
  to the WebP copies (#125); Cloudinary uploads are requested at thumbnail size.
  The form preview uses the default 800.
- Both product thumbnail lists get `loading="lazy"` + `decoding="async"`.
- **Not touched:** what the forms hold and submit. Checked that the edit form's
  `image_url` field still contains the original value
  (`/media/product_page/…png` for a bundled photo, the plain Cloudinary URL for a
  gallery item) — rule 7 (a form must never send altered fields).

**Verified.** Build clean. Real admin login is not something I use, so I mounted
both admin pages in a throwaway harness (deleted, never committed) with an admin
context and only the two read methods stubbed from production's public data:
gallery — 11/11 photos requested with the transform and painted (+1 video poster),
0 "No media available" fallbacks visible; products — 24 thumbnails all `loading=lazy`,
all sourced from `/media/catalogue/`, zero `/media/product_page/` requests, the 12
visible ones painted and the 12 hidden ones stayed unloaded; edit form preview used
the WebP copy while the form value stayed the original.

**Not verified / caveats.**
- Not seen on the live admin site (needs a logged-in admin session). The public
  equivalents of these changes were verified on production in #125/#126.
- The harness pane could not run the browser's own lazy-load scheduling, so "hidden
  thumbnails no longer download" rests on the `lazy` attribute plus standard
  browser behaviour, not on a measured before/after request count.
- The Gallery *edit* form has no image preview (only the URL field), so nothing
  there needed changing; the create form's preview shows a local file, which the
  helper passes through untouched.

---

### 128. "Featured Projects" was not featured anything — the flag did not exist ✅

Started as a performance look at the strip (#125–#127 follow-ups). The strip's speed
was fine (~200 KB after #126); what the measurement exposed was worse.

**Diagnosis (live API).**
`GET /products/gallery?limit=6&featured=true` returned `total: 58` — every photo —
and its six items were **identical** to `?limit=6` with no filter, and identical
to the first six tiles of the main grid directly below it. No `featured` column,
query filter or admin control existed anywhere (`grep -i featured` across backend
and frontend found only the strip itself). `galleryQuerySchema` runs with
`stripUnknown: true`, so the parameter was silently dropped: HTTP 200, wrong data —
the same class as #10 and #40. The component's comment, "Admin controls which
images are featured via backend", described something that had never been built. So
the section was mislabelled, showed the same six photos twice on one page, and the
admin could not change it.

**Decision (asked, not assumed).** Options were: make featuring real / relabel as
"Latest" / remove. The owner chose to make it real.

**Backend.**
- **Migration 22** adds `gallery_photos.featured boolean NOT NULL DEFAULT false` and
  backfills the six newest *published* photos as featured — exactly what the strip
  showed — so nothing changes on screen at deploy. Idempotent (`hasColumn`); the
  backfill runs only when the column is added, so a re-run never overwrites the
  admin's later choices.
- `galleryQuerySchema` accepts `featured` (true / false / omitted) — the model treats
  it as tri-state (`!== undefined`) because `false` ("everything except featured") is
  a real request. Upload and update schemas accept it too (rule 7: the form must not
  send a field the schema drops).
- **Cap of 6** (`MAX_FEATURED_GALLERY`), enforced in `ProductService.assertFeaturedCapacity`
  with a readable 400: *"Only 6 projects can be featured at once. Untick one of the
  featured projects first."* Why a hard cap and not a silent `LIMIT 6`: the grid now
  leaves featured photos out, so a photo featured but not shown in the strip would
  vanish from the page entirely. Drafts count towards the cap (a featured draft would
  become a seventh on publish); an item being re-saved excludes itself. The upload
  controller checks **before** the Cloudinary upload, otherwise a refused save would
  leave an orphaned file.
- `featured` is returned by the list, upload and update responses.

**Frontend.**
- The strip shows the admin's chosen photos; its cards are now **clickable** and open the
  lightbox over the featured set (they were inert `div`s). `GalleryPage` tracks
  `lightboxSource` (grid | featured). Shared `hooks/useFeaturedGallery.js`.
- The **unfiltered** grid asks for `featured=false`, so the strip's photos are not
  repeated. Once a category/finish/search filter is on, featured photos are included —
  otherwise a featured "windows" photo would vanish from the Windows filter. The
  lightbox list uses the identical rule, so `page × 16 + index` still points at the
  right photo (this is why the hiding was not done client-side).
- Admin Gallery: a **Featured** checkbox on the add and edit forms, a gold **Featured**
  badge, and a one-click star on each tile. The update toast now shows the server's
  reason instead of "Failed to update image" — otherwise the cap message would never be
  seen.

**Verified — scratch Postgres 16 (migrated to 21, then 22), local API, real browser.**
- Backfill, predicted first: 10 rows, newest one a draft → expected the 6 newest
  published (r4–r9), not the draft. Result matched exactly.
- Service: `featured=true` → 6 items/total 6; `featured=false` → the rest; a 7th
  featured is rejected and the count stays 6; re-saving an already-featured photo works;
  a featured draft counts; an upload at the cap is rejected and creates **no** row; an
  upload with room succeeds; an upload without the field defaults to false.
- HTTP: `featured=true|false|omitted` behave; `featured=banana` → 400 "must be a
  boolean"; admin PATCH/POST at the cap → 400 with the message; the full edit-form
  payload on an already-featured photo → 200; `featured:"true"` as a string (what
  FormData sends) converts; unauthenticated PATCH → 401.
- Browser: strip = the 6 featured, grid = the other 6 (`featured=false` requested),
  total consistent; filtered view shows all 10 matching and sends no `featured=false`;
  featured card 2 opened as "Image 2 of 6" and the next arrow went to card 3; grid tile 3
  opened the correct photo. Admin: star at the cap → server message and no change;
  un-star → strip/grid update; edit checkbox reflects state; add form default off.
- Existing backend tests (18) still pass — note they are pure-logic and do not exercise
  this code; the evidence above is the ad-hoc DB/HTTP/browser testing, which was **not**
  kept as an automated test (the repo's tests do not use a database).

**Not verified / caveats.**
- A logged-in admin session on the live site was not used; the admin UI was tested against
  a local API and a scratch database with a locally-minted admin token.
- The strip is hidden entirely when nothing is featured (existing behaviour) — an admin
  who unticks all six removes the section from the page.
- Public gallery responses are cached ~15 s, so a change can take that long to appear.

**Deployed and verified on production.** Backend: `deploy.sh` ran migration 22 and
the health check passed. Before the deploy I recorded the six IDs the live strip
showed; after it, `featured=true` returned the **same six IDs in the same order**
(backfill did what it promised — nothing visibly changed). Counts: featured 6 +
not-featured 52 = 58 total; `featured=banana` → 400; unauthenticated PATCH → 401.
Frontend (Vercel): the live page requests `featured=true` for the strip and
`featured=false` for the grid; 6 clickable cards; **0 photos in common** between the
strip and the 16 grid tiles; clicking card 2 opened the lightbox as "Image 2 of 6"
showing that card's photo. The admin UI was not exercised on the live site (no admin
session used) — see above.

---

### 129. Automated tests for the featured cap — and they found a bug in #128 ✅

Follow-up to #128, whose verification was ad-hoc (scratch database, HTTP, browser) and
left nothing behind that would catch a regression.

**Tests.** `backend/tests/galleryFeatured.test.js` — 27 tests, no database needed
(the repo's suites don't use one): the service runs with `ProductModel` stubbed, the
model runs against a fake knex builder that records its `where` calls, the
controller runs with a fake `req/res/next` and a mocked Cloudinary module (jest ESM:
`jest.unstable_mockModule`). They pin: the cap is 6 and equals the frontend's
`FEATURED_LIMIT` (read from the hook file, so the two cannot drift); refusal at and
above the cap with a 400 and the readable message; a photo being re-saved excludes
itself; un-featuring and edits that don't touch `featured` never hit the cap;
an over-cap upload creates nothing and reaches Cloudinary **never**; the featured
filter is tri-state (`false` ≠ "no filter") on **both** the rows and the count query;
`featured` survives the Joi schemas (rule 7); `"true"` as a string, as FormData sends it,
is converted.

**Do they actually fail when the code breaks?** Checked by mutation: 11 deliberate bugs
were introduced one at a time into the real code — falsiness check instead of
`!== undefined`, `>` instead of `>=`, no self-exclusion, upload skipping the check,
checking the cap when un-featuring, count query unfiltered, cap changed to 7, cleanup
removed, early check removed, `featured` dropped from each Joi schema — and each was
caught by at least one test; the files were restored after each run and confirmed clean.

**The bug they found (in my #128 change).** Writing the controller test showed that the
upload handler's early cap check (added so a refusal happens *before* the Cloudinary
upload) threw **before** the `try/finally` that deletes the temp file. Multer has already
saved the upload to `backend/uploads/` by then, so every refused featured upload left its
file (up to 50 MB for a video) on the VPS disk. The `validate(...)` call directly above
had the same leak for any invalid form — pre-existing. Fixed with a small
`discardTempFile()` helper wrapping both; two tests cover it (cap refusal, invalid
fields) and fail if the call is removed.

**Not covered / caveats.**
- The fake knex builder proves the right `where` calls are made, not that Postgres
  executes them as intended; that was verified separately against a real database in #128.
- The frontend has no tests here (vitest is not installed in this checkout), so the
  strip/grid/lightbox behaviour remains verified by browser testing only.
- **Same leak still exists in `createProduct`** (validation runs before its temp-file
  cleanup). Not touched here; flagged as a separate task.
- Full backend suite: 100 tests in 7 suites pass.

---

### 130. Uploaded temp files leaked on any early exit — fixed at the root, in the upload middleware ✅

Follow-up to #129, which found the leak in the gallery handler and flagged the same
pattern in product creation.

**Cause.** multer writes every upload to `backend/uploads/` **before** a controller
runs, and cleanup was each controller's own job — but only from where *its* `try/finally`
began. Any exit before that point left the file on the VPS disk for good (up to 50 MB for
a video; nothing ever prunes that folder). Reproduced on the unfixed code, over real HTTP:
- `createProduct`: invalid form → **leaked**
- `updateProduct`: product not found → **leaked** (the not-found check runs first)
- `updateProduct`: invalid form → **leaked**
- any handler that throws after multer → **leaked**
- gallery upload refusals → already patched per-handler in #129

Patching handler by handler (what #129 did) only postpones the next one.

**Fix.** `uploadMiddleware.js` gains `removeTempFilesWhenDone`, composed into
`uploadSingleFile` / `uploadMultipleFiles`: it deletes `req.file` / `req.files` on the
response's `close` event — which fires whether the request succeeded, failed, crashed or
the client disconnected. Nothing is deleted before the response ends, so a handler can
still read the file while it works; handlers that delete it themselves once uploaded are
unaffected (a second delete is a no-op). The `discardTempFile()` helper added to the
gallery handler in #129 is **removed** — one mechanism, not two. Route files are unchanged.

**Tests.** `backend/tests/uploadCleanup.test.js` — 8 tests through the **real** multer
middleware and the **real** controllers over HTTP (supertest); only the database and
Cloudinary are faked, and the assertion is on what is actually in `backend/uploads/`.
Run first against the unfixed code, as predicted: the 4 early-exit cases failed (leak
reproduced) and the gallery/success/no-file cases passed. With the fix: 8/8. Covers the
six leak paths above, the success path (the file is on disk when Cloudinary is called
**and after a wait**, and gone afterwards), and a request with no file. Mutation-checked:
removing the middleware, deleting immediately instead of at response end, and deleting the
wrong path were each caught. The two #129 controller tests that asserted file deletion now
assert what the controller still owns (refuse before uploading anything). Full backend
suite: 108 tests, 8 suites, all passing.

**Not covered / caveats.**
- Auth is skipped in the test app (it runs before multer on the real routes).
- A client aborting mid-upload is covered by the `close` event by design but is not
  simulated in a test.
- **Files already leaked before this fix are not cleaned up** — none needed cleaning: after the deploy
  a read-only look at the VPS's `backend/uploads/` found **0** leftover `image-…`/`video-…` temp files
  (44 KB in the folder), so the leak had not yet accumulated anything in production.
- A separate, pre-existing gap: if a product save fails *after* its image reached
  Cloudinary, that image is orphaned in Cloudinary. Not touched.

**Deployed and checked.** Backend deployed to the VPS (`cdf7717`), health check passed, the new
middleware is present on the server, and the three file-accepting routes still answer an
unauthenticated multipart request with 401 (auth runs before multer, as before). The admin upload
screens themselves were not exercised on the live site (no admin session used); the behaviour is
covered by the HTTP-level tests above.

---

### 131. Orphaned Cloudinary assets — the leaks are fixed; 12 stranded videos (69 MB) await a decision ✅ (partial)

Follow-up to #130, which flagged "if a product save fails after its image reached
Cloudinary, that image is orphaned". Investigating that led to a bigger finding.

**Every path that puts something into, or removes something from, Cloudinary was checked.**
Leaks found:
1. **Deleting a gallery VIDEO never removed it.** `deleteImage()` called `destroy(id)` with no
   `resource_type`; Cloudinary keeps image/video/raw in separate namespaces, so it answered
   "not found" and the video stayed. *Proven on the live account with a throwaway video:*
   old-style `destroy(id)` → `{"result":"not found"}`, video still present; `destroy(id,
   {resource_type:"video"})` → `{"result":"ok"}`, gone.
2. **Failures were invisible.** `deleteImage` returned `false` on failure (never threw) and callers
   only reacted to a throw, so "not found" was logged as "Scheduled Cloudinary deletion".
3. **Upload succeeded, row save failed** (create product, update product, gallery upload) → the new
   asset was never removed.
4. **Replaced images were never freed** for a gallery photo's `image_url` edit, nor for a product
   whose URL was *pasted* (only a new file upload triggered cleanup).
5. **Wrong id for some URL shapes** — a URL with a transformation, no version segment, or a
   percent-encoded name. *Corrected diagnosis:* my first hypothesis (that the version segment was
   kept in the id, making every delete a no-op) was **wrong** — for ordinary uploaded URLs the old
   code derived the right id and image deletes did work (confirmed: `destroy` returned `ok`).
   Only hand-pasted URLs of the shapes above were affected.
6. The URL-slicing block was copy-pasted three times.

**Fix (backend).**
- New `services/cloudinaryAssets.js`: `parseCloudinaryUrl` (URL → resource type + public id; skips
  transformation and version segments, decodes escapes, ignores local paths / other hosts /
  non-`upload` delivery types, leaves raw ids alone) and `deleteCloudinaryAsset` (destroys with the
  right type, `invalidate: true`, never throws, reports **`deleted` only when Cloudinary says "ok"**,
  refuses another Cloudinary account). Replaces the three copies; the old `deleteImage` is removed.
- `ProductService.releaseImage`: keeps an asset if any product or gallery photo still references it
  (matched on public id, LIKE wildcards escaped — checked in real Postgres — false positives only
  keep an asset); used on gallery delete, product delete, gallery `image_url` edit, and product image
  replacement **by file or pasted URL**. Non-blocking, never throws.
- Controllers **undo their own upload** if the save fails (`uploadedUrl` is set only for a file this
  request uploaded — a pasted URL is never deleted).

**Tests.** 169 backend tests pass (was 108). `cloudinaryAssets.test.js` (39: 13 URL shapes, the
null cases, delete behaviour, orphan detection incl. "never report anything under an hour old"),
`orphanedAssets.test.js` (22: real multer + real controllers over HTTP). 13 deliberate bugs were
introduced one at a time — including "no `resource_type`", "not found reported as deleted",
"deletes a pasted URL", "ignores other references" — each caught; sources restored after each.

**Verified against real Cloudinary from the deployed code** (throwaway assets in
`theolan-diagnostics/`, removed afterwards — confirmed none left): an image and a video were each
uploaded, parsed to the correct id/type, deleted by `deleteCloudinaryAsset` (`ok`), and confirmed gone.

**Existing orphans — measured, NOT deleted.** New `scripts/cloudinary-orphans.js` (report-only unless
`--delete --yes`; never touches raw PDFs; skips anything under an hour old; re-checks the database per
asset before deleting; `--prefix` to limit; needs `NODE_OPTIONS=--no-network-family-autoselection`
on the VPS). On production: Cloudinary holds 59 images (7.4 MB), 13 videos (72.1 MB), 3 documents;
**12 videos (69.4 MB, 96% of video storage) + 1 image (0.04 MB) are orphans**; 0 dangling references
(no broken images). Cross-checked independently: none of the 13 ids appears in **any** of the 74 text
columns of the live database. They split into two groups:
- **6 under `theolan/gallery/`** (34.9 MB, Aug–Sep 2026): referenced nowhere, code or database.
- **6 legacy `Video1–6_…` (33.5 MB, July)**: not in the live database, but still referenced by
  `backend/backups/gallery_photos_2026-07-27.sql` and `backend/uploads/insert-videos.sql` — deleting
  them would make those restore/insert scripts point at missing files.
Storage is 79.5 MB in total, far below the free tier, so this is tidiness and future headroom, not
an emergency.

**Not covered / caveats.**
- The admin upload/delete screens were not exercised on the live site (no admin session); the
  behaviour is covered by HTTP-level tests and the real-Cloudinary smoke test of the helper.
- `raw` documents (emailed PDFs) are never deleted by any of this: they are customer records.
- If a database write succeeds and the process dies before the (non-blocking) release runs, that
  asset is still orphaned — the report script is the safety net for that.

**Cleanup done (2026-09-25), with the owner's go-ahead.** Re-ran the report first — same 6 videos,
same 34.88 MB, confirming nothing had changed since the scan above — then
`node scripts/cloudinary-orphans.js --prefix=theolan/gallery/ --delete --yes` removed exactly those
6: **34.88 MB freed, 0 kept, 0 failed**. A follow-up report shows 0 dangling references and the live
gallery API still serves 55 photos normally (1 video). The 6 legacy `Video1–6_…` files (33.5 MB) were
deliberately left alone — `backend/backups/gallery_photos_2026-07-27.sql` and
`backend/uploads/insert-videos.sql` still reference them — as was the one small orphaned image
(`Image54_xonhk0`, 0.04 MB), not worth a special case. Cloudinary video storage: 72.1 MB → 37.2 MB.

---

### 132. The authorised signature now appears on quotations, invoices and receipts ✅

**Request.** The client supplied two photos of their handwritten signature, to be integrated
into the generated documents "for legality and authenticity".

**Where.** `documentTemplate.js` already had the slot: `For, THE OLAN ALUM-INT LTD` / a blank 36 pt
gap / `AUTHORIZED SIGNATURE` (matching the client's own sample documents). The blank gap is now the
signature image, ~81 × 58 pt, centred. The template is shared, so **all three document types**
(quotation, invoice, receipt) carry it. The footer block is also `wrap={false}`, so it can never be
split across a page break — the signature always sits with its label and the payment instructions.

**The asset (`src/assets/signature.png`).** Made from photo 2 (the full-frame shot) rather than the
close-up: the close-up is soft and blooms the strokes into a heavy, blobby line, while photo 2 keeps the
real ballpoint line weight. Extraction is per-pixel "how much of this is blue ink" — grey paper and
shadows become transparent, 2 isolated specks were dropped, the ink is one colour sampled from the
photo (≈ RGB 18,23,111), and **no stroke was redrawn, smoothed or moved**. Checked against the original
at 3× zoom with two thresholds; the more sensitive one was kept because it preserves the faint pen-lift
tails. Result: 496 × 340 px RGBA PNG, 26 KB, ≈ 440 dpi at its printed size. A 2× upscale was tried
and dropped — it added 140 KB to every emailed PDF for no visible gain (a document is 195 KB, was 190 KB).
`scripts/extract-signature.cjs` is the exact tool used (needs `sharp`, not a project dependency);
run with the documented settings it reproduces the shipped file byte-for-byte.

**Same drop-in rule as the logo**: replace `signature.png` and the box resizes from the file's own
aspect ratio. It is read with **no fallback on purpose** — if the file were ever missing the API
would fail to start and the deploy health check would catch it, instead of silently issuing documents
that look signed off but are not.

**Verified.**
- Rendered a quotation, invoice, receipt and a 22-line quotation (2 pages) through the real template and
  viewed the result at 3× in PDF.js: crisp, natural, no paper background or stray marks, in proportion
  to the text either side.
- Inspected every page programmatically: each single-page document draws exactly 2 images (logo +
  signature) with the label on the same page; on the 2-page document the signature is drawn once, on the
  page carrying the `AUTHORIZED SIGNATURE` label, the payment instructions and the grand total — never
  stranded.
- `tests/documentSignature.test.js` (7 tests): asset is a real RGBA PNG of sensible size/ratio; each
  document type embeds an image of the signature's exact pixel size (the logo's size is the control,
  proving images are detectable); the document draws exactly 2 images. Mutation-checked: putting the old
  blank spacer back, showing the signature on quotations only, and drawing it twice were **each caught**.
  The last one initially *survived* — react-pdf embeds identical images once and references them
  repeatedly, so counting image objects cannot see a duplicate; the test now counts the page's actual
  draw commands. Full backend suite: 176 tests, 11 suites, all passing.

**Things to know / not covered.**
- **Documents already emailed keep their original look.** An emailed document stores an immutable
  copy (`pdf_url`) by design — OQ-0001, OI-0001 and OI-0002 have no signature. Anything not yet sent, and
  any document downloaded fresh, is regenerated and now has it. Re-issuing the three is a separate step.
- **The signature is applied automatically to every generated document**, with no per-document approval.
  The signatory should be aware and agree to that.
- A pasted signature *image* identifies the signatory but is not tamper-evident and can be copied. If
  the client needs stronger assurance for high-value contracts, a certificate-based digital signature on
  the PDF is a different (and larger) piece of work. This is a technical note, not legal advice.
- The repository is private (anonymous GitHub request → 404), so the file is not public, but anyone with
  repository access can see it — it lives beside the logo.
- Not tested: how it looks in specific email clients / on a physical print.

**Deployed and checked on production (2026-09-25).** Backend deployed to the VPS (`0950feb`), health
check passed, `signature.png` present on the server (26,325 bytes, identical to the repo). Rendered a
sample quotation, invoice and receipt **in memory on the server** with the deployed template — no
database rows, no email, nothing stored: each drew exactly 2 images (the 496×340 signature and the
429×453 logo) and came to 194 KB. The admin "download/send document" screens were not exercised on the
live site (no admin session used).

---

### 133. Quotation quantity printed as "1 6" — a data-entry mistake the form allowed, not a rendering bug ✅

**Report.** The latest generated quotation showed `QTY 1 6` for a single window.

**Diagnosis (checked against the real stored data, read-only).** The template prints
`quantity unit`, and the stored row was `quantity = 1.0000`, `unit = "6"`. Someone had typed the
number 6 (the window's 2.0 m × 3.0 m = 6 m² area) into the **Unit** box. The renderer did exactly
what it was asked. It was not a one-off: the previous draft invoice (OI-0005) has units `"9"` and
`"8"` beside quantities 48 and 50 (`"48 9"`, `"50 8"`), and an older draft has `"4 Meter Sqr"`. The
admin editor made this easy: each row was four bare inputs identified only by placeholders
("Qty", "Unit…"), which vanish as soon as you type, and the API accepted any text as a unit.
Reproduced through the real template: `1 × unit "6"` prints `1 6`; `6 × unit "sqm" @ 10,120` prints
`6 sqm … Ksh 10,120.00 … Ksh 60,720.00` — the same total, read correctly.

**Fix.**
- **API** (`documentController.js`): a `unit` made only of digits, spaces and `. ,` is refused with
  *"Unit must be a label such as sqm, m² or pcs. Enter the number in the Qty box."* Real free text is
  still accepted — the client's quotes mix units, so `sq ft`, `m²`, `pcs`, `4 Meter Sqr` all pass — and
  an empty unit (a bare count) is still fine.
- **Editor** (`AdminOrdersPage.jsx`): a one-line legend under "Line Items" says what each box is and
  shows the result (`prints as "6 sqm"`); the Unit placeholder now reads `Unit: sqm, pcs…`; a red note
  appears on the row the moment a number is typed into Unit; and Save is blocked with the same message
  before anything is sent.

**Tests.** `tests/documentLineItems.test.js` (18): eight number-only units refused (`6`, `9`, `48`,
`6.5`, `1,200`, ` 12 `, `1 6`, `.5`) with the message and **nothing written**; eight real units
accepted and passed through unchanged; empty/blank/null/missing units still fine; the zero-quantity
rule unchanged. Mutation-checked: removing the rule, making it too strict (refuses any digit), and
making it too lenient (pure digits only) were each caught. Full backend suite passes.
In a throwaway harness (deleted, never committed) the editor was run on the **real** stored row:
the legend and red warning appeared, Save was blocked with **no API call**, and after correcting the row
(Qty 6, Unit sqm, Price 10120) the warning cleared and it saved with exactly that payload.

**Not changed / to know.**
- **Documents already emailed keep the old text.** OQ-0004 and OI-0006 were sent with `1 6`, and a sent
  document is an immutable copy by design. Correcting them means fixing the line item and issuing new
  documents — not done here, as it changes real, already-sent paperwork.
- **The draft OI-0005 still has units "9" and "8".** Under the new rule it cannot be re-saved until
  those are corrected (the admin sees the message above).
- The unit is a free-text label, so nothing stops a wrong *word* (e.g. `sqft` vs `sqm`); this only
  removes the number-in-the-unit-box mistake.

**Deployed (2026-09-25).** Backend on the VPS at `1a5cb3c` (health check passed, rule present on the
server); the live frontend's Admin Orders chunk contains the new editor text. The admin screen itself was
not exercised on the live site (no admin session) — it was verified in the harness described above.

**Considered and deliberately deferred (owner's decision, 2026-09-25): pre-fill line items from the
customer's measurements.** The quote calculator already computes area (width × height × quantity), so a new
order's first line item could start as *Qty = area, Unit = sqm*, removing the hand arithmetic that caused the
`1 6` mistake. Not built. If it is picked up later, what was found: orders currently store only free text
(`product_summary`, `dimensions_notes` — "Area: 6.00 m² per unit, quantity 1"), not width/height/quantity as
data, so it needs a migration and a small change to the quote page and order creation (new orders only —
parsing the old notes text is not trustworthy). The pre-fill must be an editable starting point: the
customer's price is an estimate replaced by the confirmed price after the site visit, so the line's price
per sqm should be *confirmed total ÷ area*, and it should apply only to area-priced products (windows,
doors, partitions, curtain walls), not railings, cabinets, tiling or lump-sum work.

---

### 134. Issued documents are re-rendered from LIVE line items — and a correction to #132/#133 ⚠️ (open)

**Found while planning the correction of OQ-0004 / OI-0006** (both `sent`, same order, nothing paid).

**What the code actually does.** `DocumentService.renderPdf` rebuilds a document's PDF **every time** from
the frozen `order_documents` row (number, date, `grand_total_kes`, notes) **plus the order's current
line items** and the current template. The "immutable copy" (`pdf_url`, uploaded to Cloudinary when a
document is emailed) is only stored — it is never used to show a document. Both the admin download and
the customer's download button go through `renderPdf`.

**Correction to what #132 and #133 said.** Both stated that an already-emailed document "keeps its original
look" because it is an immutable copy. That is true only of the **email attachment the customer already
received** (and the stored Cloudinary copy). The **portal download** of an old sent document is regenerated:
it now shows the current template (so the signature appears on OQ-0001, OI-0001, OI-0002 when downloaded from
the portal) and the order's current line items.

**The integrity gap.** Because the total is frozen but the line items are live, editing an order's line items
after a document was issued changes what that old document shows when re-downloaded, while its grand total
stays as issued — the table and the total can then disagree, on a document that has already been sent. The
docstring's claim that a later edit "does not retroactively change a document already issued" is therefore
not true of the rendered PDF. For OQ-0004 / OI-0006 it is harmless (the corrected line still totals 60,720,
and both are being replaced), but it is a real weakness for documents meant to carry legal weight.

**Not fixed here.** The proper fix is to snapshot the line items into the document at generation time
(a `document_line_items` table or JSON column), render issued documents only from that snapshot, and serve the
stored copy for sent ones — a design change with a migration, decided separately.

---

### 135. Homepage hero image took a first-time visitor 2.3 MB — the biggest thing on the page ✅

**Report.** For a first-time visitor the homepage media (hero photo and the right-to-left slideshow) loaded
slowly. #124 had already fixed the slideshow *cards* for repeat visits; the hero had never been looked at.

**Measured on the live site** (what a first-time visitor downloads, compressed):
homepage JavaScript ~170 KB, CSS 8 KB, the 11 slideshow cards ~0.5 MB (after #124) — and
**`/images/hero_image.png`: 2,412,131 bytes** (a 1536×1024 PNG), about 5× the entire slideshow and 15× the
rest of the page together. On the machine used for measuring (a slow link — the 50 KB script took 4.6 s) the
hero alone took **21.7 s**. Contributing causes:
1. **Size and format** — an unoptimised PNG, shown at ~600 px wide on desktop and full-width on a phone.
2. **Discovered late** — the `<img>` only exists after React has downloaded and run, so the hero could not
   start downloading until all of the app's JavaScript had.
3. **No long-term caching** — `Cache-Control: max-age=0, must-revalidate`, so it was re-checked on every visit.
4. **Competition** — since #124 the 11 slideshow cards load eagerly and were fighting the hero for bandwidth.
5. **The share preview** (`og:image`, `twitter:image`, JSON-LD) pointed at the same 2.3 MB file; WhatsApp is
   liable to skip a link-preview image much over ~300 KB (not verified against WhatsApp itself).

**Fix (frontend only).**
- Three WebP widths, q74, content-hashed: `hero-640` **37 KB**, `hero-1024` **75 KB**, `hero-1536` **133 KB**
  (were 2,300 KB). Compared with the original at display size: no banding in the sky gradient, no visible loss.
  The browser picks the smallest sharp for the screen (`srcset` + `sizes`); both hero `<img>`s share one set of
  constants so a visitor downloads **one** file, not two.
- `<link rel="preload" as="image" … fetchpriority="high">` in `index.html` starts the download as soon as the HTML
  arrives, before any JavaScript. The hero `<img>`s are `fetchpriority="high"`, the slideshow cards `low` (still
  not lazy — #124's lesson stands). Cost of the preload: ~40–130 KB on non-homepage entry pages that never use it.
- `vercel.json`: `/media/hero/*` cached for a year, immutable (hashed names).
- New 1200×630 **126 KB** `images/og-image.jpg` for `og:image` / `twitter:image` / JSON-LD; the old
  `hero_image.png` is left on disk (previews already cached elsewhere) but nothing references it.

**Verified in a real browser.** Desktop-width (no emulation): the preload fetched `hero-640` once, both `<img>`s
reused it, the old PNG was never requested, the photo rendered crisp with the curved edge intact. Phone width
(375 px, 2× density): one request, `hero-1024` **75 KB** (was 2,400 KB, **97% smaller**), loaded, no horizontal
overflow. A first run at a 1280 px *emulated* viewport showed the preload fetching `hero-640` while the page chose
`hero-1024` (two downloads); without emulation they always agreed, so I believe the emulation changed the pixel
ratio after the preload had decided — but a real-device case cannot be ruled out, and would only cost one
extra small image.

**Tests.** `tests/homepageHero.test.js` (11): the preload's `srcset`/`sizes`/`href` must equal the page's
constants (a drift silently wastes a download — nothing else would notice), both `<img>`s use the shared
constants and high priority, every listed file exists, **each declared width is the file's real width**, each file
< 200 KB, the cache rule exists, the share image is set, < 300 KB, agrees with `twitter:image`, and is not the
old photo. Five deliberate regressions were each caught. Full backend suite passes.

**Not done / to know.**
- **Google Fonts** — `index.html` loads a *render-blocking* stylesheet for two families at four weights each. On a
  slow first visit text waits for it. The usual `onload` trick is blocked by our CSP (`script-src 'self'`);
  self-hosting the fonts (and trimming unused weights) is the proper fix, not started.
- The hero still **fades in** after a deliberate ~1.1 s (0.3 s delay + 0.8 s animation) on desktop.
- The slideshow cards still load up front (~50 KB each, 0.5 MB together) — fine after #124, but they are the next
  largest item.
- No slow-network simulation was possible here; the evidence is byte counts, request behaviour and one slow-link
  timing of the old file.

**Deployed and verified on production (2026-09-26).** Live: `hero-640` 37,692 / `hero-1024` 76,760 /
`hero-1536` 135,796 bytes, each `Cache-Control: public, max-age=31536000, immutable` with the security headers
intact; `og-image.jpg` 128,844 bytes (`image/jpeg`); the homepage HTML now carries the new `og:image` and the
preload. A real load of the live homepage (a 1024 px pane, first visit for these files): **one** hero request,
`hero-1024` 75 KB, initiated by the preload at **873 ms** and finished at **1,525 ms** — while the app's
JavaScript did not finish until **3,387 ms**, so the photo was ready ~1.9 s before the code that used to be
the *start* of its download. Both `<img>`s used the same file; the old PNG was never requested. The pane did
not report a Largest Contentful Paint time, so no paint-time figure is claimed.

---

### 136. Fonts are now self-hosted — and the heading font the design names has never loaded ✅ (finding open)

**Why.** #135 listed it as the next item: `index.html` loaded Google Fonts through a **render-blocking**
stylesheet plus two extra connections (their CSS host, then their file host). On a slow first visit no text
could paint until that answered, and our CSP's `script-src 'self'` rules out the usual non-blocking
`onload` trick, so self-hosting was the real fix.

**What the site actually loaded (measured, not assumed).** The request asked for two families at four weights.
Google's answer contained **only DM Sans**. The other family, **"Cormorant Garant", does not exist on Google
Fonts** — asking for it alone returns HTTP 400; "Cormorant Garamond" does exist and is almost certainly what was
meant. So `font-heading` has *never* loaded: every heading has always rendered in the next name in its stack,
**Georgia** (or the device's default serif on Android, where Georgia is absent). Also: DM Sans is a **variable
font**, so all four weights are one file per subset — the site never needed four downloads, only one.

**Change (frontend only).**
- One file, `public/fonts/dm-sans-latin.c57593e0.woff2` (36.9 KB, the unmodified Latin subset Google served, so
  rendering is identical), with a `README.md` carrying DM Sans's SIL Open Font License attribution.
- One `@font-face` in `src/styles/index.css`: `font-weight: 400 700`, `font-display: swap`, same `unicode-range`.
- `index.html`: the Google `<link>`s and both preconnects are gone; a
  `<link rel="preload" as="font" type="font/woff2" crossorigin>` starts the file when the HTML arrives.
  (`crossorigin` is required even same-origin, or the font is fetched twice.)
- `vercel.json`: `/fonts/*` cached a year, immutable (hashed name); the **CSP no longer trusts Google's font
  hosts** (`style-src 'self' 'unsafe-inline'`, `font-src 'self' data:`) — a smaller attack surface as a side effect.
  `SECURITY_HEADERS.md` updated. `LIGHTHOUSE_AUDIT.md` still mentions Google Fonts: it is a historical report, left.
- Deliberately **not changed**: the heading stack. Loading a real serif there would restyle every heading — a
  design decision. `tailwind.config.js` and `index.css` now carry comments saying what the heading font really is.
- Not included: `latin-ext` (Central/Eastern European, Vietnamese letters). Anything outside Latin falls back to
  the system font instead of failing. Add a second file if ever needed.

**Verified.**
- Rendering is byte-for-byte the same font: the same sentence measured at weights 400/500/600/700 gives
  **1008.729 / 1026.063 / 1047.698 / 1064.188 px** on the Google-hosted live site and on the self-hosted build —
  identical to three decimals, and all four different from each other and from the fallback (so the variable font
  really delivers four weights).
- Locally: zero requests to Google; `DM Sans 400 700` registered and loaded; no console errors.
  *Not settled locally:* the preload and the CSS use each appear in the timing list, both with zero bytes
  transferred (the dev server caches), so a double download could not be ruled in or out there — checked on
  production instead (below).

**Tests.** `tests/selfHostedFonts.test.js` (12): no Google font URL in `index.html` or anywhere under `src/`; the CSP
does not trust Google's hosts; the `@font-face` is one woff2, weights 400–700, `swap`; the preload names **exactly**
the file the `@font-face` uses and carries `crossorigin`; the file is a real WOFF2 (< 60 KB, content-hashed name);
the licence note ships with it; the cache rule exists; and **every font the design names has an `@font-face`** — the
guard that would have caught the phantom heading font, with the one known case ("Cormorant Garant") listed
explicitly so a *new* phantom font fails immediately and fixing this one forces the list to shrink. Seven
deliberate breakages (Google link back, preload/`@font-face` mismatch, missing `crossorigin`, CSP re-trusting
Google, a typo'd family name, the `@font-face` deleted, cache rule removed) were each caught.

**Open — needs a decision.** Should headings use the font the design seems to have intended (Cormorant Garamond),
a different serif, or stay as the current Georgia look? The choice restyles every heading site-wide; loading it
would also add one more font file. Nothing was changed pending an answer.

**Deployed and verified on production (2026-09-26).** Live: `/fonts/dm-sans-latin.c57593e0.woff2` is `font/woff2`,
36,932 bytes, `Cache-Control: public, max-age=31536000, immutable`; the CSP now reads `style-src 'self'
'unsafe-inline'; font-src 'self' data:`; the homepage HTML has **no** Google references and carries the font preload.
A cold first load in a real browser (this pane had never fetched the file): **exactly one** font request — started by
the preload, 36.4 KB, 517→934 ms — reused by the CSS (no second download, which settles the point left open locally);
zero requests to Google; `DM Sans 400 700` loaded; the same sentence measured **1008.729 / 1026.063 / 1047.698 /
1064.188 px** at weights 400/500/600/700, identical to the Google-hosted baseline; **no console errors and no CSP
violations**. Spot-checked six more routes (`/products`, `/gallery`, `/quote`, `/booking`, `/about`, `/contact`):
all rendered, no violations, no Google requests. (The login page is `/auth/login`.) No paint-time figure is claimed —
the pane does not report one.

---

### 137. Headings now use Cormorant Garamond — the font the design meant all along ✅

**Decision (owner, 2026-09-26).** Answering the open question in #136: use **Cormorant Garamond** for headings, "as it was
first intended though it had captured the wrong font name".

**What was wrong.** The Tailwind heading stack named `"Cormorant Garant"` — a misspelling, not a real font (Google returns
HTTP 400), so it never loaded and every heading had been rendering in Georgia (or the device's default serif). Corrected
to `"Cormorant Garamond"` and self-hosted the same way as DM Sans in #136.

**Change (frontend only).**
- `public/fonts/cormorant-garamond-latin.74db058f.woff2` — 37.6 KB, the unmodified Latin subset Google served. It is a
  **variable** font, so this one file covers every weight; headings use 700 (73 places) and 600 (19), no italics.
  Licence note (SIL OFL 1.1) added to `public/fonts/README.md`.
- One `@font-face`, `font-weight: 400 700`, `font-display: swap`, and a `<link rel="preload">` in `index.html` (the hero
  `<h1>` is the first thing on the page). Tailwind `heading` family name corrected.
- **Two design corrections found by looking at the result**, each in one place rather than across ~93 heading classes:
  1. **Lining numerals.** Cormorant's default figures are old-style: the statistics row read "I+ Years Experience" (the 1
     looks like a capital I) and figures sit at uneven heights. `font-feature-settings: "lnum"` on `h1–h6` and `.font-heading`
     (which also covers the animated stat counters, that set `tabular-nums`) gives ordinary even figures. Confirmed the
     subsetted file really contains the feature (width changes when it is switched on) and that the stats now read
     **8+ · 500+ · 98% · 24/7**.
  2. **`size-adjust: 112%`** on the Cormorant `@font-face`. Every heading size was chosen while the site showed *Georgia*, and
     Cormorant's x-height is much smaller, so at the same size it read noticeably smaller. Same words measure 22% narrower than
     Georgia unadjusted, 13% narrower adjusted — closer to the scale the layouts were built for, and still narrower, so nothing
     gets wider. DM Sans is not scaled.

**Verified (local build, real browser).** Both fonts load from our origin, zero requests to Google; `h1` computed stack
`"Cormorant Garamond", Georgia, serif` at 700; the hero now sets in 4 lines at 1024 px instead of 5 with comparable presence.
Swept **all 11 public pages at 1024 px and again at 375 px (2× density)**: every heading in Cormorant, **0 clipped headings,
no horizontal page overflow** on any. *Not visually checked:* the admin screens (they use the same headings but need a login)
and PDFs, which use Helvetica and are unaffected.

**Tests.** `tests/selfHostedFonts.test.js` is now 18 tests: both families declared once each with a swap fallback and a
matching, `crossorigin` preload and a real WOFF2; the Tailwind config must name **exactly** "DM Sans" and "Cormorant Garamond"
and every named font must have an `@font-face` (the "known gap" allowance from #136 is now **empty**, so any phantom font
fails immediately); Cormorant has a `size-adjust` in a sane range and DM Sans has none; the lining-numeral rule covers all six
heading levels and `.font-heading`. Seven regressions were each caught: the misspelling coming back, the `@font-face` deleted,
the preload removed, `size-adjust` removed, the numeral rule removed, the numeral rule losing `.font-heading` (stat counters),
and `size-adjust` leaking onto the body font. (The first run of the new numeral test was itself wrong — its selector parser was
fooled by my own explanatory comment, and the baseline failed — so its first "caught" result meant nothing; fixed by stripping
comments and re-running until the baseline was green, then re-running every mutation.)

**Judgement calls to know about.** The 112% is my by-eye estimate from screenshots at two widths, not a measurement against a
design mock-up — easy to change in one place if the client wants headings a touch smaller or larger. `size-adjust` is
ignored by very old browsers (Safari before 17), which then show headings at the unadjusted, slightly smaller size — still
correct, just less prominent.

**Deployed and verified on production (2026-09-26).** Live: `cormorant-garamond-latin.74db058f.woff2` is `font/woff2`, 37,640
bytes, `max-age=31536000, immutable`; the homepage HTML has no Google references and carries both font preloads. A cold first load in a
real browser: Cormorant fetched **once** (37.1 KB, 509→711 ms, started by the preload — no second download); DM Sans, already
cached in that pane, also shows a single entry with nothing transferred; zero requests to Google; `DM Sans 400 700` and
`Cormorant Garamond 400 700` both loaded; the `h1` computed stack is `"Cormorant Garamond", Georgia, serif` with `"lnum"` applied
and its text measures differently from Georgia (so it really renders in the web font); **no console errors**. The live hero was viewed
and matches the local build. The admin screens were not visually checked (they need a login).

---

### 138. Admin screens checked with the new heading font — 12 label-sized headings moved to the body font ✅

**Why.** #137 changed every heading site-wide to Cormorant Garamond but could not look at the admin screens (they need a
login). This is that check.

**How, without a login.** A throwaway harness (deleted, never committed) booted the **real app** — its real router, admin
layout and every admin page — with a fake local admin session and the network stubbed at the HTTP-adapter level. Data was
realistic: real products and gallery photos pulled from the public site, plus plausible orders (including ORD003's
line item and the sent quotation), bookings, technicians, administrators, settings and analytics figures. Nothing in it
could reach the real API. **Limits:** stubbed data, not production data; the stub knew every endpoint the screens called,
but the orders screen only rendered its first open panel, and the harness's synthetic navigation left the sidebar
highlight on "Analytics" (an artefact of the test, not the app).

**Result across all 11 admin screens** (Analytics, Orders, Bookings, Calendar, Settings, Gallery, Products, Technicians,
Administrators, My Profile, Security), at **1280 px and 375 px (2× density)**: every screen rendered; **0 clipped
headings, no horizontal page overflow**. One real problem:

**Problem: small labels in a display face.** The base stylesheet gives every `h1`–`h6` the heading font. The Analytics
tiles' captions ("Revenue Received", "Still Owed", "Order Book", "Repeat Customers"…) are `<h3>`s only structurally — they are
styled 14 px, grey on dark — and in a thin display serif they read faint. The same pattern exists in a few places:
footer column titles, order-detail sub-labels, "Live Price Calculation", the product "Description" label and the admin
gallery card caption — **12 headings in 6 files**, all `text-xs`/`text-sm`.

**Fix.** Those 12 headings get `font-body` (DM Sans), which overrides the base rule. **Deliberately not changed:** card titles at
`text-base` and above (gallery cards, featured projects, product cards) — real titles that read well in semibold at ~18 px
effective. Re-checked after the change: all 12 tile labels compute to DM Sans 14 px, and all 10 section headings on the
dashboard remain Cormorant.

**Test.** `tests/selfHostedFonts.test.js` gains two: no heading tag anywhere under `src/` may be set at `text-xs`/`text-sm`
without `font-body` (a new small heading fails it with its file and line), and the Analytics tile label specifically opts
out. Three mutations were caught: the tile label losing the fix, a new footer heading without it, and an order-detail
sub-label without it. Suite: 225 tests.

**Noticed, not caused by this and not changed.** On the Analytics dashboard the money tiles wrap ("KES" on one line, the
figure on the next) at 1280 px with the sidebar open and on phones — those figures are DM Sans, unchanged by the font work.
It looks acceptable but is a layout choice someone may want to revisit.

**Deployed and spot-checked on production (2026-09-26).** The footer fix is in the live JavaScript bundle. On the live
`/quote` page: the footer column titles ("Quick Links", "Contact") compute to **DM Sans, 14 px**; **0** headings at
≤ 15 px are in the display font; the large headings are still Cormorant; no console errors. The admin screens themselves
were not opened on production (they need a login) — they were verified in the harness described above, against stubbed data.

---

### 139. Customer dashboard and sign-in pages checked with the new fonts — no problems found ✅

**Why.** Follow-up to #138 (admin screens): the same check for what customers see. No code change was needed.

**How.** The same throwaway-harness method (deleted, never committed): the **real app** booted with a fake local **customer**
session and a stubbed network, plus a signed-out mode for the pages that need no login. Stub data: three orders (quoted,
mid-fabrication with a deposit, fully paid), one order's full detail (progress bar, four-event timeline, assigned technician,
payment summary, two issued documents), three bookings and a profile. Nothing could reach the real API.

**Screens covered.** Signed in: My Orders, Order Detail (two different orders), My Bookings, Profile, Security. Signed out:
Login, Sign up, Verify phone (OTP), Forgot password, Reset password, and the 403 and 404 pages — 13 in all, each at **1280 px and
375 px (2× density)**.

**Result.** Every screen rendered. **0 clipped headings, no horizontal page overflow, no label-sized heading left in the display
font** on any of them. Looked at directly: My Orders, Order Detail (the six card sub-labels are DM Sans from #138; the title
"ORD002" and page headings are Cormorant), Security (18 px card titles read well) and the 404 page (a large ghosted "404" with
lining numerals). One thing the checker flagged on the phone — three "Ready / Installed / Cancelled" chips past the right edge of
My Orders — is the status filter strip **scrolling sideways by design**, made of buttons that use the body font, so unrelated.

**Not verified.** Stubbed data, not real customers' orders (long product summaries or unusual text could wrap differently);
the payment flow (M-Pesa) and the document-download buttons were not exercised. Also seen, not caused by fonts: the Order
Detail payment card tells the customer "Online payment isn't available yet. Call 0712916504 to arrange payment" — existing
behaviour, worth knowing customers see it.

---

### 140. Dashboards: "reached the bottom, but it needs a second scroll" — full-screen height was 100vh, not the visible screen ✅ (needs a check on a real phone)

**Report.** On both dashboards (customer and admin), on every page: scroll down, think you have reached the bottom, and the page
seems stuck; forcing another scroll continues. It made the app feel non-seamless.

**Hypotheses checked first (measured, customer screens, stubbed data).** (a) Content growing after load: no page changed height
between 0.6 s and 5 s. (b) A nested scroll region capturing the wheel: none inside `<main>` on any customer screen. (c) A desktop
geometry fault: at 1280×800 the page cannot scroll at all and `<main>` reaches its true end. All three ruled out.

**Cause.** Both layouts pin the shell to the screen (`h-screen overflow-hidden`) and scroll `<main>` inside it, while `body` has
`min-h-screen`. Both are **100vh**, which on a phone is the height with the browser toolbar *hidden* — so while the toolbar shows, it
is **taller than the visible screen**. Two consequences: (1) the last stretch of `<main>` sits under the toolbar even when `<main>` is
scrolled to its very end; (2) the *document* becomes scrollable by the same difference, and browsers only chain a scroll to the page
as a **new** gesture once the inner area has ended — so the first swipe stops at the end of `<main>` ("stuck"), and the next one
moves the whole page. It only appears on phones/tablets with a collapsing toolbar, which is why desktop tests never showed it.

**Demonstrated by simulation, not observed live.** I could not reproduce a real toolbar in the test pane (100vh always equals the
visible height there). I simulated the mismatch on the real customer layout by making the shell 112 px taller than a 700 px screen:
the document's scroll range became **112 px**, and **112 px of the bottom of the page sat below the screen with `<main>` fully
scrolled**; with the shell equal to the visible height both were **0**. The simulated "second swipe" did not move the page in that pane
(its viewport emulation does not let the document scroll) — a limit of the test setup, stated here so it isn't read as proof.

**Fix (frontend only).** One shared pair of classes, `h-app-screen` and `min-h-app-screen` (`src/styles/index.css`), each declaring
`100vh` then `100dvh` (`dvh` = the visible height; a browser without it ignores that line and keeps `vh`). Used by both dashboard
shells, the public layout and the three full-screen loaders (App ×2, ProtectedRoute); `body` gets the same two declarations.

**A near-miss worth recording.** The obvious fix — `h-screen h-dvh` on the same element — **does nothing**: Tailwind compiles
`.h-dvh` *before* `.h-screen` (checked in the built CSS), so on one element the `vh` rule wins. It only works as a single rule with
the declarations in that order, which is why the classes are custom and why `body` is written out instead of `@apply`-ing two utilities.

**Verified.** Built CSS: `.h-app-screen{height:100vh;height:100dvh}`, `.min-h-app-screen{min-height:100vh;min-height:100dvh}`, body
`min-height:100vh` then `100dvh`. In the real layouts (throwaway harness, deleted): customer — 5 screens at 375×700; admin — 6
screens at 375×700 and 3 at 1280×800: every shell uses the new class, shell height = visible height, **document scroll range 0**,
nothing hidden below the screen, `<main>` reaches its end, the sidebar stays pinned. **Tests:** `tests/dashboardScroll.test.js` (9):
the declaration order in each class and in `body`; both dashboards use `h-app-screen` and still scroll `<main>` inside; no `className`
anywhere uses `h-screen`/`min-h-screen`; no element carries the ineffective pair. Eight mutations were caught (each shell reverted, the
trap, dvh before vh, a dropped dvh line, body losing dvh, a public layout and a loader reintroducing `min-h-screen`). Suite: 234.

**Not verified / to know.**
- **Not seen on a real phone.** The fix follows the documented behaviour of mobile browsers and the measured geometry, but the
  actual two-stage scroll was not watched. **Please test on a phone after deploy.** If the problem also occurs on a *desktop* computer,
  this is not the whole cause — desktop showed nothing in these measurements.
- Browsers without `dvh` (Safari before 15.4, Chrome before 108) keep the old behaviour.
- **Not done, by choice:** `overscroll-behavior: contain` on `<main>` would stop scroll chaining to the page outright, but on
  Android Chrome it also disables pull-to-refresh from inside the dashboards — a behaviour change I did not want to make unasked.

---

### 141. Owner's final corrections: logo plate on documents, new Balustrades and Partitions slideshow photos ✅

**Request.** (1) On the homepage slideshow, replace the Balustrades and Partitions images with the right ones. (2) On quotations and
invoices, make the logo darker/bolder — clarified as a dark background behind the logo so its light wordmark reads clearly.

**Logo.** The logo PNG is transparent with a light-toned wordmark, so on white paper it looked washed out. In `documentTemplate.js` the
`<Image>` now sits in a `logoPlate` View (`#1a1f26`, the site's charcoal, 6 pt padding, 4 pt corners). The artwork file is untouched.
Applies to quotation, invoice and receipt (one shared header). Checked by rendering a sample quotation and looking at it: wordmark and
building are clearly legible. **Note:** documents already emailed keep their old copy; portal downloads re-render with the plate (audit #134).

**Slideshow photos.** The old Partitions card was a picture of a *sliding door* onto a pool, and the Balustrades card was a generic stock
image. The gallery had no balustrade photo and no partition photo suited to a card, so the owner generated both from prompts I supplied
(1024×1536, each carrying a "Made with AI" badge in the top-right). The top 96 px was cropped off to remove the badge, the sides trimmed
to keep 2:3, and each saved as 768×1152 WebP with a content hash: `balustrade-glass-staircase.c688c0d1.webp` (glass panel, steel
handrail and base channel on an oak staircase) and `partition-office-black-frame.c1d927b0.webp` (black-framed glass office partition with
door). Both were viewed after cropping: no badge remains, subjects intact. Old files removed (an interim real-gallery partition photo
used for a few hours was replaced by the owner's image). **Caveat:** these are AI-generated illustrations, not photographs of Olan's own
work — the owner chose this; the real gallery photos remain the honest option if that matters to customers.

**Tests.** `logoPlateAndHomeCards.test.js` (7): each document type paints the dark plate colour before the logo image; the
Balustrades and Partitions cards point at existing, hashed, distinct files that are not the old images and are exactly 768×1152 WebP; every
slideshow image exists. Mutation (plate colour removed) → 3 failures, restored. Suite 241 green.

---

### 142. "Dear Sir/Mam" → "Dear Sir/Madam" on quotations, invoices and receipts ✅

Reported by the owner. The document header's salutation had a typo — "Mam" instead of "Madam" — since the template was written.
One-line fix in `documentTemplate.js`. Test decodes the PDF's text-drawing operators (react-pdf's standard-font `TJ` runs are hex
strings whose byte pairs are the literal WinAnsi character codes) to read the actual words on the page, for all three document
types; mutated back to "Mam" to confirm the test catches it. Suite: 244. Deployed to the backend (documents are generated
server-side); portal downloads render with the fix immediately, already-emailed copies are unchanged.

---

### 143. Balustrades slideshow image replaced with the owner's supplied photo ✅

The owner supplied a real balcony glass-balustrade photo (steel spigots, glass panel, sliding door background) to replace the
AI-generated staircase image used in audit #141. The source photo carried a "Made with AI" strip across the top; cropped it off,
trimmed the sides to the card's 2:3 frame, saved as 768×1152 WebP with a content hash (`balustrade-glass-balcony.2ba19150.webp`).
Checked the cropped result: no badge, balustrade and glass fully visible. Old file removed. Existing tests (audit #141) cover this —
they check the Balustrades card points at an existing, hashed, non-stock file — and all passed without changes. Suite: 244.
Frontend-only change; no backend deploy needed.

---

### 144. Aluminium Fabrications slideshow image replaced with an AI-generated workshop shot ✅

The owner supplied a real workshop photo of stacked white window frames but asked for a cleaner AI-generated equivalent (prompt
provided, drawing on the composition of the real photo: frames leaning against a roller shutter, workbench in the background).
Cropped the "Made with AI" badge off the top, trimmed to the card's 2:3 frame, saved as 768×1152 WebP with a content hash
(`aluminium-fabrications-workshop.98844102.webp`). Checked the cropped result: no badge, frames and workshop fully visible. Replaces
the old facade photo — old file removed. Extended the audit #141 test to also cover this card (existing, hashed, not the old file;
all three cards distinct files, all 768×1152 WebP). Suite: 245. Frontend-only change; no backend deploy needed.

**Note:** the owner's real workshop photo was not used for this card — the owner asked for the AI-generated equivalent instead. It
remains available if a real photo is wanted here later.

---

### 145. Homepage hero photo replaced (evening exterior with glazing and curtain walls) ⚠️ upscaled from a small source

The owner supplied a new hero photo (a house exterior at dusk, extensive aluminium-framed glazing and glass balustrades — a good
fit for the site). Regenerated the three WebP widths the existing pipeline uses (640/1024/1536, audit #135), content-hashed, and
updated `HERO_SRCSET` / `HERO_FALLBACK` in `HomePage.jsx` and the matching `<link rel="preload">` in `index.html` together, as the
comment there requires. Updated the `alt` text on both hero `<img>` elements (desktop and mobile) — the old text described a sliding
door, which no longer matches the new photo. Old hero files removed.

**Quality caveat.** The supplied photo is **679×351px** — smaller than two of the three sizes the site serves (1024w and 1536w).
Those two are upscaled (Lanczos3 + a light sharpen pass to counter the softness), and the 1536w file is a ~2.3× enlargement of the
source. Viewed the result: acceptable for a background hero behind the curved clip-path and text overlay, noticeably softer than a
true high-resolution photo under close inspection. All three files stayed well under the 200 KB budget the existing test enforces
(30–83 KB). **If a higher-resolution original becomes available, it should replace this one** — the pipeline just needs the file
dropped in and regenerated the same way.

**Tests.** All 11 existing `homepageHero.test.js` tests (audit #135) passed unmodified — they check the preload matches the page
exactly, every declared width is true, files stay small, and the cache header is set; no new tests were needed since nothing about
what's being tested changed, only the photo. Suite: 245. Frontend-only change; no backend deploy needed.

---

### 146. Homepage hero photo replaced again with a proper high-resolution source ✅ (supersedes #145's upscaled version)

The owner supplied a second hero photo at **1536×1024px** — well above what the site serves at any of its three widths, so no
upscaling was needed this time, unlike audit #145. Cropped the "Made with AI" badge off the top (100px), then generated the same
640/1024/1536 WebP tiers directly from that full-resolution source. `HERO_SRCSET` / `HERO_FALLBACK` in `HomePage.jsx` and the
matching `<link rel="preload">` in `index.html` updated together, as before. `alt` text unchanged — still an accurate description of
this photo too. Old (upscaled) hero files removed.

**One adjustment:** at the same WebP quality used in #145 (80), the 1536w file came to 235 KB, over the 200 KB budget the existing
test enforces (a real, larger image compresses less than an upscaled one, which is mostly smoothed-over softness). Quality reduced
per tier (82/78/68 for 640/1024/1536) to fit the budget; viewed the 1536w result and it is sharp, with no visible compression
artefacts — a clear improvement over #145's upscaled version.

**Tests.** All 11 existing tests (audit #135) passed unmodified. Suite: 245. Frontend-only change; no backend deploy needed.

---

### 147. "Failed to load products" / empty gallery — Neon free-tier compute quota exceeded for September ✅ self-resolving, not a code issue

Reported by the owner: Products page showed "Failed to load products", Gallery showed no images or videos. `/health` and a direct
call to `/api/v1/products` both returned the same Postgres error: `"Your account or project has exceeded the quota. Upgrade your
plan to increase limits."` (error 53000). Backend and DNS are healthy; only the database connection is blocked.

**Cause.** The Neon project (`olan-alumint`, free plan) used ~293,643 seconds (~82 hours) of compute time in the September billing
period (1–30 Sep), checked directly via the Neon API/MCP — exceeding the free plan's monthly compute-hour allowance. Not a stuck
always-on instance: the compute endpoint's own record shows it correctly suspending when idle (`current_state: "idle"`,
`suspended_at: 2026-09-29T05:12:16Z`) — this is accumulated usage across the month, from real production traffic plus a fair amount
of my own diagnostic API calls this session while sourcing images.

**Resolution.** Self-resolving — Neon resets the quota automatically at the start of each billing period.
`consumption_period_end: 2026-10-01T00:00:00Z`. No deploy, no code change; the site recovers on its own at that time. The
alternative — upgrading the Neon plan — is the owner's decision (a purchase), not made here.

**Not fixed here, and won't recur on its own:** this is a capacity ceiling of the free plan, not a bug — it will happen again in a
future month if traffic keeps the same or grows. Worth the owner reviewing Neon's paid tier before it does, so customers never see
this error live. (Distinct from the free-tier *database expiry/deletion* issue in audit #30 — that was inactivity-based project
deletion; this is a monthly active-usage cap on a project that is very much alive.)

---

### 148. Database moved off Neon onto the VPS itself — self-hosted, with Neon kept as a warm standby ✅

**Why.** Audit #147: Neon's free-tier monthly compute quota was exhausted, and the whole site
went down for anything database-backed (Products, Gallery, Booking, Quotes, Orders, admin) for
~30 hours until the automatic reset. The owner already pays HostAfrica monthly for the VPS the
backend runs on, so moving the database there removes the Neon quota as a failure mode
entirely and adds no new monthly cost.

**What changed.**
- **PostgreSQL 16 installed on the VPS** (matching Neon's version exactly, via the official
  PGDG apt repo — Debian's own repo only offers 15). A dedicated database (`theolan_production`)
  and role (`theolan_app`) were created, with a generated password stored only on the VPS.
  Confirmed locked down: listens on `127.0.0.1`/`::1` only, and the VPS firewall doesn't even
  open port 5432 to the internet — no new exposure versus before.
- **`knexfile.js` fix, found while doing this.** The connection config always forced SSL —
  correct for Neon, but a local Postgres on the same box doesn't speak SSL at all. Cutting over
  without fixing this would have broken the connection outright the moment `DB_HOST` changed,
  with a confusing "server does not support SSL" error. SSL is now decided by whether the host
  is local, in one place, covering both the `DATABASE_URL` and `DB_*`-variable code paths.
  8 tests (`tests/knexfileSsl.test.js`), one mutation caught. Deployed ahead of the cutover
  since it's backward compatible (no behavior change while `DB_HOST` still pointed at Neon).
- **Data migration.** `deploy/migrate-from-neon.sh` (new) dumps from Neon and restores into the
  new local database, then prints a row-count comparison. The Neon password never passed
  through me — pulling it via the Neon API was correctly refused by the sandbox as credential
  exposure, so the owner ran the dump/restore themselves over SSH, following a runbook. Row
  counts matched exactly on every checked table: `users` 4/4, `orders` 3/3, `bookings` 2/2,
  `payments` 1/1, `products` 23/23.
- **Cutover.** `backend/.env` on the VPS updated (`DB_HOST`/`DB_PORT`/`DB_USER`/`DB_PASSWORD`/
  `DB_NAME`), `.env` backed up first, PM2 restarted. Verified on three independent signals, not
  just "the health check says healthy": the startup log line changed from
  `ep-curly-wave-azh71noe-pooler.c-3.ap-southeast-1.aws.neon.tech:5432/neondb` to
  `127.0.0.1:5432/theolan_production`; `pg_stat_activity` on the local database showed a live
  connection from `theolan_app`; and the live public API (`/api/v1/products`,
  `/api/v1/products/gallery` — the two endpoints the owner had reported broken in #147) both
  returned real data, in ~200ms instead of Neon's 2.5s+ cold-start latency.
- **Backups.** `deploy/backup-db.sh` (new) — a daily local `pg_dump`, 14-day rotation. Self-hosting
  means Neon's managed backups no longer apply; this is the replacement. Installed as a cron job
  (`cron` itself had to be installed — not present on this minimal VPS image).

**Neon as a warm standby, not a live failover (owner's explicit choice — see `Docs/DB_FAILOVER.md`).**
The owner initially asked for automatic failover to Neon so the app is "never offline". Two
things made that the wrong thing to build: (1) the backend (Node, via PM2) runs on the *same*
VPS as the database — if the VPS or HostAfrica itself goes down, there is no server left
running that could fail over to Neon on its own, so this only ever helps if Postgres
specifically fails while the VPS stays up; (2) a database that both the VPS and Neon could
accept writes to at the same time would let the two disagree with each other — for an app
whose own rules (CLAUDE.md #10) exist because two code paths handling money already caused
bugs, two entire *writable databases* handling money was a materially worse version of the
same risk. Given the choice between that risk, a synced-but-manual switch, or no fallback at
all, the owner chose the middle option: `deploy/sync-to-neon.sh` (new) refreshes Neon from the
VPS every 6 hours (one-way, `--clean` so Neon always matches exactly rather than drifting), and
`Docs/DB_FAILOVER.md` has the exact manual steps to point `.env` at Neon if Postgres fails —
never automatic, so the two databases can never both be live at once.

**Documentation.** `CLAUDE.md`'s stack table corrected — it still said "Backend: Render
(free tier)" though every deploy this whole engagement has gone to the VPS via SSH; likely went
stale when the backend itself moved, before this audit. `Docs/HANDOVER_OPERATIONS.md`'s Neon
row updated to reflect its new role. **Not fixed here, flagged for later:** `CLAUDE.md`'s hard
rule #1 (`SMTP_PORT` must stay 2525, "Render blocks outbound 25/465/587") and the "Render sleeps
when idle" notes are written as if the backend is still on Render — they may well be obsolete
now, but changing an email-delivery rule needs its own real test, not an assumption made while
doing something else.

**Verified.** Backend suite: 253 tests (245 + 8 new), all passing. Both new scripts
(`backup-db.sh`, `sync-to-neon.sh`) run manually before being trusted to cron. Live smoke test
of the two previously-broken endpoints, from the public domain, confirmed working.

**Not verified / known gaps.** The Neon standby itself has not been failed over to and tested
end-to-end (only the sync direction — VPS → Neon — has run). A VPS disk failure would lose the
database *and* its local backups together, since both live on the same disk — the periodic
Neon sync is the real protection against that specific scenario, and it is now in place.
