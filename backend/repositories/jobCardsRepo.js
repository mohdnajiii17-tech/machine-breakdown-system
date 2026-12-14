import { query, isPgActive } from '../config/pg.js';
import { fallbackStore } from '../config/db.js';
import { jobCardFromRow, toJson } from './mappers.js';

const COLUMNS = `
  job_id, breakdown_id, machine_id, assigned_technician_id,
  assigned_by_supervisor_id, job_stage, surfaced_history, checklist,
  findings_text, action_taken_text, parts_used, part_unavailable_flag,
  part_unavailable_notes, supervisor_inspection, start_time, completion_time,
  created_at, updated_at
`;

export async function findAll() {
  if (isPgActive()) {
    const { rows } = await query(`select ${COLUMNS} from job_cards order by created_at desc`);
    return rows.map(jobCardFromRow);
  }
  return fallbackStore.jobCards;
}

export async function findById(jobId, client = null, forUpdate = false) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from job_cards where job_id = $1${forUpdate ? ' for update' : ''}`,
      [jobId],
      client
    );
    return jobCardFromRow(rows[0]);
  }
  return fallbackStore.jobCards.find((j) => j.jobId === jobId) || null;
}

export async function findByBreakdown(breakdownId, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from job_cards where breakdown_id = $1 order by created_at desc limit 1`,
      [breakdownId],
      client
    );
    return jobCardFromRow(rows[0]);
  }
  return fallbackStore.jobCards.find((j) => j.breakdownId === breakdownId) || null;
}

export async function findByMachine(machineId, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `select ${COLUMNS} from job_cards where machine_id = $1 order by created_at desc`,
      [machineId],
      client
    );
    return rows.map(jobCardFromRow);
  }
  return fallbackStore.jobCards.filter((j) => j.machineId === machineId);
}

export async function insert(jobCard, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `insert into job_cards (
         job_id, breakdown_id, machine_id, assigned_technician_id,
         assigned_by_supervisor_id, job_stage, surfaced_history, checklist,
         findings_text, action_taken_text, parts_used, part_unavailable_flag,
         part_unavailable_notes, supervisor_inspection, start_time, completion_time
       ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11::jsonb,$12,$13,$14::jsonb,$15,$16)
       returning ${COLUMNS}`,
      [
        jobCard.jobId,
        jobCard.breakdownId,
        jobCard.machineId,
        jobCard.assignedTechnicianId,
        jobCard.assignedBySupervisorId,
        jobCard.jobStage || 'START',
        toJson(jobCard.surfacedHistory || {}),
        toJson(jobCard.checklist || []),
        jobCard.findingsText || '',
        jobCard.actionTakenText || '',
        toJson(jobCard.partsUsed || []),
        Boolean(jobCard.partUnavailableFlag),
        jobCard.partUnavailableNotes || '',
        toJson(jobCard.supervisorInspection || {}),
        jobCard.startTime || null,
        jobCard.completionTime || null
      ],
      client
    );
    return jobCardFromRow(rows[0]);
  }

  const stored = {
    ...jobCard,
    jobStage: jobCard.jobStage || 'START',
    surfacedHistory: jobCard.surfacedHistory || {},
    checklist: jobCard.checklist || [],
    findingsText: jobCard.findingsText || '',
    actionTakenText: jobCard.actionTakenText || '',
    partsUsed: jobCard.partsUsed || [],
    partUnavailableFlag: Boolean(jobCard.partUnavailableFlag),
    partUnavailableNotes: jobCard.partUnavailableNotes || '',
    supervisorInspection: jobCard.supervisorInspection || {},
    startTime: jobCard.startTime || null,
    completionTime: jobCard.completionTime || null,
    createdAt: jobCard.createdAt || new Date(),
    updatedAt: new Date()
  };
  fallbackStore.jobCards.unshift(stored);
  return stored;
}

export async function update(jobCard, client = null) {
  if (isPgActive()) {
    const { rows } = await query(
      `update job_cards set
         breakdown_id = $2, machine_id = $3, assigned_technician_id = $4,
         assigned_by_supervisor_id = $5, job_stage = $6,
         surfaced_history = $7::jsonb, checklist = $8::jsonb,
         findings_text = $9, action_taken_text = $10, parts_used = $11::jsonb,
         part_unavailable_flag = $12, part_unavailable_notes = $13,
         supervisor_inspection = $14::jsonb, start_time = $15,
         completion_time = $16, updated_at = now()
       where job_id = $1
       returning ${COLUMNS}`,
      [
        jobCard.jobId,
        jobCard.breakdownId,
        jobCard.machineId,
        jobCard.assignedTechnicianId,
        jobCard.assignedBySupervisorId,
        jobCard.jobStage,
        toJson(jobCard.surfacedHistory || {}),
        toJson(jobCard.checklist || []),
        jobCard.findingsText || '',
        jobCard.actionTakenText || '',
        toJson(jobCard.partsUsed || []),
        Boolean(jobCard.partUnavailableFlag),
        jobCard.partUnavailableNotes || '',
        toJson(jobCard.supervisorInspection || {}),
        jobCard.startTime || null,
        jobCard.completionTime || null
      ],
      client
    );
    return jobCardFromRow(rows[0]);
  }

  const stored = fallbackStore.jobCards.find((j) => j.jobId === jobCard.jobId);
  if (!stored) return null;
  Object.assign(stored, jobCard, { updatedAt: new Date() });
  return stored;
}
