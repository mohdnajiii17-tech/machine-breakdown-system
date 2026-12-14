/**
 * Row/object mappers. Postgres returns snake_case columns; the Express routes,
 * services and frontend all expect camelCase. These mappers are the only place
 * that translation happens.
 */

export function userFromRow(row, { includePassword = false } = {}) {
  if (!row) return null;
  const user = {
    userId: row.user_id,
    name: row.name,
    email: row.email,
    role: row.role,
    skills: row.skills || [],
    isAvailable: row.is_available,
    activeWorkloadCount: row.active_workload_count,
    assignedMachines: row.assigned_machines || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
  if (includePassword) user.passwordHash = row.password_hash;
  return user;
}

export function machineFromRow(row) {
  if (!row) return null;
  return {
    machineId: row.machine_id,
    name: row.name,
    category: row.category,
    lineLocation: row.line_location,
    criticality: row.criticality,
    status: row.status,
    digitalLockActive: row.digital_lock_active,
    activeLockId: row.active_lock_id,
    activeLockTimestamp: row.active_lock_timestamp,
    activeLockTechnicianId: row.active_lock_technician_id,
    lastMaintenanceDate: row.last_maintenance_date,
    totalBreakdownsCount: row.total_breakdowns_count,
    healthScore: row.health_score,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function breakdownFromRow(row) {
  if (!row) return null;
  return {
    breakdownId: row.breakdown_id,
    machineId: row.machine_id,
    reportedBy: row.reported_by,
    reportedSymptom: row.reported_symptom,
    symptomLabel: row.symptom_label,
    notes: row.notes,
    photoUrl: row.photo_url,
    calculatedPriorityScore: row.calculated_priority_score,
    priorityTier: row.priority_tier,
    priorityFactors: row.priority_factors || {},
    status: row.status,
    assignedTechnicianId: row.assigned_technician_id,
    repeatedFailureFlag: row.repeated_failure_flag,
    repeatedFailureDetails: row.repeated_failure_details || {},
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function jobCardFromRow(row) {
  if (!row) return null;
  return {
    jobId: row.job_id,
    breakdownId: row.breakdown_id,
    machineId: row.machine_id,
    assignedTechnicianId: row.assigned_technician_id,
    assignedBySupervisorId: row.assigned_by_supervisor_id,
    jobStage: row.job_stage,
    surfacedHistory: row.surfaced_history || {},
    checklist: row.checklist || [],
    findingsText: row.findings_text,
    actionTakenText: row.action_taken_text,
    partsUsed: row.parts_used || [],
    partUnavailableFlag: row.part_unavailable_flag,
    partUnavailableNotes: row.part_unavailable_notes,
    supervisorInspection: row.supervisor_inspection || {},
    startTime: row.start_time,
    completionTime: row.completion_time,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function sparePartFromRow(row) {
  if (!row) return null;
  return {
    partId: row.part_id,
    name: row.name,
    category: row.category,
    currentStock: Number(row.current_stock),
    minStockThreshold: Number(row.min_stock_threshold),
    unitCost: Number(row.unit_cost),
    compatibleMachineCategories: row.compatible_machine_categories || [],
    binLocation: row.bin_location,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function auditLogFromRow(row) {
  if (!row) return null;
  return {
    logId: row.log_id,
    timestamp: row.timestamp,
    actorUserId: row.actor_user_id,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    actionType: row.action_type,
    machineId: row.machine_id,
    breakdownId: row.breakdown_id,
    previousState: row.previous_state,
    newState: row.new_state,
    details: row.details,
    createdAt: row.created_at
  };
}

export function notificationFromRow(row) {
  if (!row) return null;
  return {
    notificationId: row.notification_id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    machineId: row.machine_id,
    breakdownId: row.breakdown_id,
    jobId: row.job_id,
    isRead: row.is_read,
    createdAt: row.created_at
  };
}

export function toJson(value) {
  if (value === undefined || value === null) return null;
  return JSON.stringify(value);
}
