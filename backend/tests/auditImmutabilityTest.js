/**
 * Postgres append-only audit test.
 *
 * Requires DATABASE_URL to point at a database that has been initialised with
 * `npm run db:init`.
 */
import '../config/env.js';
import pg from 'pg';
import { pgOptionsFromConnectionString } from '../config/pgConnection.js';

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}

const client = new Client(pgOptionsFromConnectionString(connectionString));

let failures = 0;

function check(condition, label, detail = '') {
  if (condition) {
    console.log(`PASS  ${label}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

try {
  await client.connect();

  const before = await client.query('select count(*)::int as count from audit_logs');
  const target = await client.query('select log_id from audit_logs order by timestamp limit 1');

  if (!target.rows[0]) {
    check(false, 'audit_logs has a row to protect', 'seed or workflow produced no audit entries');
  } else {
    const logId = target.rows[0].log_id;

    let updateError = null;
    try {
      await client.query('update audit_logs set details = details where log_id = $1', [logId]);
    } catch (err) {
      updateError = err;
    }
    check(
      Boolean(updateError && /append-only/i.test(updateError.message)),
      'UPDATE on audit_logs is rejected by the trigger',
      updateError?.message
    );

    let deleteError = null;
    try {
      await client.query('delete from audit_logs where log_id = $1', [logId]);
    } catch (err) {
      deleteError = err;
    }
    check(
      Boolean(deleteError && /append-only/i.test(deleteError.message)),
      'DELETE on audit_logs is rejected by the trigger',
      deleteError?.message
    );

    const after = await client.query('select count(*)::int as count from audit_logs');
    check(
      after.rows[0].count === before.rows[0].count,
      'audit_logs row count is unchanged after rejected mutations'
    );
  }
} catch (err) {
  failures += 1;
  console.error('Unexpected audit test error:', err);
} finally {
  await client.end().catch(() => {});
}

console.log(`\n=== Audit immutability: ${failures === 0 ? 'PASS' : 'FAIL'} ===`);
if (failures > 0) process.exitCode = 1;
