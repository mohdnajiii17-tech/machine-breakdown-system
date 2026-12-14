import express from 'express';
import bcrypt from 'bcryptjs';
import { generateToken, authenticateToken, DEMO_MODE_ALLOWED, ROLES } from '../middleware/auth.js';
import * as usersRepo from '../repositories/usersRepo.js';

const router = express.Router();

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

// Runtime configuration for the frontend (no secrets).
router.get('/config', (req, res) => {
  res.json({
    demoMode: DEMO_MODE_ALLOWED,
    passwordLogin: true
  });
});

// Preset demo users for the 1-click role switcher. Only available in demo mode.
router.get('/demo-users', async (req, res) => {
  if (!DEMO_MODE_ALLOWED) {
    return res.status(403).json({
      error: 'DEMO_DISABLED',
      message: 'Demo role switching is disabled. Sign in with email and password.'
    });
  }
  try {
    const users = await usersRepo.findAll();
    return res.json(users);
  } catch (err) {
    return res.status(500).json({ error: 'USER_LIST_FAILED', message: err.message });
  }
});

// Real password login.
router.post('/login', async (req, res) => {
  const { email, userId, password, role } = req.body || {};
  const login = email || userId;
  const requestedRole = typeof role === 'string' ? role.trim().toUpperCase() : '';

  if (!login || !password) {
    return res.status(400).json({
      error: 'MISSING_FIELDS',
      message: 'Email (or user ID) and password are required.'
    });
  }

  if (requestedRole && !ROLES.includes(requestedRole)) {
    return res.status(400).json({
      error: 'INVALID_ROLE',
      message: `Unknown role. Choose one of: ${ROLES.join(', ')}.`
    });
  }

  try {
    const user = await usersRepo.findByLogin(login);
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
    }

    const matches = await bcrypt.compare(String(password), user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
    }

    // The role selector must match the account's role. This prevents an
    // operator from opening a supervisor dashboard by picking another tab.
    if (requestedRole && user.role !== requestedRole) {
      return res.status(403).json({
        error: 'ROLE_MISMATCH',
        message: `This account is registered as ${user.role}, not ${requestedRole}. Select the ${user.role} role to sign in.`
      });
    }

    const token = generateToken(user);
    return res.json({ token, role: user.role, user: publicUser(user) });
  } catch (err) {
    return res.status(500).json({ error: 'LOGIN_FAILED', message: err.message });
  }
});

// Current user from the Bearer token.
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await usersRepo.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: 'USER_NOT_FOUND', message: 'User not found.' });
    }
    return res.json(user);
  } catch (err) {
    return res.status(500).json({ error: 'USER_LOOKUP_FAILED', message: err.message });
  }
});

export default router;
