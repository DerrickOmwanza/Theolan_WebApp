#!/bin/bash
# One-time initial import: Neon -> the new local Postgres on this VPS (audit #148).
#
# Run this ONCE, after PostgreSQL is installed and the theolan_production database/theolan_app
# role exist, and BEFORE the backend's .env is switched to point at the local database (until
# that switch, Neon is still the live database, so this is safe to run — it only reads from
# Neon and writes into the new, not-yet-used local database).
#
# Needs /root/.neon_sync_env — see Docs/DB_FAILOVER.md for how to create it (same file the
# ongoing sync-to-neon.sh script uses afterwards).
#
# Run with: bash deploy/migrate-from-neon.sh

set -euo pipefail

CRED_FILE="/root/.neon_sync_env"
if [ ! -f "$CRED_FILE" ]; then
  echo "$CRED_FILE does not exist — see Docs/DB_FAILOVER.md" >&2
  exit 1
fi
# shellcheck disable=SC1090
source "$CRED_FILE"
if [ -z "${NEON_DATABASE_URL:-}" ]; then
  echo "NEON_DATABASE_URL is not set in $CRED_FILE" >&2
  exit 1
fi

DB_NAME="theolan_production"
DB_USER="theolan_app"
DUMP_FILE=$(mktemp)
trap 'rm -f "$DUMP_FILE"' EXIT

echo "Dumping from Neon..."
pg_dump -Fc --dbname="$NEON_DATABASE_URL" -f "$DUMP_FILE"
echo "  $(du -h "$DUMP_FILE" | cut -f1) dumped."

echo "Restoring into the local $DB_NAME database..."
pg_restore --clean --if-exists --no-owner --no-privileges -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" "$DUMP_FILE"

echo "Row counts, local vs Neon (spot check — should match):"
for TABLE in users orders bookings payments products; do
  LOCAL=$(psql -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -tAc "SELECT count(*) FROM $TABLE" 2>/dev/null || echo "n/a")
  NEON=$(psql --dbname="$NEON_DATABASE_URL" -tAc "SELECT count(*) FROM $TABLE" 2>/dev/null || echo "n/a")
  printf "  %-10s local=%-6s neon=%-6s %s\n" "$TABLE" "$LOCAL" "$NEON" "$([ "$LOCAL" = "$NEON" ] && echo OK || echo 'MISMATCH — do not cut over yet')"
done

echo "Done. Check the row counts above before switching the backend's .env to the local database."
