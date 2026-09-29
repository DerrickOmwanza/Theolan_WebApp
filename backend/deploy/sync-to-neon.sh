#!/bin/bash
# Keeps Neon as a warm standby of the self-hosted production database (audit #148).
#
# The database moved to a self-hosted Postgres on the VPS to get off Neon's free-tier
# compute quota. Neon is kept around, refreshed on a schedule, as a fallback target if the
# VPS's Postgres fails (crash, full disk, bad migration) while the VPS itself stays up.
#
# IMPORTANT — what this does NOT cover: the backend (Node/PM2) runs on this same VPS. If the
# whole VPS or HostAfrica goes down, the app goes with it — there is no server left to talk to
# Neon. This script only helps when Postgres specifically fails but the VPS keeps running.
#
# This is a ONE-WAY refresh (VPS -> Neon), not live replication: it dumps the current local
# database and replaces Neon's copy with it (--clean, so Neon always matches the VPS exactly
# rather than accumulating drift). Neon is never written to while the VPS is primary, so the
# two can never disagree with each other — see Docs/DB_FAILOVER.md for why that matters here.
#
# Needs /root/.neon_sync_env, created once, containing:
#   NEON_DATABASE_URL=<the Neon connection string, from console.neon.tech>
# That file is never committed — see Docs/DB_FAILOVER.md for how to create it.
#
# Installed as a cron job (see Docs/DB_FAILOVER.md for the crontab line).
# Run manually any time with: bash deploy/sync-to-neon.sh

set -euo pipefail

CRED_FILE="/root/.neon_sync_env"
if [ ! -f "$CRED_FILE" ]; then
  echo "$(date -Iseconds) sync-to-neon: $CRED_FILE does not exist — see Docs/DB_FAILOVER.md" >&2
  exit 1
fi
# shellcheck disable=SC1090
source "$CRED_FILE"
if [ -z "${NEON_DATABASE_URL:-}" ]; then
  echo "$(date -Iseconds) sync-to-neon: NEON_DATABASE_URL is not set in $CRED_FILE" >&2
  exit 1
fi

DB_NAME="theolan_production"
DB_USER="theolan_app"
DUMP_FILE=$(mktemp)
trap 'rm -f "$DUMP_FILE"' EXIT

pg_dump -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -Fc -f "$DUMP_FILE"

# --clean --if-exists: drop Neon's existing objects first, so this is a true replace, not a
# merge (a merge could conflict on primary keys / unique constraints and fail outright).
# --no-owner --no-privileges: the VPS role name (theolan_app) doesn't exist on Neon, and it
# doesn't need to — Neon's own role owns the restored objects instead.
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$NEON_DATABASE_URL" "$DUMP_FILE"

echo "$(date -Iseconds) sync-to-neon ok ($(du -h "$DUMP_FILE" | cut -f1) dumped and restored)"
