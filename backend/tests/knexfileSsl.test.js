// The database moved off Neon to a self-hosted Postgres on the same VPS as the backend
// (audit #148). Neon (and any other cloud host) requires SSL; a local Postgres on the same
// box speaks plain TCP with no SSL listener at all, so forcing SSL there fails outright with
// "the server does not support SSL connections" — that would have taken the whole site down
// silently the moment DB_HOST changed. knexfile.js decides ssl from the host, in one place,
// for both the DATABASE_URL and DB_* code paths. This test drives that decision directly
// through environment variables and a fresh module load, the only way to observe it — the
// file has no exports.

import { jest } from '@jest/globals';

const ENV_KEYS = ['DATABASE_URL', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
const savedEnv = {};

beforeEach(() => {
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

// dotenv.config() runs at import time and would silently overwrite whatever this test sets,
// so .env is muted here — this test controls every relevant variable itself.
jest.unstable_mockModule('dotenv', () => ({ default: { config: () => {} } }));

const loadKnexfile = async () => {
  jest.resetModules();
  const mod = await import('../knexfile.js?t=' + Math.random()); // bypass the module cache
  return mod.default;
};

describe('production SSL follows the host, not a hardcoded rule (DB_* variables)', () => {
  it('requires SSL for a cloud host (Neon)', async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.DB_HOST = 'ep-curly-wave-azh71noe.c-3.ap-southeast-1.aws.neon.tech';
    process.env.DB_USER = 'u';
    process.env.DB_PASSWORD = 'p';
    process.env.DB_NAME = 'd';
    const config = await loadKnexfile();
    expect(config.production.connection.ssl).toEqual({ rejectUnauthorized: false });
  });

  it.each(['localhost', '127.0.0.1', '::1'])('disables SSL for a local host (%s) — a local server has no SSL listener', async (host) => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.DB_HOST = host;
    process.env.DB_USER = 'theolan_app';
    process.env.DB_PASSWORD = 'p';
    process.env.DB_NAME = 'theolan_production';
    const config = await loadKnexfile();
    expect(config.production.connection.ssl).toBe(false);
  });
});

// NOTE: `production` builds its connection straight from DB_HOST/DB_USER/DB_PASSWORD/DB_NAME —
// it does NOT read DATABASE_URL at all (only development/staging/test do, via the shared
// connectionConfig above them in the file). That split predates this change and this file
// doesn't alter it; the tests below cover DATABASE_URL against `development`, the environment
// that actually parses it, so a rewrite that accidentally wired DATABASE_URL into `production`
// — or broke it for `development` — would be caught either way.
describe('the same rule applies to development/staging/test, which DO read DATABASE_URL', () => {
  it('requires SSL for a cloud DATABASE_URL', async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.DATABASE_URL = 'postgres://u:p@ep-example.neon.tech:5432/d';
    const config = await loadKnexfile();
    expect(config.development.connection.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('disables SSL for a localhost DATABASE_URL', async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.DATABASE_URL = 'postgres://theolan_app:p@localhost:5432/theolan_production';
    const config = await loadKnexfile();
    expect(config.development.connection.ssl).toBe(false);
  });

  it('production ignores DATABASE_URL entirely and falls back to its own DB_* defaults', async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.DATABASE_URL = 'postgres://theolan_app:p@localhost:5432/theolan_production';
    const config = await loadKnexfile();
    // DB_HOST is unset here, so sslFor(undefined) is not local — documents the real behavior.
    expect(config.production.connection.host).toBeUndefined();
    expect(config.production.connection.ssl).toEqual({ rejectUnauthorized: false });
  });
});

describe('the connection details themselves still come through correctly', () => {
  it('a local DB_* config carries the real host, user, password and database', async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_USER = 'theolan_app';
    process.env.DB_PASSWORD = 'secret';
    process.env.DB_NAME = 'theolan_production';
    const config = await loadKnexfile();
    expect(config.production.connection).toMatchObject({
      host: '127.0.0.1',
      user: 'theolan_app',
      password: 'secret',
      database: 'theolan_production',
      ssl: false
    });
  });
});
