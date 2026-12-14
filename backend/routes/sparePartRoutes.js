import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import * as sparePartsRepo from '../repositories/sparePartsRepo.js';

const router = express.Router();

// Get all spare parts
router.get('/', authenticateToken, async (req, res, next) => {
  try {
    const parts = await sparePartsRepo.findAll();
    return res.json(parts);
  } catch (err) {
    next(err);
  }
});

export default router;
