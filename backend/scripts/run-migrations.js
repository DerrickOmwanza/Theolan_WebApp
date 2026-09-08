// Deploy-time database migration step. Run as `npm run migrate:deploy`.
//
// This is the ONLY automatic migration entry point. It runs as a distinct step
// BEFORE the server process — as the container CMD's first `&&` clause on the
// current free Docker service, or (ideally) as a Render Pre-Deploy Command once
// on a paid instance. It is deliberately NOT part of `npm start` / server.js.
//
// It exits non-zero on failure so the server never starts, the new container
// fails its /health check, and Render keeps the previous version live. See
// audit log #15, #71 and BL-05 for the free-tier limitation and the real fix.
import knex from 'knex';
import knexfile from '../knexfile.js';

const env = process.env.NODE_ENV || 'production';
const config = knexfile[env];

const db = knex(config);

async function runMigrations() {
  try {
    console.log('Running migrations...');
    await db.migrate.latest();
    console.log('✓ Migrations complete');
    process.exit(0);
  } catch (error) {
    console.error('Migration error:', error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

runMigrations();
