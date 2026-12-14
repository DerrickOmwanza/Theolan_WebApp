# Documentation index — start here

This folder contains active operational docs, design references and historical archives. If you only need the current working state, start with this file and the "Current/active" list below.

## Current live state (December 2026)

After the HostAfrica VPS was deleted, the working site is:

| Layer | Current target | Notes |
|---|---|---|
| Frontend | Vercel | `https://theolanalumint.co.ke` and `https://www.theolanalumint.co.ke`; apex/`www` stay on Vercel. |
| Backend | Render | `https://olan-backend-alsj.onrender.com/api/v1`; `/health` reports OK. |
| Database | Neon | Project `olan-alumint` (`holy-sky-80796999`), branch `production` (`br-polished-snow-az5cuiqk`), region `ap-southeast-1`. |
| VPS | Not currently live | New HostAfrica VPS is a future rebuild target, not the current backend host. |

Older docs that say "backend on VPS / Postgres self-hosted / Neon only a standby" describe the pre-deletion setup. They are retained as history and should not be treated as the current deployment state until a new VPS is actually cut over.

For the recovery and future VPS cutover procedure, see [`VPS_CUTOVER_PLAN.pdf`](VPS_CUTOVER_PLAN.pdf).

## Current/active operational docs

- [`AUDIT_LOG.md`](AUDIT_LOG.md) — project memory: bugs, decisions, wrong diagnoses and fixes. Do not delete.
- [`HANDOVER_OPERATIONS.md`](HANDOVER_OPERATIONS.md) — third-party limits, failure modes and staff procedures.
- [`DB_FAILOVER.md`](DB_FAILOVER.md) — Neon warm-standby/DB runbook from the pre-deletion VPS setup; useful for the future VPS rebuild.
- [`VPS_SETUP.md`](VPS_SETUP.md) — one-time fresh VPS setup procedure.
- [`VPS_CUTOVER_PLAN.pdf`](VPS_CUTOVER_PLAN.pdf) — current recovery/cutover plan, including changes already applied.
- [`ENV_VARS.md`](ENV_VARS.md) — authoritative env var reference.
- [`SERVICE_ACCOUNTS.md`](SERVICE_ACCOUNTS.md) — third-party accounts, costs and ownership.
- [`IMPROVEMENTS_BACKLOG.md`](IMPROVEMENTS_BACKLOG.md) — open/closed improvement items.
- [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) — deployment overview; partly superseded by `ENV_VARS.md` and the VPS docs.
- [`RUNNING.md`](RUNNING.md) — local/dev running notes.
- [`MONITORING.md`](MONITORING.md) — uptime/monitoring notes.
- [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md) — security review and notes.
- [`PRODUCTION_CHECKLIST.md`](PRODUCTION_CHECKLIST.md) — launch/production checklist.
- [`UAT_CHECKLIST.md`](UAT_CHECKLIST.md) — user acceptance checks.
- [`CUSTOMER_JOURNEY_TEST.md`](CUSTOMER_JOURNEY_TEST.md) — end-to-end customer journey test.
- [`MPESA_GO_LIVE_CHECKLIST.md`](MPESA_GO_LIVE_CHECKLIST.md) — M-Pesa production go-live requirements.
- [`Safaricom APIs.postman_collection.json`](Safaricom%20APIs.postman_collection.json) — API collection for Safaricom/M-Pesa testing.

## Design/reference documents

- [`01_SYSTEM_ANALYSIS.md`](01_SYSTEM_ANALYSIS.md) — requirements and features.
- [`02_SYSTEM_ARCHITECTURE.md`](02_SYSTEM_ARCHITECTURE.md) — technical architecture.
- [`03_DATABASE_SCHEMA.md`](03_DATABASE_SCHEMA.md) — database design.
- [`04_API_CONTRACT.md`](04_API_CONTRACT.md) — API specification.
- [`05_SITEMAP_ROUTING.md`](05_SITEMAP_ROUTING.md) — routes and sitemap.
- [`06_IMPLEMENTATION_ROADMAP.md`](06_IMPLEMENTATION_ROADMAP.md) — implementation plan.
- [`SYSTEM_ANALYSIS_2026-09.md`](SYSTEM_ANALYSIS_2026-09.md) — newer system analysis.
- [`DOCUMENTS_AND_REPORTS_SPEC.md`](DOCUMENTS_AND_REPORTS_SPEC.md) — client document/report specification.
- [`CLIENT_LAUNCH_REQUIREMENTS.md`](CLIENT_LAUNCH_REQUIREMENTS.md) — launch requirements.
- [`GALLERY_IMPLEMENTATION_PLAN.md`](GALLERY_IMPLEMENTATION_PLAN.md) — gallery implementation notes.
- [`GALLERY_INTEGRATION.md`](GALLERY_INTEGRATION.md) — gallery integration notes.

## Archive

See [`archive/README.md`](archive/README.md). Historical reports, weekly progress files, old original Word documents and superseded launch/analysis documents are retained there, not deleted. They are useful for traceability but are not the current source of truth.
