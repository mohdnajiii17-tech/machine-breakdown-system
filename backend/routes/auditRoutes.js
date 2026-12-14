import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import * as auditLogsRepo from '../repositories/auditLogsRepo.js';

const router = express.Router();

// Get audit logs (append-only). Optionally filter by machine.
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const logs = req.query.machineId
      ? await auditLogsRepo.listByMachine(req.query.machineId, limit)
      : await auditLogsRepo.list(limit);
    return res.json(logs);
  } catch (err) {
    next(err);
  }
});

export default router;
