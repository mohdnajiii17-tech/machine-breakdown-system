import express from 'express';
import { withTransaction } from '../config/pg.js';
import * as machinesRepo from '../repositories/machinesRepo.js';
import * as breakdownsRepo from '../repositories/breakdownsRepo.js';
import * as jobCardsRepo from '../repositories/jobCardsRepo.js';
import * as sparePartsRepo from '../repositories/sparePartsRepo.js';
import * as auditLogsRepo from '../repositories/auditLogsRepo.js';
import { surfaceMachineHistory } from '../services/historyRetriever.js';
import { detectRepeatedFailures } from '../services/repeatedFailureDetector.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { makeId } from '../utils/ids.js';

const router = express.Router();

// Get all machines
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const machines = await machinesRepo.findAll();
    return res.json(machines);
  } catch (err) {
    next(err);
  }
});

// Register a new machine (used when a scanned QR tag does not match an existing machine)
router.post('/', authenticateToken, requireRole(['OPERATOR', 'SUPERVISOR', 'ADMIN']), async (req, res, next) => {
  const { machineId, name, category, lineLocation, criticality } = req.body;

  if (!machineId || !name || !category || !lineLocation) {
    return res.status(400).json({
      error: 'MISSING_FIELDS',
      message: 'Machine ID, name, category and line location are required.'
    });
  }

  const normalizedId = String(machineId).trim().toUpperCase();
  const allowedCriticality = ['HIGH', 'MEDIUM', 'LOW'];
  const requestedCriticality = String(criticality || '').trim().toUpperCase();
  const normalizedCriticality = allowedCriticality.includes(requestedCriticality)
    ? requestedCriticality
    : 'MEDIUM';

  try {
    const existing = await machinesRepo.findById(normalizedId);
    if (existing) {
      return res.status(409).json({
        error: 'MACHINE_EXISTS',
        message: `Machine '${normalizedId}' is already registered.`
      });
    }

    const machine = {
      machineId: normalizedId,
      name: String(name).trim(),
      category: String(category).trim(),
      lineLocation: String(lineLocation).trim(),
      criticality: normalizedCriticality,
      status: 'AVAILABLE',
      digitalLockActive: false,
      activeLockId: null,
      activeLockTimestamp: null,
      activeLockTechnicianId: null,
      lastMaintenanceDate: new Date(),
      totalBreakdownsCount: 0,
      healthScore: 100
    };

    await withTransaction(async (tx) => {
      await machinesRepo.insert(machine, tx);
      await auditLogsRepo.insert(
        {
          logId: makeId('AUD'),
          actorUserId: req.user.userId,
          actorName: req.user.name || 'Operator',
          actorRole: req.user.role,
          actionType: 'MACHINE_REGISTERED',
          machineId: normalizedId,
          previousState: null,
          newState: 'AVAILABLE',
          details: `Registered new machine '${machine.name}' (${normalizedId}) at ${machine.lineLocation}, criticality ${normalizedCriticality}.`
        },
        tx
      );
    });

    return res.status(201).json({
      message: `Machine '${normalizedId}' registered successfully.`,
      machine
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'MACHINE_EXISTS', message: `Machine '${normalizedId}' is already registered.` });
    }
    next(err);
  }
});

// Dual lookup by QR code / Machine ID / Name search
router.get('/lookup/:query', authenticateToken, async (req, res, next) => {
  const queryStr = (req.params.query || '').trim();

  try {
    const machine = await machinesRepo.findByQuery(queryStr);
    if (!machine) {
      return res.status(404).json({
        error: 'MACHINE_NOT_FOUND',
        message: `No machine matching ID/QR '${queryStr.toUpperCase()}'.`
      });
    }
    return res.json(machine);
  } catch (err) {
    next(err);
  }
});

// Full machine history: breakdowns, job cards and downtime.
router.get('/:machineId/history', authenticateToken, async (req, res, next) => {
  const { machineId } = req.params;

  try {
    const machine = await machinesRepo.findById(machineId);
    if (!machine) {
      return res.status(404).json({ error: 'MACHINE_NOT_FOUND', message: `Machine '${machineId}' not found.` });
    }

    const [breakdownList, jobCardList] = await Promise.all([
      breakdownsRepo.findByMachine(machineId),
      jobCardsRepo.findByMachine(machineId)
    ]);

    const jobsByBreakdown = new Map(
      jobCardList.map((job) => [job.breakdownId, job])
    );

    const incidents = breakdownList.map((breakdown) => {
      const job = jobsByBreakdown.get(breakdown.breakdownId);
      const start = new Date(breakdown.createdAt);
      let end = null;

      if (job?.completionTime) {
        end = new Date(job.completionTime);
      } else if (breakdown.status === 'CLOSED') {
        end = new Date(breakdown.updatedAt || breakdown.createdAt);
      } else {
        end = new Date();
      }

      const downtimeMinutes = Math.max(0, Math.round((end - start) / 60000));

      return {
        ...breakdown,
        jobId: job?.jobId || null,
        technicianId: job?.assignedTechnicianId || breakdown.assignedTechnicianId || null,
        repairStage: job?.jobStage || null,
        downtimeMinutes,
        downtimeOpen: !job?.completionTime && breakdown.status !== 'CLOSED'
      };
    });

    const closedIncidents = incidents.filter((incident) => !incident.downtimeOpen);
    const totalDowntimeMinutes = closedIncidents.reduce((sum, incident) => sum + incident.downtimeMinutes, 0);

    return res.json({
      machine,
      breakdowns: incidents,
      jobCards: jobCardList,
      stats: {
        totalBreakdowns: incidents.length,
        openBreakdowns: incidents.filter((incident) => incident.status !== 'CLOSED').length,
        closedBreakdowns: incidents.filter((incident) => incident.status === 'CLOSED').length,
        totalDowntimeMinutes,
        averageDowntimeMinutes: closedIncidents.length
          ? Math.round(totalDowntimeMinutes / closedIncidents.length)
          : 0,
        lastBreakdownAt: incidents[0]?.createdAt || null,
        lastRepairAt: jobCardList[0]?.completionTime || null
      }
    });
  } catch (err) {
    next(err);
  }
});

// Detailed machine view with auto-surfaced history & repeated failure check
router.get('/:machineId', authenticateToken, async (req, res, next) => {
  const { machineId } = req.params;

  try {
    const machine = await machinesRepo.findById(machineId);
    if (!machine) {
      return res.status(404).json({ error: 'MACHINE_NOT_FOUND', message: `Machine '${machineId}' not found.` });
    }

    const [breakdownList, jobCardsList, sparePartsList] = await Promise.all([
      breakdownsRepo.findByMachine(machineId),
      jobCardsRepo.findByMachine(machineId),
      sparePartsRepo.findAll()
    ]);

    const historyIntelligence = surfaceMachineHistory(machineId, breakdownList, jobCardsList, sparePartsList);
    const repeatedFailureAnalysis = detectRepeatedFailures(machineId, breakdownList, 90, 3);

    return res.json({
      machine,
      historyIntelligence,
      repeatedFailureAnalysis
    });
  } catch (err) {
    next(err);
  }
});

export default router;
