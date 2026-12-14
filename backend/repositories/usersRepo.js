import { query, isPgActive } from '../config/pg.js';
import { fallbackStore } from '../config/db.js';
import { userFromRow } from './mappers.js';

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

const PUBLIC_COLUMNS = `
  user_id, name, email, role, skills, is_available,
  active_workload_count, assigned_machines, created_at, updated_at
`;

export async function findAll() {
  if (isPgActive()) {
    const { rows } = await query(`select ${PUBLIC_COLUMNS} from users order by role, name`);
    return rows.map((row) => userFromRow(row));
  }
  return fallbackStore.users.map(publicUser);
}

export async function findByLogin(login) {
  if (!login) return null;
  if (isPgActive()) {
    const { rows } = await query(
      'select * from users where user_id = $1 or lower(email) = lower($1) limit 1',
      [login]
    );
    return userFromRow(rows[0], { includePassword: true });
  }
  const user = fallbackStore.users.find(
    (u) => u.userId === login || u.email.toLowerCase() === String(login).toLowerCase()
  );
  return user ? { ...user, passwordHash: user.passwordHash } : null;
}

export async function findById(userId) {
  if (isPgActive()) {
    const { rows } = await query(`select ${PUBLIC_COLUMNS} from users where user_id = $1`, [userId]);
    return userFromRow(rows[0]);
  }
  return publicUser(fallbackStore.users.find((u) => u.userId === userId));
}

export async function findByRoles(roles = []) {
  if (!roles.length) return [];
  if (isPgActive()) {
    const { rows } = await query(
      `select ${PUBLIC_COLUMNS} from users where role = any($1::text[]) order by name`,
      [roles]
    );
    return rows.map((row) => userFromRow(row));
  }
  return fallbackStore.users
    .filter((u) => roles.includes(u.role))
    .map(publicUser);
}

export async function incrementWorkload(userId, delta, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `update users
          set active_workload_count = greatest(0, active_workload_count + $2),
              updated_at = now()
        where user_id = $1
        returning ${PUBLIC_COLUMNS}`,
      [userId, delta],
      client
    );
    return userFromRow(rows[0]);
  }

  const user = fallbackStore.users.find((u) => u.userId === userId);
  if (user) {
    user.activeWorkloadCount = Math.max(0, (user.activeWorkloadCount || 0) + delta);
  }
  return publicUser(user);
}

export async function updatePassword(userId, passwordHash) {
  if (isPgActive()) {
    const { rows } = await query(
      `update users set password_hash = $2, updated_at = now()
        where user_id = $1 returning user_id`,
      [userId, passwordHash]
    );
    return Boolean(rows[0]);
  }

  const user = fallbackStore.users.find((u) => u.userId === userId);
  if (!user) return false;
  user.passwordHash = passwordHash;
  return true;
}
