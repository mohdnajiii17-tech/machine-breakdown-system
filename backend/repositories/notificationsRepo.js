import { query, isPgActive } from '../config/pg.js';
import { fallbackStore } from '../config/db.js';
import { notificationFromRow } from './mappers.js';
import { makeId } from '../utils/ids.js';

const COLUMNS = `
  notification_id, user_id, type, title, message,
  machine_id, breakdown_id, job_id, is_read, created_at
`;

export async function listForUser(userId, limit = 50) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from notifications
        where user_id = $1
        order by created_at desc
        limit $2`,
      [userId, limit]
    );
    return rows.map(notificationFromRow);
  }
  return fallbackStore.notifications
    .filter((n) => n.userId === userId)
    .slice(0, limit);
}

export async function countUnread(userId) {
  if (isPgActive()) {
    const { rows } = await query(
      'select count(*)::int as count from notifications where user_id = $1 and is_read = false',
      [userId]
    );
    return rows[0]?.count || 0;
  }
  return fallbackStore.notifications.filter((n) => n.userId === userId && !n.isRead).length;
}

export async function markRead(notificationId, userId) {
  if (isPgActive()) {
    const { rows } = await query(
      `update notifications set is_read = true
        where notification_id = $1 and user_id = $2
        returning ${COLUMNS}`,
      [notificationId, userId]
    );
    return notificationFromRow(rows[0]);
  }

  const notification = fallbackStore.notifications.find(
    (n) => n.notificationId === notificationId && n.userId === userId
  );
  if (!notification) return null;
  notification.isRead = true;
  return notification;
}

export async function createForUserIds(userIds = [], payload = {}, client = null) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (!uniqueIds.length) return [];

  const records = uniqueIds.map((userId) => ({
    notificationId: makeId('NTF'),
    userId,
    type: payload.type || 'INFO',
    title: payload.title || 'Notification',
    message: payload.message || '',
    machineId: payload.machineId || null,
    breakdownId: payload.breakdownId || null,
    jobId: payload.jobId || null,
    isRead: false
  }));

  if (isPgActive()) {
    const placeholders = records.map(
      (_, index) => `($${index * 9 + 1},$${index * 9 + 2},$${index * 9 + 3},$${index * 9 + 4},$${index * 9 + 5},$${index * 9 + 6},$${index * 9 + 7},$${index * 9 + 8},$${index * 9 + 9})`
    );
    const params = records.flatMap((record) => [
      record.notificationId,
      record.userId,
      record.type,
      record.title,
      record.message,
      record.machineId,
      record.breakdownId,
      record.jobId,
      record.isRead
    ]);
    const { rows } = await query(
      `insert into notifications (
         notification_id, user_id, type, title, message,
         machine_id, breakdown_id, job_id, is_read
       ) values ${placeholders.join(',')}
       returning ${COLUMNS}`,
      params,
      client
    );
    return rows.map(notificationFromRow);
  }

  const stored = records.map((record) => ({ ...record, createdAt: new Date() }));
  fallbackStore.notifications.unshift(...stored);
  return stored;
}

export async function createForRoles(roles = [], payload = {}, client = null) {
  if (!roles.length) return [];
  let recipients = [];

  if (isPgActive()) {
    const { rows } = await query(
      'select user_id from users where role = any($1::text[])',
      [roles],
      client
    );
    recipients = rows.map((row) => row.user_id);
  } else {
    recipients = fallbackStore.users
      .filter((user) => roles.includes(user.role))
      .map((user) => user.userId);
  }

  return createForUserIds(recipients, payload, client);
}
