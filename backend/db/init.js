import '../config/env.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { pgOptionsFromConnectionString } from '../config/pgConnection.js';

const { Client } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set. Add it to .env or set it in your shell.');
  process.exit(1);
}

const client = new Client(pgOptionsFromConnectionString(connectionString));

try {
  console.log('Connecting to PostgreSQL...');
  await client.connect();

  console.log('Applying schema.sql...');
  const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  await client.query(schema);

  console.log('Applying seed.sql...');
  const seed = await fs.readFile(path.join(__dirname, 'seed.sql'), 'utf8');
  await client.query(seed);

  const { rows } = await client.query(
    "select count(*)::int as users from users"
  );
  console.log(`Database ready. ${rows[0].users} user(s) present.`);
  console.log('Demo password for every seeded account: Demo@1234');
  console.log('Change one with: npm run db:set-password -- <userId> <newPassword>');
} catch (err) {
  console.error('Database initialization failed:', err.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
