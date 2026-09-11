// PM2 process definition for the VPS.
//
// `.cjs` deliberately — backend/package.json has "type": "module", and a
// plain `.js` file here would be parsed as ESM, but PM2's own config loader
// expects `module.exports`. Node always treats a `.cjs` file as CommonJS
// regardless of the package's "type" field, so this works either way.
//
// Usage (run from backend/):
//   pm2 start deploy/ecosystem.config.cjs   # first time — no --env flag needed,
//                                            # the `env` block below applies always
//   pm2 save                                # persist the process list
//   pm2 startup                             # prints a systemd command —
//                                            # run it once, as root, so PM2
//                                            # itself survives a VPS reboot
//
// Redeploys: `pm2 reload theolan-api` — NOT `pm2 restart`. Reload starts the
// new process and waits for it to be ready before killing the old one, so a
// deploy doesn't drop in-flight requests. `deploy/deploy.sh` does this for you.

const path = require('path');

module.exports = {
  apps: [
    {
      name: 'theolan-api',
      script: './src/server.js',
      cwd: path.join(__dirname, '..'),

      // Single instance by default — the safe, verified-compatible choice
      // for an ESM app. See "Scaling past one instance" below before
      // changing this.
      exec_mode: 'fork',
      instances: 1,

      env: {
        NODE_ENV: 'production',
        // Node 20's dual-stack "Happy Eyeballs" connection logic
        // (autoSelectFamily, on by default here) hangs and times out
        // connecting to Neon from this VPS even though a direct, single-
        // family socket to the exact same address connects in under half a
        // second — confirmed with net.connect({family:4}) vs the default.
        // Not a real network problem; a known category of Node 18-20 bug
        // with mixed A/AAAA DNS answers. Disabling it is the fix, not a
        // workaround. See audit #109.
        NODE_OPTIONS: '--no-network-family-autoselection'
      },

      // 1GB VPS: Nginx, Postgres client buffers and the OS need headroom
      // too. Restart a worker that leaks past this rather than let it
      // starve everything else on the box.
      max_memory_restart: '400M',

      // server.js's own graceful shutdown (SIGTERM/SIGINT -> drain -> close
      // DB/Redis) force-kills itself after 10s if it stalls. Give PM2's own
      // SIGKILL a longer fuse than that, or PM2 kills the process before its
      // own graceful path gets the chance to finish.
      kill_timeout: 12000,

      // A crash loop (bad deploy, missing env var) should give up loudly,
      // not spin forever eating CPU.
      min_uptime: '15s',
      max_restarts: 10,
      restart_delay: 3000,

      out_file: './logs/pm2-out.log',
      error_file: './logs/pm2-error.log',
      merge_logs: true,
      time: true,

      // Deploys are explicit (`pm2 reload`), never a file-watch hot-reload
      // in production.
      watch: false
    }
  ]
};

// ---------------------------------------------------------------------------
// Scaling past one instance (only once the VPS has more than one CPU core —
// check with `nproc` first; cluster mode on a single core buys nothing):
//
//   exec_mode: 'cluster',
//   instances: 'max',   // or a fixed number
//
// Two things silently assume a single instance today and MUST be revisited
// before doing this:
//
//   1. DB_POOL_MAX (backend/knexfile.js) is PER INSTANCE. 4 instances at the
//      default max:20 each is up to 80 simultaneous connections to Neon from
//      this app alone — check that against the Neon plan's connection limit
//      first, and lower DB_POOL_MAX per instance accordingly.
//   2. express-rate-limit's store (backend/src/server.js) is in-memory and
//      therefore per instance too, so the effective rate limit becomes
//      (configured max x instances), not the configured max. Fix: set
//      REDIS_HOST so every instance shares one counter — the app already
//      supports this (backend/src/config/redis.js), it's just unset today.
// ---------------------------------------------------------------------------
