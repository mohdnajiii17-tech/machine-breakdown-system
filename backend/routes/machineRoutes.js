import express from 'express';
import { fallbackStore, isMongoActive } from '../config/db.js';
import Machine from '../models/Machine.js';
import Breakdown from '../models/Breakdown.js';
import JobCard from '../models/JobCard.js';
import AuditLog from '../models/AuditLog.js';
import { surfaceMachineHistory } from '../services/historyRetriever.js';
import { detectRepeatedFailures } from '../services/repeatedFailureDetector.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Get all machines
router.get('/', authenticateToken, async (req, res) => {
  try {
    if (isMongoActive()) {
      const machines = await Machine.find().lean();
      return res.json(machines);
    }
    return res.json(fallbackStore.machines);
  } catch (err) {
    return res.json(fallbackStore.machines);
  }
});

// Register a new machine (used when a scanned QR tag does not match an existing machine)
router.post('/', authenticateToken, requireRole(['OPERATOR', 'SUPERVISOR', 'ADMIN']), async (req, res) => {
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
  const normalizedCriticality = allowedCriticality.includes(requestedCriticality) ? requestedCriticality : 'MEDIUM';

  // Reject duplicates so a scanned tag never overwrites an existing machine
  let existing = null;
  if (isMongoActive()) {
    existing = await Machine.findOne({ machineId: normalizedId });
  } else {
    existing = fallbackStore.machines.find(m => m.machineId.toUpperCase() === normalizedId);
  }

  if (existing) {
    return res.status(409).json({
      error: 'MACHINE_EXISTS',
      message: `Machine '${normalizedId}' is already registered.`
    });
  }

  const newMachine = {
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
    healthScore: 100,
    createdAt: new Date()
  };

  const auditEntry = {
    logId: `AUD-${Date.now().toString().slice(-6)}`,
    timestamp: new Date(),
    actorUserId: req.user.userId,
    actorName: req.user.name || 'Operator',
    actorRole: req.user.role,
    actionType: 'MACHINE_REGISTERED',
    machineId: normalizedId,
    breakdownId: null,
    previousState: null,
    newState: 'AVAILABLE',
    details: `Registered new machine '${newMachine.name}' (${normalizedId}) at ${newMachine.lineLocation}, criticality ${normalizedCriticality}.`
  };

  if (isMongoActive()) {
    await Machine.create(newMachine);
    await AuditLog.create(auditEntry);
  } else {
    fallbackStore.machines.push(newMachine);
    fallbackStore.auditLogs.unshift(auditEntry);
  }

  return res.status(201).json({
    message: `Machine '${normalizedId}' registered successfully.`,
    machine: newMachine
  });
});

// Dual lookup by QR code / Machine ID / Name search
router.get('/lookup/:query', authenticateToken, async (req, res) => {
  const queryStr = (req.params.query || '').trim().toUpperCase();

  let matchedMachine = null;
  if (isMongoActive()) {
    matchedMachine = await Machine.findOne({
      $or: [
        { machineId: queryStr },
        { name: new RegExp(queryStr, 'i') }
      ]
    }).lean();
  }

  if (!matchedMachine) {
    matchedMachine = fallbackStore.machines.find(m => 
      m.machineId.toUpperCase() === queryStr || 
      m.name.toUpperCase().includes(queryStr)
    );
  }

  if (!matchedMachine) {
    return res.status(404).json({ error: 'MACHINE_NOT_FOUND', message: `No machine matching ID/QR '${queryStr}'.` });
  }

  return res.json(matchedMachine);
});

// Detailed machine view with auto-surfaced history & repeated failure check
router.get('/:machineId', authenticateToken, async (req, res) => {
  const { machineId } = req.params;

  let machine = null;
  let breakdownList = fallbackStore.breakdowns;
  let jobCardsList = fallbackStore.jobCards;
  let sparePartsList = fallbackStore.spareParts;

  if (isMongoActive()) {
    machine = await Machine.findOne({ machineId }).lean();
    breakdownList = await Breakdown.find().lean();
    jobCardsList = await JobCard.find().lean();
  } else {
    machine = fallbackStore.machines.find(m => m.machineId === machineId);
  }

  if (!machine) {
    return res.status(404).json({ error: 'MACHINE_NOT_FOUND', message: `Machine '${machineId}' not found.` });
  }

  // Auto surface machine history
  const historyIntelligence = surfaceMachineHistory(machineId, breakdownList, jobCardsList, sparePartsList);
  
  // Auto detect repeated failures (3+ in 90 days)
  const repeatedFailureAnalysis = detectRepeatedFailures(machineId, breakdownList, 90, 3);

  return res.json({
    machine,
    historyIntelligence,
    repeatedFailureAnalysis
  });
});

export default router;
