import express from 'express';
import { withTransaction } from '../config/pg.js';
import * as breakdownsRepo from '../repositories/breakdownsRepo.js';
import * as machinesRepo from '../repositories/machinesRepo.js';
import * as usersRepo from '../repositories/usersRepo.js';
import * as auditLogsRepo from '../repositories/auditLogsRepo.js';
import * as notificationsRepo from '../repositories/notificationsRepo.js';
import { calculatePriority } from '../services/priorityCalculator.js';
import { detectRepeatedFailures } from '../services/repeatedFailureDetector.js';
import { recommendTechnicians } from '../services/technicianRecommender.js';
import { isValidStateTransition, MACHINE_STATES } from '../services/stateMachineGuard.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { makeId } from '../utils/ids.js';
import { httpError } from '../utils/httpError.js';

const router = express.Router();

const SYMPTOMS = ['NOISE', 'VIBRATION', 'OVERHEATING', 'LEAKAGE', 'STOPPED', 'ELECTRICAL', 'OTHER'];

const SYMPTOM_LABELS = {
  NOISE: 'Unusual Noise / Bearing Grinding',
  VIBRATION: 'Excessive Shaft Vibration',
  OVERHEATING: 'Overheating / Thermal Warning',
  LEAKAGE: 'Hydraulic / Fluid Leakage',
  STOPPED: 'Machine Completely Stopped',
  ELECTRICAL: 'Electrical / Circuit Fault',
  OTHER: 'General Mechanical Issue'
};

// Get all breakdown tickets
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const tickets = await breakdownsRepo.findAll();
    return res.json(tickets);
  } catch (err) {
    next(err);
  }
});

// Minimal-input Symptom Breakdown Reporting (Operator)
router.post('/', authenticateToken, requireRole(['OPERATOR', 'SUPERVISOR', 'ADMIN']), async (req, res, next) => {
  const { machineId, reportedSymptom, notes, photoUrl } = req.body || {};

  if (!machineId || !reportedSymptom) {
    return res.status(400).json({ error: 'MISSING_FIELDS', message: 'Machine ID and Reported Symptom are required.' });
  }
  if (!SYMPTOMS.includes(reportedSymptom)) {
    return res.status(400).json({ error: 'INVALID_SYMPTOM', message: `Unsupported symptom '${reportedSymptom}'.` });
  }

  try {
    const result = await withTransaction(async (tx) => {
      // Lock the machine row so concurrent reports cannot both pass the check.
      const machine = await machinesRepo.findById(machineId, tx, true);
      if (!machine) {
        throw httpError(404, 'MACHINE_NOT_FOUND', `Machine '${machineId}' not found.`);
      }

      if (machine.status !== MACHINE_STATES.AVAILABLE) {
        throw httpError(
          409,
          'MACHINE_LOCKED',
          `Machine '${machineId}' is currently '${machine.status}'. A breakdown cannot be reported until it is back in Running state.`
        );
      }

      const activeBreakdown = await breakdownsRepo.findActiveByMachine(machineId, tx);
      if (activeBreakdown) {
        throw httpError(
          409,
          'MACHINE_LOCKED',
          `Machine '${machineId}' already has an active breakdown ticket (${activeBreakdown.breakdownId}).`
        );
      }

      if (!isValidStateTransition(machine.status, MACHINE_STATES.BREAKDOWN_REPORTED) ||
          !isValidStateTransition(MACHINE_STATES.BREAKDOWN_REPORTED, MACHINE_STATES.MAINTENANCE_LOCKED)) {
        throw httpError(400, 'INVALID_STATE_TRANSITION', `Cannot lock machine from status '${machine.status}'.`);
      }

      const breakdownList = await breakdownsRepo.findByMachine(machineId, tx);
      const repeatedAnalysis = detectRepeatedFailures(machineId, breakdownList, 90, 3);
      const priorityResult = calculatePriority({
        machineCriticality: machine.criticality,
        symptom: reportedSymptom,
        past90DaysFailuresCount: repeatedAnalysis.incidentCount
      });

      const breakdownId = makeId('BKD');
      const lockId = makeId('LOTO-KEY');
      const newBreakdown = {
        breakdownId,
        machineId,
        reportedBy: req.user.userId,
        reportedSymptom,
        symptomLabel: SYMPTOM_LABELS[reportedSymptom] || reportedSymptom,
        notes: notes || '',
        photoUrl: photoUrl || '',
        calculatedPriorityScore: priorityResult.priorityScore,
        priorityTier: priorityResult.priorityTier,
        priorityFactors: priorityResult.breakdownFactors,
        status: 'LOCKED',
        assignedTechnicianId: null,
        repeatedFailureFlag: repeatedAnalysis.isRepeatedFailure,
        repeatedFailureDetails: repeatedAnalysis
      };

      const lockTimestamp = new Date();
      const updatedMachine = await machinesRepo.update(
        {
          ...machine,
          status: MACHINE_STATES.MAINTENANCE_LOCKED,
          digitalLockActive: true,
          activeLockId: lockId,
          activeLockTimestamp: lockTimestamp,
          activeLockTechnicianId: null,
          totalBreakdownsCount: (machine.totalBreakdownsCount || 0) + 1
        },
        tx
      );

      await breakdownsRepo.insert(newBreakdown, tx);

      await auditLogsRepo.insert(
        {
          logId: makeId('AUD'),
          actorUserId: req.user.userId,
          actorName: req.user.name || 'Operator',
          actorRole: req.user.role,
          actionType: 'BREAKDOWN_REPORTED',
          machineId,
          breakdownId,
          previousState: MACHINE_STATES.AVAILABLE,
          newState: MACHINE_STATES.BREAKDOWN_REPORTED,
          details: `Operator reported '${newBreakdown.symptomLabel}'. Priority ${priorityResult.priorityTier} (${priorityResult.priorityScore}).`
        },
        tx
      );

      await auditLogsRepo.insert(
        {
          logId: makeId('AUD'),
          actorUserId: req.user.userId,
          actorName: req.user.name || 'Operator',
          actorRole: req.user.role,
          actionType: 'SOFTWARE_LOCK_ENGAGED',
          machineId,
          breakdownId,
          previousState: MACHINE_STATES.BREAKDOWN_REPORTED,
          newState: MACHINE_STATES.MAINTENANCE_LOCKED,
          details: `Digital maintenance software lock '${lockId}' engaged automatically on breakdown report.`
        },
        tx
      );

      await notificationsRepo.createForRoles(
        ['SUPERVISOR'],
        {
          type: 'BREAKDOWN_REPORTED',
          title: 'Breakdown reported',
          message: `${machineId} reported '${newBreakdown.symptomLabel}' by ${req.user.name || req.user.userId}. Priority ${priorityResult.priorityTier}.`,
          machineId,
          breakdownId
        },
        tx
      );

      return { breakdown: newBreakdown, machine: updatedMachine, lockId, lockTimestamp };
    });

    return res.status(201).json({
      message: 'Breakdown reported successfully. Software maintenance lock engaged.',
      breakdown: result.breakdown,
      machineStatus: result.machine.status,
      digitalLock: {
        lockId: result.lockId,
        active: true,
        timestamp: result.lockTimestamp
      }
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        error: 'MACHINE_LOCKED',
        message: `Machine '${machineId}' already has an active breakdown ticket.`
      });
    }
    next(err);
  }
});

// Recommend Technicians for a breakdown ticket
router.get('/:breakdownId/recommended-technicians', authenticateToken, async (req, res, next) => {
  const { breakdownId } = req.params;

  try {
    const breakdown = await breakdownsRepo.findById(breakdownId);
    if (!breakdown) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Breakdown ticket not found.' });
    }

    const machine = await machinesRepo.findById(breakdown.machineId);
    if (!machine) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Machine not found.' });
    }

    const technicians = await usersRepo.findByRoles(['TECHNICIAN']);

    const categorySkillMap = {
      ELECTRICAL: 'ELECTRICAL',
      NOISE: 'MECHANICAL',
      VIBRATION: 'MECHANICAL',
      OVERHEATING: 'HYDRAULIC',
      LEAKAGE: 'HYDRAULIC',
      STOPPED: 'PLC',
      OTHER: 'MECHANICAL'
    };

    const requiredSkill = categorySkillMap[breakdown.reportedSymptom] || 'MECHANICAL';
    const recommendations = recommendTechnicians(technicians, machine, requiredSkill);

    return res.json({
      breakdownId,
      machineId: machine.machineId,
      reportedSymptom: breakdown.reportedSymptom,
      requiredSkillCategory: requiredSkill,
      recommendations
    });
  } catch (err) {
    next(err);
  }
});

export default router;
