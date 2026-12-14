import { query, isPgActive } from '../config/pg.js';
import { fallbackStore } from '../config/db.js';
import { machineFromRow } from './mappers.js';

const COLUMNS = `
  machine_id, name, category, line_location, criticality, status,
  digital_lock_active, active_lock_id, active_lock_timestamp,
  active_lock_technician_id, last_maintenance_date,
  total_breakdowns_count, health_score, created_at, updated_at
`;

export async function findAll() {
  if (isPgActive()) {
    const { rows } = await query(`select ${COLUMNS} from machines order by machine_id`);
    return rows.map(machineFromRow);
  }
  return fallbackStore.machines;
}

export async function findById(machineId, client = null, forUpdate = false) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from machines where machine_id = $1${forUpdate ? ' for update' : ''}`,
      [machineId],
      client
    );
    return machineFromRow(rows[0]);
  }
  return fallbackStore.machines.find((m) => m.machineId === machineId) || null;
}

export async function findByQuery(rawQuery) {
  const q = String(rawQuery || '').trim();
  if (!q) return null;
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from machines
        where upper(machine_id) = upper($1)
           or upper(name) like '%' || upper($1) || '%'
        order by (upper(machine_id) = upper($1)) desc
        limit 1`,
      [q]
    );
    return machineFromRow(rows[0]);
  }

  const upper = q.toUpperCase();
  return (
    fallbackStore.machines.find((m) => m.machineId.toUpperCase() === upper) ||
    fallbackStore.machines.find((m) => m.name.toUpperCase().includes(upper)) ||
    null
  );
}

export async function insert(machine, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `insert into machines (
         machine_id, name, category, line_location, criticality, status,
         digital_lock_active, active_lock_id, active_lock_timestamp,
         active_lock_technician_id, last_maintenance_date,
         total_breakdowns_count, health_score
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       returning ${COLUMNS}`,
      [
        machine.machineId,
        machine.name,
        machine.category,
        machine.lineLocation,
        machine.criticality || 'MEDIUM',
        machine.status || 'AVAILABLE',
        Boolean(machine.digitalLockActive),
        machine.activeLockId || null,
        machine.activeLockTimestamp || null,
        machine.activeLockTechnicianId || null,
        machine.lastMaintenanceDate || new Date(),
        machine.totalBreakdownsCount || 0,
        machine.healthScore ?? 100
      ],
      client
    );
    return machineFromRow(rows[0]);
  }

  const stored = {
    ...machine,
    status: machine.status || 'AVAILABLE',
    digitalLockActive: Boolean(machine.digitalLockActive),
    activeLockId: machine.activeLockId || null,
    activeLockTimestamp: machine.activeLockTimestamp || null,
    activeLockTechnicianId: machine.activeLockTechnicianId || null,
    lastMaintenanceDate: machine.lastMaintenanceDate || new Date(),
    totalBreakdownsCount: machine.totalBreakdownsCount || 0,
    healthScore: machine.healthScore ?? 100,
    createdAt: machine.createdAt || new Date(),
    updatedAt: new Date()
  };
  fallbackStore.machines.push(stored);
  return stored;
}

export async function update(machine, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `update machines set
         name = $2, category = $3, line_location = $4, criticality = $5,
         status = $6, digital_lock_active = $7, active_lock_id = $8,
         active_lock_timestamp = $9, active_lock_technician_id = $10,
         last_maintenance_date = $11, total_breakdowns_count = $12,
         health_score = $13, updated_at = now()
       where machine_id = $1
       returning ${COLUMNS}`,
      [
        machine.machineId,
        machine.name,
        machine.category,
        machine.lineLocation,
        machine.criticality,
        machine.status,
        Boolean(machine.digitalLockActive),
        machine.activeLockId || null,
        machine.activeLockTimestamp || null,
        machine.activeLockTechnicianId || null,
        machine.lastMaintenanceDate || new Date(),
        machine.totalBreakdownsCount || 0,
        machine.healthScore ?? 100
      ],
      client
    );
    return machineFromRow(rows[0]);
  }

  const stored = fallbackStore.machines.find((m) => m.machineId === machine.machineId);
  if (!stored) return null;
  Object.assign(stored, machine, { updatedAt: new Date() });
  return stored;
}
