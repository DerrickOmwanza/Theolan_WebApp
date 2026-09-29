import dotenv from 'dotenv';

dotenv.config();

// Support both DATABASE_URL (from Render PostgreSQL) and individual variables
const databaseUrl = process.env.DATABASE_URL;
const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_POOL_MIN, DB_POOL_MAX } = process.env;

// A cloud Postgres host (Neon, Render) requires SSL, and a hosted server rarely has a
// certificate pg's client will already trust — hence rejectUnauthorized: false. A database
// on localhost (audit #148: self-hosted on the same VPS as the backend, replacing Neon)
// speaks plain TCP and has no SSL listener at all, so forcing SSL there fails outright with
// "the server does not support SSL connections". One rule decides it everywhere the
// connection is built, so the two code paths below (DATABASE_URL and DB_* vars) can't drift.
const isLocalHost = (host) => host === 'localhost' || host === '127.0.0.1' || host === '::1';
const sslFor = (host) => (isLocalHost(host) ? false : { rejectUnauthorized: false });

// If DATABASE_URL is set, parse it
let connectionConfig;
if (databaseUrl) {
  const url = new URL(databaseUrl);
  connectionConfig = {
    host: url.hostname,
    port: url.port,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1), // Remove leading slash
    ssl: sslFor(url.hostname)
  };
} else {
  const host = DB_HOST || 'localhost';
  connectionConfig = {
    host,
    port: DB_PORT || 5432,
    user: DB_USER || 'postgres',
    password: DB_PASSWORD || 'postgres',
    database: DB_NAME || 'theolan_dev',
    ssl: sslFor(host)
  };
}

export default {
  development: {
    client: 'pg',
    connection: connectionConfig,
    pool: {
      min: parseInt(DB_POOL_MIN) || 2,
      max: parseInt(DB_POOL_MAX) || 20,
      idleTimeoutMillis: 30000
    },
    migrations: {
      directory: './migrations',
      extension: 'js'
    },
    seeds: {
      directory: './seeds',
      extension: 'js'
    }
  },

  staging: {
    client: 'pg',
    connection: connectionConfig,
    pool: {
      min: parseInt(DB_POOL_MIN) || 5,
      max: parseInt(DB_POOL_MAX) || 20,
      idleTimeoutMillis: 30000
    },
    migrations: {
      directory: './migrations',
      extension: 'js'
    },
    seeds: {
      directory: './seeds',
      extension: 'js'
    }
  },

  // Test environment configuration for unit tests
  test: {
    client: 'pg',
    connection: connectionConfig,
    pool: {
      min: 1,
      max: 5,
      idleTimeoutMillis: 30000
    },
    migrations: {
      directory: './migrations',
      extension: 'js'
    },
    seeds: {
      directory: './seeds',
      extension: 'js'
    }
  },

  production: {
    client: 'pg',
    connection: {
      host: DB_HOST,
      port: DB_PORT || 5432,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      ssl: sslFor(DB_HOST)
    },
    pool: {
      min: parseInt(DB_POOL_MIN) || 5,
      max: parseInt(DB_POOL_MAX) || 20,
      idleTimeoutMillis: 30000
    },
    migrations: {
      directory: './migrations',
      extension: 'js'
    },
    seeds: {
      directory: './seeds',
      extension: 'js'
    }
  }
};
