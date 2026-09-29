#!/bin/bash
# Watchdog for the two scheduled database jobs (audit #148).
#
# backup-db.sh and sync-to-neon.sh already alert on their OWN failure (the crontab
# calls send-alert.sh if either exits non-zero). That doesn't catch the other real
# failure mode: cron itself not running the job at all — a stopped cron service, a
# crontab that got wiped, a typo reintroduced by a future edit. A script that only
# emails on its own error can't warn about never being run in the first place.
#
# So this checks freshness instead of trusting execution: is there a backup dump
# newer than expected, and does the sync log show a recent success? That catches
# silent non-execution as surely as an explicit failure would.
#
# Deliberately not comprehensive: if THIS script's own cron entry stops firing,
# nothing would notice — a local watchdog can't watch itself. A true guarantee
# against that needs an external, third-party monitor (e.g. a dead-man's-switch
# service that alerts when it DOESN'T hear from this VPS) — not set up here, since
# creating a new account for that is the site owner's call, not this script's.
#
# Run daily, at a different time than either job (see the crontab line in
# Docs/DB_FAILOVER.md), so a same-day problem gets caught in one day, not one week.

set -euo pipefail

cd "$(dirname "$0")/.."
PROBLEMS=()

# --- backup: expect a dump file from within the last 26 hours (daily at 02:00, so
# 26h gives a margin without waiting a full extra day to notice) ---
LATEST_BACKUP=$(find /root/db-backups -name "theolan_production_*.dump" -type f -mmin -1560 2>/dev/null | head -1)
if [ -z "$LATEST_BACKUP" ]; then
  PROBLEMS+=("No database backup found from the last 26 hours in /root/db-backups/. Expected one daily at 02:00.")
fi

# --- sync: expect a success line in the log from within the last 7 hours (every
# 6 hours, so 7h gives a margin) ---
RECENT_SYNC=$(awk -v cutoff="$(date -d '7 hours ago' -Iseconds)" \
  '/sync-to-neon ok/ { if ($1 > cutoff) found=1 } END { print found+0 }' \
  /var/log/theolan-sync.log 2>/dev/null || echo 0)
if [ "$RECENT_SYNC" != "1" ]; then
  PROBLEMS+=("No successful Neon sync logged in the last 7 hours in /var/log/theolan-sync.log. Expected one every 6 hours.")
fi

# --- bonus: the local database itself should be reachable (catches Postgres being
# down between now and whenever the app's own health check is next looked at) ---
if ! pg_isready -h 127.0.0.1 -p 5432 -q; then
  PROBLEMS+=("The local Postgres server is not accepting connections right now.")
fi

if [ ${#PROBLEMS[@]} -gt 0 ]; then
  MESSAGE=$(printf '%s\n' "${PROBLEMS[@]}")
  bash deploy/send-alert.sh "[ALERT] Database backup/sync check failed" "$MESSAGE"
  echo "$(date -Iseconds) check-cron-health: PROBLEMS FOUND — alert sent:"
  printf '  - %s\n' "${PROBLEMS[@]}"
  exit 1
fi

echo "$(date -Iseconds) check-cron-health: ok (recent backup found, recent sync found, Postgres reachable)"
