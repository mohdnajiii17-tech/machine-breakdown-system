import express from 'express';
import { withTransaction } from '../config/pg.js';
import * as jobCardsRepo from '../repositories/jobCardsRepo.js';
import * as breakdownsRepo from '../repositories/breakdownsRepo.js';
import * as machinesRepo from '../repositories/machinesRepo.js';
import * as sparePartsRepo from '../repositories/sparePartsRepo.js';
import * as usersRepo from '../repositories/usersRepo.js';
import * as auditLogsRepo from '../repositories/auditLogsRepo.js';
import * as notificationsRepo from '../repositories/notificationsRepo.js';
import { surfaceMachineHistory } from '../services/historyRetriever.js';
import { isValidStateTransition, MACHINE_STATES } from '../services/stateMachineGuard.js';
import { authenticateToken, requireRole, IS_PRODUCTION } from '../middleware/auth.js';
import { makeId } from '../utils/ids.js';
import { httpError } from '../utils/httpError.js';

const router = express.Router();

const VALID_STAGES = ['START', 'FINDING', 'ACTION', 'PARTS_USED', 'COMPLETED'];

function ensureTechnicianOwnsJob(req, jobCard) {
  if (req.user.role === 'TECHNICIAN' && jobCard.assignedTechnicianId !== req.user.userId) {
    throw httpError(
      403,
      'NOT_ASSIGNED_TECHNICIAN',
      'Only the technician assigned to this job card can update it.'
    );
  }
}

function expectedInspectionPin() {
  if (process.env.INSPECTION_PIN) return String(process.env.INSPECTION_PIN);
  return IS_PRODUCTION ? null : '1910';
}

// Get all job cards
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const cards = await jobCardsRepo.findAll();
    return res.json(cards);
  } catch (err) {
    next(err);
  }
});

// Assign Technician & Create Ready-Made Job Card (Supervisor)
router.post('/assign', authenticateToken, requireRole(['SUPERVISOR', 'ADMIN']), async (req, res, next) => {
  const { breakdownId, technicianId } = req.body || {};

  if (!breakdownId || !technicianId) {
    return res.status(400).json({
      error: 'MISSING_FIELDS',
      message: 'Breakdown ID and Technician ID are required.'
    });
  }

  try {
    const result = await withTransaction(async (tx) => {
      const breakdown = await breakdownsRepo.findById(breakdownId, tx, true);
      if (!breakdown) {
        throw httpError(404, 'NOT_FOUND', 'Breakdown ticket not found.');
      }

      const machine = await machinesRepo.findById(breakdown.machineId, tx, true);
      if (!machine) {
        throw httpError(404, 'NOT_FOUND', 'Machine not found.');
      }

      const existingJob = await jobCardsRepo.findByBreakdown(breakdownId, tx);
      if (existingJob) {
        throw httpError(
          409,
          'ALREADY_ASSIGNED',
          `Breakdown '${breakdownId}' already has a job card (${existingJob.jobId}).`
        );
      }

      if (machine.status !== MACHINE_STATES.MAINTENANCE_LOCKED) {
        throw httpError(
          400,
          'INVALID_STATE_TRANSITION',
          `Cannot assign a technician while the machine is in status '${machine.status}'.`
        );
      }

      if (!isValidStateTransition(machine.status, MACHINE_STATES.TECHNICIAN_ASSIGNED)) {
        throw httpError(
          400,
          'INVALID_STATE_TRANSITION',
          `Cannot assign a technician while the machine is in status '${machine.status}'.`
        );
      }

      const technician = await usersRepo.findById(technicianId);
      if (!technician || technician.role !== 'TECHNICIAN') {
        throw httpError(400, 'INVALID_TECHNICIAN', 'Selected user is not a technician.');
      }

      const [breakdownList, jobCardsList, sparePartsList] = await Promise.all([
        breakdownsRepo.findByMachine(machine.machineId, tx),
        jobCardsRepo.findByMachine(machine.machineId, tx),
        sparePartsRepo.findAll()
      ]);

      const history = surfaceMachineHistory(
        machine.machineId,
        breakdownList,
        jobCardsList,
        sparePartsList
      );

      const jobId = makeId('JOB');
      const defaultChecklist = [
        { checkId: 'CHK-01', label: 'Inspect physical & electrical safety isolation tags', passed: false },
        { checkId: 'CHK-02', label: 'Perform diagnostic check for reported symptom', passed: false },
        { checkId: 'CHK-03', label: 'Verify spare component compatibility & fitment', passed: false },
        { checkId: 'CHK-04', label: 'Execute repair / part replacement procedure', passed: false },
        { checkId: 'CHK-05', label: 'Conduct manual spindle/drive turn test', passed: false }
      ];

      let newJobCard = await jobCardsRepo.insert(
        {
          jobId,
          breakdownId,
          machineId: machine.machineId,
          assignedTechnicianId: technicianId,
          assignedBySupervisorId: req.user.userId,
          jobStage: 'START',
          surfacedHistory: history,
          checklist: defaultChecklist,
          findingsText: '',
          actionTakenText: '',
          partsUsed: [],
          partUnavailableFlag: false,
          partUnavailableNotes: '',
          supervisorInspection: {
            conductedBy: null,
            passed: false,
            inspectionDate: null,
            notes: '',
            checklistResults: []
          },
          startTime: null,
          completionTime: null
        },
        tx
      );

      const oldStatus = machine.status;
      const updatedMachine = await machinesRepo.update(
        {
          ...machine,
          status: MACHINE_STATES.TECHNICIAN_ASSIGNED,
          activeLockTechnicianId: technicianId
        },
        tx
      );

      const updatedBreakdown = await breakdownsRepo.update(
        {
          ...breakdown,
          status: 'ASSIGNED',
          assignedTechnicianId: technicianId
        },
        tx
      );

      await usersRepo.incrementWorkload(technicianId, 1, tx);

      await auditLogsRepo.insert(
        {
          logId: makeId('AUD'),
          actorUserId: req.user.userId,
          actorName: req.user.name || 'Supervisor',
          actorRole: req.user.role,
          actionType: 'TECHNICIAN_ASSIGNED',
          machineId: machine.machineId,
          breakdownId,
          previousState: oldStatus,
          newState: MACHINE_STATES.TECHNICIAN_ASSIGNED,
          details: `Assigned Technician '${technician.name}' to Job Card '${jobId}'.`
        },
        tx
      );

      await notificationsRepo.createForUserIds(
        [technicianId],
        {
          type: 'TECHNICIAN_ASSIGNED',
          title: 'New work order assigned',
          message: `You were assigned to ${machine.machineId} (${breakdown.symptomLabel}). Job card ${jobId}.`,
          machineId: machine.machineId,
          breakdownId,
          jobId
        },
        tx
      );

      return { jobCard: newJobCard, machineStatus: updatedMachine.status, breakdown: updatedBreakdown };
    });

    return res.status(201).json({
      message: 'Technician assigned successfully. Job card generated.',
      jobCard: result.jobCard,
      machineStatus: result.machineStatus
    });
  } catch (err) {
    next(err);
  }
});

// Progress Job Card Stage (Technician)
// Stages: START -> FINDING -> ACTION -> PARTS_USED -> COMPLETED
router.put('/:jobId/stage', authenticateToken, requireRole(['TECHNICIAN', 'SUPERVISOR', 'ADMIN']), async (req, res, next) => {
  const { jobId } = req.params;
  const { stage, findingsText, actionTakenText, checklistResults } = req.body || {};

  if (!VALID_STAGES.includes(stage)) {
    return res.status(400).json({ error: 'INVALID_STAGE', message: `Invalid stage '${stage}'.` });
  }

  try {
    const result = await withTransaction(async (tx) => {
      const jobCard = await jobCardsRepo.findById(jobId, tx, true);
      if (!jobCard) {
        throw httpError(404, 'NOT_FOUND', 'Job card not found.');
      }

      const machine = await machinesRepo.findById(jobCard.machineId, tx, true);
      if (!machine) {
        throw httpError(404, 'NOT_FOUND', 'Machine not found.');
      }

      const breakdown = await breakdownsRepo.findById(jobCard.breakdownId, tx);
      ensureTechnicianOwnsJob(req, jobCard);

      // A completed job can only be re-completed (idempotent). It cannot be
      // moved backwards by the technician after inspection was requested.
      if (jobCard.jobStage === 'COMPLETED' && stage !== 'COMPLETED') {
        throw httpError(
          400,
          'JOB_ALREADY_COMPLETED',
          'This job is already completed and awaiting inspection. It cannot be moved backwards.'
        );
      }

      if (findingsText !== undefined) jobCard.findingsText = findingsText;
      if (actionTakenText !== undefined) jobCard.actionTakenText = actionTakenText;
      if (Array.isArray(checklistResults)) jobCard.checklist = checklistResults;

      const oldMachineStatus = machine.status;
      let nextMachineStatus = machine.status;
      let noChange = false;

      if (stage !== 'COMPLETED') {
        if (machine.status === MACHINE_STATES.TECHNICIAN_ASSIGNED) {
          if (!isValidStateTransition(machine.status, MACHINE_STATES.UNDER_MAINTENANCE)) {
            throw httpError(400, 'INVALID_STATE_TRANSITION', `Cannot start work from status '${machine.status}'.`);
          }
          nextMachineStatus = MACHINE_STATES.UNDER_MAINTENANCE;
          jobCard.startTime = jobCard.startTime || new Date();
          if (breakdown) breakdown.status = 'IN_PROGRESS';
        } else if (machine.status === MACHINE_STATES.UNDER_MAINTENANCE) {
          nextMachineStatus = MACHINE_STATES.UNDER_MAINTENANCE;
        } else {
          throw httpError(
            400,
            'INVALID_STATE_TRANSITION',
            `Cannot update the job while the machine is in status '${machine.status}'.`
          );
        }
      } else {
        if (
          jobCard.jobStage === 'COMPLETED' &&
          machine.status === MACHINE_STATES.INSPECTION_REQUIRED
        ) {
          // Idempotent re-submission.
          noChange = true;
          jobCard.jobStage = 'COMPLETED';
        } else {
          if (machine.status === MACHINE_STATES.TECHNICIAN_ASSIGNED) {
            if (!isValidStateTransition(machine.status, MACHINE_STATES.UNDER_MAINTENANCE)) {
              throw httpError(400, 'INVALID_STATE_TRANSITION', `Cannot complete work from status '${machine.status}'.`);
            }
            if (!isValidStateTransition(MACHINE_STATES.UNDER_MAINTENANCE, MACHINE_STATES.REPAIR_COMPLETED)) {
              throw httpError(400, 'INVALID_STATE_TRANSITION', 'Repair-completed transition is not allowed.');
            }
          } else if (machine.status === MACHINE_STATES.UNDER_MAINTENANCE) {
            if (!isValidStateTransition(machine.status, MACHINE_STATES.REPAIR_COMPLETED)) {
              throw httpError(400, 'INVALID_STATE_TRANSITION', `Cannot complete work from status '${machine.status}'.`);
            }
          } else {
            throw httpError(
              400,
              'INVALID_STATE_TRANSITION',
              `Cannot complete work while the machine is in status '${machine.status}'.`
            );
          }

          if (!isValidStateTransition(MACHINE_STATES.REPAIR_COMPLETED, MACHINE_STATES.INSPECTION_REQUIRED)) {
            throw httpError(400, 'INVALID_STATE_TRANSITION', 'Inspection-required transition is not allowed.');
          }

          nextMachineStatus = MACHINE_STATES.INSPECTION_REQUIRED;
          jobCard.jobStage = 'COMPLETED';
          jobCard.startTime = jobCard.startTime || new Date();
          jobCard.completionTime = new Date();
          if (breakdown) breakdown.status = 'PENDING_INSPECTION';
        }
      }

      const updatedJobCard = await jobCardsRepo.update(jobCard, tx);
      const updatedMachine =
        nextMachineStatus === oldMachineStatus
          ? machine
          : await machinesRepo.update({ ...machine, status: nextMachineStatus }, tx);

      if (breakdown) {
        await breakdownsRepo.update(breakdown, tx);
      }

      if (!noChange) {
        await auditLogsRepo.insert(
          {
            logId: makeId('AUD'),
            actorUserId: req.user.userId,
            actorName: req.user.name || 'Technician',
            actorRole: req.user.role,
            actionType: 'JOB_STAGE_UPDATED',
            machineId: machine.machineId,
            breakdownId: jobCard.breakdownId,
            previousState: oldMachineStatus,
            newState: nextMachineStatus,
            details: `Job Card '${jobId}' moved to stage '${stage}'. Machine status set to '${nextMachineStatus}'.`
          },
          tx
        );
      }

      if (stage === 'COMPLETED' && !noChange) {
        await notificationsRepo.createForRoles(
          ['INSPECTOR'],
          {
            type: 'REPAIR_COMPLETED',
            title: 'Inspection required',
            message: `Repair completed on ${machine.machineId} (job ${jobId}). Please perform the pre-restart safety inspection.`,
            machineId: machine.machineId,
            breakdownId: jobCard.breakdownId,
            jobId
          },
          tx
        );
      }

      return { jobCard: updatedJobCard, machineStatus: nextMachineStatus, noChange };
    });

    return res.json({
      message: result.noChange
        ? 'Job is already completed and awaiting inspection.'
        : `Job stage updated to '${stage}'.`,
      jobCard: result.jobCard,
      machineStatus: result.machineStatus
    });
  } catch (err) {
    next(err);
  }
});

// Log Spare Part Usage on Job Card
router.post('/:jobId/spare-part', authenticateToken, requireRole(['TECHNICIAN', 'SUPERVISOR', 'ADMIN']), async (req, res, next) => {
  const { jobId } = req.params;
  const { partId } = req.body || {};
  const quantity = Number(req.body?.quantity ?? 1);

  if (!partId) {
    return res.status(400).json({ error: 'MISSING_FIELDS', message: 'Part ID is required.' });
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return res.status(400).json({ error: 'INVALID_QUANTITY', message: 'Quantity must be a positive integer.' });
  }

  try {
    const result = await withTransaction(async (tx) => {
      const jobCard = await jobCardsRepo.findById(jobId, tx, true);
      if (!jobCard) {
        throw httpError(404, 'NOT_FOUND', 'Job card not found.');
      }
      ensureTechnicianOwnsJob(req, jobCard);

      const part = await sparePartsRepo.findById(partId, tx, true);
      if (!part) {
        throw httpError(404, 'NOT_FOUND', 'Spare part not found.');
      }

      if (part.currentStock < quantity) {
        throw httpError(
          400,
          'INSUFFICIENT_STOCK',
          `Requested quantity (${quantity}) exceeds current warehouse stock (${part.currentStock}).`
        );
      }

      const updatedPart = await sparePartsRepo.update(
        { ...part, currentStock: part.currentStock - quantity },
        tx
      );

      jobCard.partsUsed = [
        ...(jobCard.partsUsed || []),
        { partId: part.partId, partName: part.name, quantity }
      ];
      const updatedJobCard = await jobCardsRepo.update(jobCard, tx);

      await auditLogsRepo.insert(
        {
          logId: makeId('AUD'),
          actorUserId: req.user.userId,
          actorName: req.user.name || 'Technician',
          actorRole: req.user.role,
          actionType: 'SPARE_PART_USED',
          machineId: jobCard.machineId,
          breakdownId: jobCard.breakdownId,
          details: `Deducted ${quantity}x '${part.name}' for Job '${jobId}'. Remaining stock: ${updatedPart.currentStock}.`
        },
        tx
      );

      return { part: updatedPart, jobCard: updatedJobCard };
    });

    return res.json({
      message: `Used ${quantity}x ${result.part.name}. Stock updated.`,
      sparePart: result.part,
      jobCardPartsUsed: result.jobCard.partsUsed
    });
  } catch (err) {
    next(err);
  }
});

// Flag Missing/Unavailable Spare Part Delay
router.post('/:jobId/flag-unavailable-part', authenticateToken, requireRole(['TECHNICIAN', 'SUPERVISOR', 'ADMIN']), async (req, res, next) => {
  const { jobId } = req.params;
  const { notes } = req.body || {};

  try {
    const jobCard = await withTransaction(async (tx) => {
      const card = await jobCardsRepo.findById(jobId, tx, true);
      if (!card) {
        throw httpError(404, 'NOT_FOUND', 'Job card not found.');
      }
      ensureTechnicianOwnsJob(req, card);

      card.partUnavailableFlag = true;
      card.partUnavailableNotes = notes || 'Required spare part out of stock in warehouse.';
      const updated = await jobCardsRepo.update(card, tx);

      await auditLogsRepo.insert(
        {
          logId: makeId('AUD'),
          actorUserId: req.user.userId,
          actorName: req.user.name || 'Technician',
          actorRole: req.user.role,
          actionType: 'PART_UNAVAILABLE_FLAGGED',
          machineId: card.machineId,
          breakdownId: card.breakdownId,
          details: `FLAGGED DELAY: Missing spare part noted on Job Card '${jobId}': ${updated.partUnavailableNotes}`
        },
        tx
      );

      return updated;
    });

    return res.json({
      message: 'Part unavailability flagged. Supervisor notified on Exception Dashboard.',
      jobCard
    });
  } catch (err) {
    next(err);
  }
});

// Pre-Restart Safety Inspection & Software Lock Release (INSPECTOR / ADMIN only)
async function handleInspection(req, res, next) {
  const { jobId } = req.params;
  const { passed, notes, checklistResults, supervisorPin } = req.body || {};

  const expectedPin = expectedInspectionPin();
  if (!expectedPin) {
    return res.status(503).json({
      error: 'INSPECTION_PIN_NOT_CONFIGURED',
      message: 'INSPECTION_PIN must be configured in production before inspections can be performed.'
    });
  }

  if (String(supervisorPin || '') !== expectedPin) {
    return res.status(403).json({
      error: 'INVALID_INSPECTION_PIN',
      message: 'The inspection PIN is invalid.'
    });
  }

  const checklist = Array.isArray(checklistResults) ? checklistResults : [];
  if (passed && (checklist.length === 0 || !checklist.every((item) => item.verified === true))) {
    return res.status(400).json({
      error: 'INCOMPLETE_CHECKLIST',
      message: 'Every safety checklist item must be verified before the inspection can pass.'
    });
  }

  try {
    const result = await withTransaction(async (tx) => {
      const jobCard = await jobCardsRepo.findById(jobId, tx, true);
      if (!jobCard) {
        throw httpError(404, 'NOT_FOUND', 'Job card not found.');
      }

      const machine = await machinesRepo.findById(jobCard.machineId, tx, true);
      if (!machine) {
        throw httpError(404, 'NOT_FOUND', 'Machine not found.');
      }

      const breakdown = await breakdownsRepo.findById(jobCard.breakdownId, tx);

      // The technician who performed the repair can never approve it,
      // even if they also hold an inspector or admin role.
      if (jobCard.assignedTechnicianId === req.user.userId) {
        throw httpError(
          403,
          'SELF_APPROVAL_FORBIDDEN',
          'The technician who performed this repair cannot approve their own work.'
        );
      }

      if (machine.status !== MACHINE_STATES.INSPECTION_REQUIRED) {
        throw httpError(
          400,
          'INVALID_STATE_TRANSITION',
          `Inspection cannot be recorded while the machine is in status '${machine.status}'.`
        );
      }

      const oldStatus = machine.status;
      const inspectionRecord = {
        conductedBy: req.user.name || req.user.userId,
        passed: Boolean(passed),
        inspectionDate: new Date(),
        notes: notes || '',
        checklistResults: checklist
      };

      let nextStatus;
      let updatedJobCard;
      let updatedBreakdown = breakdown;

      if (passed) {
        if (!isValidStateTransition(machine.status, MACHINE_STATES.INSPECTION_APPROVED) ||
            !isValidStateTransition(MACHINE_STATES.INSPECTION_APPROVED, MACHINE_STATES.AVAILABLE)) {
          throw httpError(400, 'INVALID_STATE_TRANSITION', 'Inspection approval transition is not allowed.');
        }

        jobCard.supervisorInspection = inspectionRecord;
        updatedJobCard = await jobCardsRepo.update(jobCard, tx);

        const releasedMachine = await machinesRepo.update(
          {
            ...machine,
            status: MACHINE_STATES.AVAILABLE,
            digitalLockActive: false,
            activeLockId: null,
            activeLockTimestamp: null,
            activeLockTechnicianId: null,
            lastMaintenanceDate: new Date()
          },
          tx
        );

        if (breakdown) {
          updatedBreakdown = await breakdownsRepo.update({ ...breakdown, status: 'CLOSED' }, tx);
        }

        await usersRepo.incrementWorkload(jobCard.assignedTechnicianId, -1, tx);

        await auditLogsRepo.insert(
          {
            logId: makeId('AUD'),
            actorUserId: req.user.userId,
            actorName: req.user.name || 'Inspector',
            actorRole: req.user.role,
            actionType: 'SAFETY_INSPECTION_PASSED',
            machineId: machine.machineId,
            breakdownId: jobCard.breakdownId,
            previousState: oldStatus,
            newState: MACHINE_STATES.INSPECTION_APPROVED,
            details: `5-point pre-restart safety inspection PASSED by ${req.user.role}. ${notes || ''}`.trim()
          },
          tx
        );

        await auditLogsRepo.insert(
          {
            logId: makeId('AUD'),
            actorUserId: req.user.userId,
            actorName: req.user.name || 'Inspector',
            actorRole: req.user.role,
            actionType: 'SOFTWARE_LOCK_RELEASED',
            machineId: machine.machineId,
            breakdownId: jobCard.breakdownId,
            previousState: MACHINE_STATES.INSPECTION_APPROVED,
            newState: MACHINE_STATES.AVAILABLE,
            details: `Software maintenance lock released. Machine '${machine.machineId}' restored to AVAILABLE.`
          },
          tx
        );

        await notificationsRepo.createForUserIds(
          [jobCard.assignedTechnicianId, jobCard.assignedBySupervisorId],
          {
            type: 'INSPECTION_PASSED',
            title: 'Inspection passed — machine released',
            message: `${machine.machineId} passed inspection and is back in Running state. Job ${jobId}.`,
            machineId: machine.machineId,
            breakdownId: jobCard.breakdownId,
            jobId
          },
          tx
        );

        nextStatus = releasedMachine.status;
      } else {
        if (!isValidStateTransition(machine.status, MACHINE_STATES.UNDER_MAINTENANCE)) {
          throw httpError(400, 'INVALID_STATE_TRANSITION', 'Inspection rejection transition is not allowed.');
        }

        jobCard.supervisorInspection = inspectionRecord;
        jobCard.jobStage = 'ACTION';
        jobCard.completionTime = null;
        updatedJobCard = await jobCardsRepo.update(jobCard, tx);

        const reworkMachine = await machinesRepo.update(
          { ...machine, status: MACHINE_STATES.UNDER_MAINTENANCE },
          tx
        );

        if (breakdown) {
          updatedBreakdown = await breakdownsRepo.update({ ...breakdown, status: 'IN_PROGRESS' }, tx);
        }

        await auditLogsRepo.insert(
          {
            logId: makeId('AUD'),
            actorUserId: req.user.userId,
            actorName: req.user.name || 'Inspector',
            actorRole: req.user.role,
            actionType: 'SAFETY_INSPECTION_REJECTED',
            machineId: machine.machineId,
            breakdownId: jobCard.breakdownId,
            previousState: oldStatus,
            newState: MACHINE_STATES.UNDER_MAINTENANCE,
            details: `Safety inspection REJECTED by ${req.user.role}: ${notes || 'Re-work required.'} Returned to UNDER_MAINTENANCE.`
          },
          tx
        );

        await notificationsRepo.createForUserIds(
          [jobCard.assignedTechnicianId, jobCard.assignedBySupervisorId],
          {
            type: 'INSPECTION_REJECTED',
            title: 'Inspection rejected — re-work required',
            message: `${machine.machineId} failed inspection. ${notes || 'Re-work required.'} Job ${jobId}.`,
            machineId: machine.machineId,
            breakdownId: jobCard.breakdownId,
            jobId
          },
          tx
        );

        nextStatus = reworkMachine.status;
      }

      return { machineStatus: nextStatus, jobCard: updatedJobCard, breakdown: updatedBreakdown };
    });

    return res.json({
      message: passed
        ? `Safety Inspection Passed! Software Lock released. Machine '${result.jobCard.machineId}' is now OPERATIONAL.`
        : 'Safety Inspection Failed. Sent back for re-work.',
      machineStatus: result.machineStatus,
      digitalLockActive: result.machineStatus !== MACHINE_STATES.AVAILABLE
    });
  } catch (err) {
    next(err);
  }
}

router.post(
  '/:jobId/supervisor-inspection',
  authenticateToken,
  requireRole(['INSPECTOR', 'ADMIN']),
  handleInspection
);

// Alias with the role-neutral name.
router.post(
  '/:jobId/inspection',
  authenticateToken,
  requireRole(['INSPECTOR', 'ADMIN']),
  handleInspection
);

export default router;
