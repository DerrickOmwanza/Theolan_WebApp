// Deploy-time database migration step. Run as `npm run migrate:deploy`.
//
// This is the ONLY place migrations should run automatically. It is invoked as
// the platform's Build Command (free tier) or Pre-Deploy Command (paid) — NOT
// from `npm start` / the server process. A failed migration must abort the
// deploy and leave the currently-running service untouched, never crash-loop it
// (see audit log #15, #71 and BL-05). Exits non-zero on failure so the platform
// fails the deploy.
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
