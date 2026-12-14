import { query, isPgActive } from '../config/pg.js';
import { fallbackStore } from '../config/db.js';
import { breakdownFromRow, toJson } from './mappers.js';

const COLUMNS = `
  breakdown_id, machine_id, reported_by, reported_symptom, symptom_label,
  notes, photo_url, calculated_priority_score, priority_tier,
  priority_factors, status, assigned_technician_id, repeated_failure_flag,
  repeated_failure_details, created_at, updated_at
`;

export async function findAll() {
  if (isPgActive()) {
    const { rows } = await query(`select ${COLUMNS} from breakdowns order by created_at desc`);
    return rows.map(breakdownFromRow);
  }
  return fallbackStore.breakdowns;
}

export async function findById(breakdownId, client = null, forUpdate = false) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from breakdowns where breakdown_id = $1${forUpdate ? ' for update' : ''}`,
      [breakdownId],
      client
    );
    return breakdownFromRow(rows[0]);
  }
  return fallbackStore.breakdowns.find((b) => b.breakdownId === breakdownId) || null;
}

export async function findByMachine(machineId, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from breakdowns where machine_id = $1 order by created_at desc`,
      [machineId],
      client
    );
    return rows.map(breakdownFromRow);
  }
  return fallbackStore.breakdowns.filter((b) => b.machineId === machineId);
}

export async function findActiveByMachine(machineId, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from breakdowns
        where machine_id = $1 and status <> 'CLOSED'
        order by created_at desc limit 1`,
      [machineId],
      client
    );
    return breakdownFromRow(rows[0]);
  }
  return fallbackStore.breakdowns.find((b) => b.machineId === machineId && b.status !== 'CLOSED') || null;
}

export async function insert(breakdown, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `insert into breakdowns (
         breakdown_id, machine_id, reported_by, reported_symptom, symptom_label,
         notes, photo_url, calculated_priority_score, priority_tier,
         priority_factors, status, assigned_technician_id, repeated_failure_flag,
         repeated_failure_details
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14::jsonb)
       returning ${COLUMNS}`,
      [
        breakdown.breakdownId,
        breakdown.machineId,
        breakdown.reportedBy,
        breakdown.reportedSymptom,
        breakdown.symptomLabel,
        breakdown.notes || '',
        breakdown.photoUrl || '',
        breakdown.calculatedPriorityScore,
        breakdown.priorityTier,
        toJson(breakdown.priorityFactors || {}),
        breakdown.status || 'REPORTED',
        breakdown.assignedTechnicianId || null,
        Boolean(breakdown.repeatedFailureFlag),
        toJson(breakdown.repeatedFailureDetails || {})
      ],
      client
    );
    return breakdownFromRow(rows[0]);
  }

  const stored = {
    ...breakdown,
    notes: breakdown.notes || '',
    photoUrl: breakdown.photoUrl || '',
    priorityFactors: breakdown.priorityFactors || {},
    status: breakdown.status || 'REPORTED',
    assignedTechnicianId: breakdown.assignedTechnicianId || null,
    repeatedFailureFlag: Boolean(breakdown.repeatedFailureFlag),
    repeatedFailureDetails: breakdown.repeatedFailureDetails || {},
    createdAt: breakdown.createdAt || new Date(),
    updatedAt: new Date()
  };
  fallbackStore.breakdowns.unshift(stored);
  return stored;
}

export async function update(breakdown, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `update breakdowns set
         machine_id = $2, reported_by = $3, reported_symptom = $4,
         symptom_label = $5, notes = $6, photo_url = $7,
         calculated_priority_score = $8, priority_tier = $9,
         priority_factors = $10::jsonb, status = $11,
         assigned_technician_id = $12, repeated_failure_flag = $13,
         repeated_failure_details = $14::jsonb, updated_at = now()
       where breakdown_id = $1
       returning ${COLUMNS}`,
      [
        breakdown.breakdownId,
        breakdown.machineId,
        breakdown.reportedBy,
        breakdown.reportedSymptom,
        breakdown.symptomLabel,
        breakdown.notes || '',
        breakdown.photoUrl || '',
        breakdown.calculatedPriorityScore,
        breakdown.priorityTier,
        toJson(breakdown.priorityFactors || {}),
        breakdown.status,
        breakdown.assignedTechnicianId || null,
        Boolean(breakdown.repeatedFailureFlag),
        toJson(breakdown.repeatedFailureDetails || {})
      ],
      client
    );
    return breakdownFromRow(rows[0]);
  }

  const stored = fallbackStore.breakdowns.find((b) => b.breakdownId === breakdown.breakdownId);
  if (!stored) return null;
  Object.assign(stored, breakdown, { updatedAt: new Date() });
  return stored;
}
