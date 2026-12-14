import pg from 'pg';
import { fallbackStore } from './db.js';
import { pgOptionsFromConnectionString } from './pgConnection.js';

const { Pool } = pg;

function isProductionRuntime() {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.CONTEXT === 'production' ||
    process.env.NETLIFY === 'true'
  );
}

let pool = null;
let pgActive = false;
let initPromise = null;

/**
 * Create the connection pool and verify connectivity.
 * Safe to call multiple times; the promise is cached.
 */
export function initDb() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      if (isProductionRuntime()) {
        throw new Error(
          'DATABASE_URL is required in production. Set it in the environment before starting the API.'
        );
      }
      pgActive = false;
      console.warn('[Database] DATABASE_URL is not set. Using in-memory fallback store.');
      return false;
    }

    if (!pool) {
      const pgOptions = pgOptionsFromConnectionString(connectionString);
      if (pgOptions.ssl && pgOptions.ssl.rejectUnauthorized === false) {
        console.warn(
          '[Database] TLS certificate chain verification is disabled for this connection.'
        );
      }
      pool = new Pool({
        ...pgOptions,
        max: Number(process.env.PG_POOL_MAX || 3),
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 8_000
      });
      pool.on('error', (err) => {
        console.error('[Database] Idle Postgres client error:', err.message);
      });
    }

    try {
      await pool.query('select 1');
      pgActive = true;
      console.log('[Database] Connected to PostgreSQL.');
      return true;
    } catch (err) {
      pgActive = false;
      if (isProductionRuntime()) {
        throw new Error(`PostgreSQL connection failed in production: ${err.message}`);
      }
      console.error('[Database] PostgreSQL connection failed:', err.message);
      console.warn('[Database] Using in-memory fallback store.');
      return false;
    }
  })();

  return initPromise;
}

export function isPgActive() {
  return pgActive;
}

/**
 * Run a query. Pass a transaction client to participate in a transaction.
 */
export async function query(text, params = [], client = null) {
  const executor = client || pool;
  if (!executor) {
    throw new Error('PostgreSQL is not configured (missing DATABASE_URL).');
  }
  return executor.query(text, params);
}

/**
 * Execute fn inside a transaction when Postgres is active.
 * In fallback mode, fn receives null and the in-memory store is
 * snapshotted/restored so a failed operation does not leave partial state.
 */
export async function withTransaction(fn) {
  if (!pgActive || !pool) {
    const snapshot = structuredClone(fallbackStore);
    try {
      return await fn(null);
    } catch (err) {
      // Restore arrays in place so existing references stay valid.
      for (const key of Object.keys(fallbackStore)) {
        if (Array.isArray(snapshot[key])) {
          fallbackStore[key].splice(0, fallbackStore[key].length, ...snapshot[key]);
        } else {
          fallbackStore[key] = snapshot[key];
        }
      }
      throw err;
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('[Database] Rollback failed:', rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    pgActive = false;
    initPromise = null;
  }
}
