import '../config/env.js';
import jwt from 'jsonwebtoken';

export const ROLES = ['OPERATOR', 'TECHNICIAN', 'SUPERVISOR', 'INSPECTOR', 'ADMIN'];

export const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  process.env.CONTEXT === 'production' ||
  process.env.NETLIFY === 'true';

const isProduction = IS_PRODUCTION;

// Demo headers are only honoured when DEMO_MODE=true and never in production.
export const DEMO_MODE_ALLOWED =
  String(process.env.DEMO_MODE || '').toLowerCase() === 'true' && !isProduction;

// No hard-coded fallback in production: fail fast if the secret is missing.
if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is required in production. Set it in the Netlify environment.');
}

const JWT_SECRET =
  process.env.JWT_SECRET || 'dev-only-insecure-jwt-secret-change-me';

export function generateToken(user) {
  return jwt.sign(
    {
      userId: user.userId,
      name: user.name,
      role: user.role,
      email: user.email
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

  if (token) {
    return jwt.verify(token, JWT_SECRET, (err, decoded) => {
      if (err) {
        return res.status(403).json({ error: 'INVALID_TOKEN', message: 'Token is expired or invalid.' });
      }
      req.user = decoded;
      return next();
    });
  }

  if (DEMO_MODE_ALLOWED) {
    const demoUserId = req.headers['x-demo-user-id'];
    const demoRole = req.headers['x-demo-role'];
    const role = typeof demoRole === 'string' ? demoRole.toUpperCase() : '';

    if (demoUserId && ROLES.includes(role)) {
      req.user = {
        userId: demoUserId,
        role,
        name: `Demo ${role}`
      };
      return next();
    }
  }

  return res.status(401).json({
    error: 'UNAUTHORIZED',
    message: 'A valid Bearer token is required.'
  });
}

export function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'User role context missing.' });
    }

    if (req.user.role === 'ADMIN') {
      return next(); // Admin has universal access
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'FORBIDDEN_ROLE',
        message: `Action requires one of the following roles: [${allowedRoles.join(', ')}]. Active role: '${req.user.role}'`
      });
    }

    next();
  };
}
