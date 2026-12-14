import { query, isPgActive } from '../config/pg.js';
import { fallbackStore } from '../config/db.js';
import { auditLogFromRow } from './mappers.js';
import { makeId } from '../utils/ids.js';

const COLUMNS = `
  log_id, timestamp, actor_user_id, actor_name, actor_role, action_type,
  machine_id, breakdown_id, previous_state, new_state, details, created_at
`;

export async function list(limit = 100) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from audit_logs order by timestamp desc limit $1`,
      [limit]
    );
    return rows.map(auditLogFromRow);
  }
  return fallbackStore.auditLogs.slice(0, limit);
}

export async function listByMachine(machineId, limit = 100) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from audit_logs
        where machine_id = $1 order by timestamp desc limit $2`,
      [machineId, limit]
    );
    return rows.map(auditLogFromRow);
  }
  return fallbackStore.auditLogs
    .filter((log) => log.machineId === machineId)
    .slice(0, limit);
}

export async function insert(entry, client = null) {
  const record = {
    logId: entry.logId || makeId('AUD'),
    timestamp: entry.timestamp || new Date(),
    actorUserId: entry.actorUserId,
    actorName: entry.actorName || 'System',
    actorRole: entry.actorRole || 'SYSTEM',
    actionType: entry.actionType,
    machineId: entry.machineId,
    breakdownId: entry.breakdownId || null,
    previousState: entry.previousState || null,
    newState: entry.newState || null,
    details: entry.details || ''
  };

  if (isPgActive()) {
    const { rows } = await query(
      `insert into audit_logs (
         log_id, timestamp, actor_user_id, actor_name, actor_role,
         action_type, machine_id, breakdown_id, previous_state, new_state, details
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       returning ${COLUMNS}`,
      [
        record.logId,
        record.timestamp,
        record.actorUserId,
        record.actorName,
        record.actorRole,
        record.actionType,
        record.machineId,
        record.breakdownId,
        record.previousState,
        record.newState,
        record.details
      ],
      client
    );
    return auditLogFromRow(rows[0]);
  }

  fallbackStore.auditLogs.unshift(record);
  return record;
}
