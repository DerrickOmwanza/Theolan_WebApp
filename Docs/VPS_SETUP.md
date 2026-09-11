# VPS setup — backend only

The frontend stays on Vercel. Only the backend API moves here (BL-04), reachable
at `api.theolanalumint.co.ke`. This is the one-time setup for a fresh Ubuntu VPS;
after this, `backend/deploy/deploy.sh` handles every future release.

See `Docs/AUDIT_LOG.md` #106 and the Cutover Inspection report for the reasoning
behind each piece here — this doc is the "how", that one is the "why".

## 0. Before you start

- [ ] DNS: `api` A/CNAME record for `theolanalumint.co.ke` pointed at this VPS's
      IP (apex + `www` stay pointed at Vercel — don't touch those).
- [ ] SSH access confirmed (the key already generated for this — see project
      memory — should already be on the box from the HostAfrica checkout).
- [ ] Every Render environment variable copied somewhere safe. You'll need all
      of them in step 5.

## 1. System packages

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git ufw nginx
```

Node 20, matching `backend/package.json`'s `engines` field:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # expect v20.x
```

PM2, installed globally:

```bash
sudo npm install -g pm2
```

## 2. Firewall

Only SSH, HTTP and HTTPS should be reachable — Node's own port 3000 stays
internal, reached only via Nginx's reverse proxy on the same box.

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'   # opens 80 + 443
sudo ufw enable
sudo ufw status
```

## 3. Get the code

```bash
git clone <this repo's URL> theolan-app
cd theolan-app/backend
npm install --omit=dev
```

## 4. Nginx + SSL

```bash
sudo cp deploy/nginx-api.conf /etc/nginx/sites-available/api.theolanalumint.co.ke
sudo ln -s /etc/nginx/sites-available/api.theolanalumint.co.ke /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Then get a certificate — this edits the file above in place to add the
`ssl_certificate` lines and sets up auto-renewal:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.theolanalumint.co.ke
```

Confirm renewal is actually scheduled (certbot sets up a systemd timer or cron
job on install, but check):

```bash
sudo certbot renew --dry-run
```

## 5. Environment variables

Create `backend/.env` on the VPS with every variable from Render, plus the
ones that change for this move:

```
CORS_ORIGIN=https://theolanalumint.co.ke,https://theolan-web-app-qour.vercel.app
FRONTEND_URL=https://theolanalumint.co.ke
```

And on Vercel, update:

```
VITE_API_BASE_URL=https://api.theolanalumint.co.ke/api/v1
```

Then re-test the M-Pesa callback URL against the new domain before calling
this done — see `Docs/HANDOVER_OPERATIONS.md` §7.

## 6. First deploy

```bash
cd backend
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```

This installs dependencies, runs migrations, and starts the app under PM2 for
the first time (see `deploy/ecosystem.config.cjs` for what that config does
and why). It ends with a `/health` check — don't consider this done until that
line prints `"status":"ok"`.

## 7. Make PM2 survive a reboot

`pm2 save` (already run by `deploy.sh` on first start) snapshots the process
list. `pm2 startup` wires that snapshot into a systemd unit so it comes back
after the VPS itself reboots:

```bash
pm2 startup
# run the ONE command it prints, exactly as printed, as root
```

Confirm it actually works:

```bash
sudo reboot
# wait ~30s, then:
ssh <vps> "curl -fsS https://api.theolanalumint.co.ke/health"
```

## 8. Log rotation

PM2's own log files (`backend/logs/pm2-*.log`) grow forever otherwise, which
matters on a small disk:

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 20M
pm2 set pm2-logrotate:retain 7
```

## 9. External uptime monitor

Point an external monitor (UptimeRobot or similar — free tier is enough) at
`https://api.theolanalumint.co.ke/health`. This is what tells *you* the site
is down before a customer does. Still open from the Cutover Inspection report
— do this now, while you're already in this file.

## Every future deploy

```bash
cd theolan-app
git pull
cd backend
./deploy/deploy.sh
```

## If something goes wrong

- `pm2 logs theolan-api` — the app's own stdout/stderr
- `pm2 describe theolan-api` — restart count, memory, uptime
- `sudo journalctl -u nginx -n 50` / `sudo nginx -t` — Nginx-level errors
- `curl -v https://api.theolanalumint.co.ke/health` — is it Nginx, TLS, or the
  app itself that's failing?
