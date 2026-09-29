# Database failover — Neon as a warm standby (audit #148)

## What this protects against, and what it doesn't

The production database moved from Neon (managed, free-tier) to a self-hosted PostgreSQL 16
on the same VPS as the backend, to stop hitting Neon's monthly compute-hour quota.

Neon is kept around and refreshed on a schedule, so there's a recent, known-good copy of the
data ready if the VPS's Postgres fails on its own — a crash, a full disk, a bad migration,
accidental corruption — **while the VPS itself keeps running.**

**It does not cover the VPS or HostAfrica being down entirely.** The backend (Node, via PM2)
runs on the same VPS as the database. If the VPS is unreachable, the backend is unreachable
too — there is no server anywhere still running that could fail over to Neon on its own.
Protecting against that would mean running the backend somewhere else as well, which is a
separate, larger project, not part of this.

This is a **one-way, scheduled refresh** (VPS → Neon), not live replication. Neon is never
written to while the VPS is primary, so the two databases can never disagree with each other —
switching to Neon always means going back to *an earlier point in time* (however long ago the
last sync ran), never a conflicting or merged state.

## One-time setup

1. **Create the credentials file the sync script reads**, on the VPS, over SSH (never paste
   this into chat):

   ```bash
   ssh -i ~/.ssh/theolan_vps root@102.68.86.114
   cat > /root/.neon_sync_env <<'EOF'
   NEON_DATABASE_URL=postgres://<user>:<password>@<host>/<database>?sslmode=require
   EOF
   chmod 600 /root/.neon_sync_env
   ```

   Get the connection string from console.neon.tech → the `olan-alumint` project →
   Connection Details. Use the **pooled** connection string if offered one.

2. **Install the three cron jobs** (as root on the VPS):

   ```bash
   crontab -e
   ```

   Add:

   ```cron
   # Daily local backup, kept 14 days. Emails info@theolanalumint.co.ke on failure.
   0 2 * * * cd /root/theolan-app/backend && bash deploy/backup-db.sh >> /var/log/theolan-backup.log 2>&1 || bash deploy/send-alert.sh "[ALERT] Database backup failed" "backup-db.sh exited with an error. Check /var/log/theolan-backup.log on the VPS."

   # Refresh Neon from the VPS four times a day. Emails on failure.
   0 */6 * * * cd /root/theolan-app/backend && bash deploy/sync-to-neon.sh >> /var/log/theolan-sync.log 2>&1 || bash deploy/send-alert.sh "[ALERT] Neon sync failed" "sync-to-neon.sh exited with an error. Check /var/log/theolan-sync.log on the VPS."

   # Daily watchdog (09:00, away from the other two): catches the job never having
   # RUN at all, not just it failing — see deploy/check-cron-health.sh.
   0 9 * * * cd /root/theolan-app/backend && bash deploy/check-cron-health.sh >> /var/log/theolan-cron-health.log 2>&1
   ```

   **Alerting setup, one time:** `deploy/send-alert.sh` sends through the same
   Brevo account the app already uses, via `msmtp` — no new account. If
   `/root/.msmtprc` doesn't already exist:

   ```bash
   apt-get install -y msmtp msmtp-mta
   SMTP_PASS=$(grep "^SMTP_PASS=" ~/theolan-app/backend/.env | cut -d= -f2-)
   cat > /root/.msmtprc <<EOF
   defaults
   auth           on
   tls            on
   tls_starttls   on
   tls_trust_file /etc/ssl/certs/ca-certificates.crt
   logfile        /var/log/msmtp.log

   account        brevo
   host           smtp-relay.brevo.com
   port           2525
   from           noreply@theolanalumint.co.ke
   user           b3705e001@smtp-brevo.com
   password       $SMTP_PASS

   account default : brevo
   EOF
   chmod 600 /root/.msmtprc
   ```

   Test it sends: `bash deploy/send-alert.sh "test" "just checking"` and confirm
   the email arrives at info@theolanalumint.co.ke.

   **Limits of this alerting, honestly:** if cron itself stops running, or the VPS
   is down, or `check-cron-health.sh`'s own entry gets removed, nothing fires —
   a local watchdog can't watch itself. A true guarantee against that needs an
   external, third-party dead-man's-switch service (e.g. healthchecks.io), which
   wasn't set up here since creating a new account is the owner's call to make,
   not something to do unasked.

3. **Run each script once by hand** to confirm they work before relying on cron:

   ```bash
   cd /root/theolan-app/backend
   bash deploy/backup-db.sh
   bash deploy/sync-to-neon.sh
   ```

## If Postgres on the VPS fails (the VPS itself is still up)

1. Confirm it's actually Postgres, not the app: `curl localhost:3000/health` — if `database.status`
   is `unhealthy` but the process itself responds, this is the right runbook.
2. Try the obvious recovery first — it's usually enough:
   ```bash
   systemctl status postgresql
   systemctl restart postgresql
   df -h /          # rule out a full disk
   ```
3. **Only if that doesn't fix it**, switch to Neon:
   ```bash
   nano ~/theolan-app/backend/.env
   ```
   Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` to the values from the same
   Neon connection string used in `/root/.neon_sync_env`, then:
   ```bash
   pm2 restart theolan-api
   curl localhost:3000/health
   ```
4. **This puts the site back on Neon's free tier**, with its compute-hour quota — fine as a
   short-term fallback, not a place to stay. Fix the VPS's Postgres and switch `.env` back as
   soon as possible, restart PM2 again.
5. **Data since the last sync is on the VPS's disk, not Neon.** If Postgres itself is unrecoverable
   (not just stopped), whatever changed since the last scheduled sync is only in the most recent
   local backup file (`/root/db-backups/`, if that disk is still readable) — check there before
   assuming it's lost.

## Restoring a local backup (unrelated to Neon — for a bad migration or accidental deletion)

```bash
cd /root/theolan-app/backend
ls -la /root/db-backups/                     # pick the dump to restore
pg_restore --clean --if-exists -h 127.0.0.1 -U theolan_app -d theolan_production /root/db-backups/<file>.dump
```
