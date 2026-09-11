#!/usr/bin/env bash
# VPS release script for the backend. Run from the backend/ directory, after
# `git pull`:
#
#   ./deploy/deploy.sh
#
# What it does, in order — the order is deliberate:
#
#   1. Install production dependencies. `npm install`, not `npm ci` —
#      package-lock.json is gitignored in this repo (backend/.gitignore),
#      so there is no lockfile on the server for `ci` to check against.
#   2. Run migrations as a DISTINCT step, before the running process is
#      touched at all — never inside server.js itself. Uses the existing
#      scripts/run-migrations.js, which exits non-zero on failure, so a bad
#      migration stops here and never reaches a reload.
#   3. `pm2 reload`, not `pm2 restart` — starts the new process and waits
#      for it to be ready before killing the old one, so a redeploy doesn't
#      drop requests that are in flight. First-ever run does `pm2 start`
#      instead, since there's nothing to reload yet.
#   4. Hits /health once and prints the result, so this script's own output
#      tells you immediately whether the deploy actually came back up —
#      never assume from a clean exit code alone.

set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Installing dependencies"
npm install --omit=dev

echo "==> Running migrations"
# NODE_OPTIONS here for the same reason as ecosystem.config.cjs's env block —
# this VPS's Node hangs connecting to Neon with dual-stack autoselection on.
# See audit #109.
NODE_ENV=production NODE_OPTIONS='--no-network-family-autoselection' npm run migrate:deploy

echo "==> Starting/reloading PM2"
# No --env production flag: that only does anything if the config defines a
# matching env_production block, which it doesn't (its plain `env` already
# sets NODE_ENV/NODE_OPTIONS unconditionally) — passing the flag anyway just
# produced a "not defined in process file" warning on every deploy.
if pm2 describe theolan-api > /dev/null 2>&1; then
  pm2 reload deploy/ecosystem.config.cjs
else
  pm2 start deploy/ecosystem.config.cjs
  pm2 save
fi

echo "==> Health check"
# Retries, not one fixed sleep — a fresh process's first real connection to
# Neon has measured at ~3s, and a single early curl reads as a false
# "down" before the app has actually finished starting. Same false-alarm
# shape as audit #108's uptime-monitor timeout, different layer.
PORT="${PORT:-3000}"
ok=""
for i in $(seq 1 10); do
  if curl -fsS "http://localhost:${PORT}/health"; then
    ok=1
    break
  fi
  sleep 1
done
echo ""
if [ -n "$ok" ]; then
  echo "==> Deploy OK"
else
  echo "==> Health check failed after 10s — see: pm2 logs theolan-api"
  exit 1
fi
