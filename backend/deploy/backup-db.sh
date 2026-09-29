#!/bin/bash
# Daily backup of the self-hosted production database (audit #148).
#
# Neon's managed backups (point-in-time recovery) go away once the database is self-hosted —
# a VPS disk has no equivalent safety net on its own. This script is the replacement: a plain
# pg_dump, once a day, with old copies pruned automatically so the backup directory doesn't
# grow forever.
#
# Installed as a daily cron job (see deploy/README or the audit log entry for the crontab
# line). Run manually any time with: bash deploy/backup-db.sh
#
# IMPORTANT — this alone is not a real backup strategy: it protects against a bad migration
# or accidental data loss, but not against the VPS itself failing or being lost, since the
# backups live on the same disk as the database. Copy this directory off the VPS periodically
# (e.g. `scp` to your own machine, or sync it somewhere else) for that.

set -euo pipefail

BACKUP_DIR="/root/db-backups"
KEEP_DAYS=14
DB_NAME="theolan_production"
DB_USER="theolan_app"
TIMESTAMP=$(date +%Y-%m-%d_%H%M%S)

mkdir -p "$BACKUP_DIR"

pg_dump -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" -Fc -f "$BACKUP_DIR/${DB_NAME}_${TIMESTAMP}.dump"

# Prune backups older than $KEEP_DAYS days.
find "$BACKUP_DIR" -name "${DB_NAME}_*.dump" -type f -mtime "+${KEEP_DAYS}" -delete

echo "$(date -Iseconds) backup ok: ${DB_NAME}_${TIMESTAMP}.dump ($(du -h "$BACKUP_DIR/${DB_NAME}_${TIMESTAMP}.dump" | cut -f1))"
