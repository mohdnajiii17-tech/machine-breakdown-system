import '../config/env.js';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { pgOptionsFromConnectionString } from '../config/pgConnection.js';

const { Client } = pg;

const [, , userId, newPassword] = process.argv;

if (!userId || !newPassword) {
  console.error('Usage: npm run db:set-password -- <userId> <newPassword>');
  console.error('Example: npm run db:set-password -- USR-OP-01 MyNewPass123');
  process.exit(1);
}

if (newPassword.length < 8) {
  console.error('Password must be at least 8 characters.');
  process.exit(1);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set. Add it to .env or set it in your shell.');
  process.exit(1);
}

const client = new Client(pgOptionsFromConnectionString(connectionString));

try {
  await client.connect();
  const passwordHash = await bcrypt.hash(newPassword, 10);
  const { rowCount } = await client.query(
    'update users set password_hash = $2, updated_at = now() where user_id = $1',
    [userId, passwordHash]
  );

  if (rowCount === 0) {
    console.error(`No user found with ID '${userId}'.`);
    process.exitCode = 1;
  } else {
    console.log(`Password updated for ${userId}.`);
  }
} catch (err) {
  console.error('Password update failed:', err.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
