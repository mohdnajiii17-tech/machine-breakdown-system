import './config/env.js';
import express from 'express';
import cors from 'cors';
import { initDb, isPgActive } from './config/pg.js';
import { IS_PRODUCTION, DEMO_MODE_ALLOWED } from './middleware/auth.js';

import authRoutes from './routes/authRoutes.js';
import machineRoutes from './routes/machineRoutes.js';
import breakdownRoutes from './routes/breakdownRoutes.js';
import jobCardRoutes from './routes/jobCardRoutes.js';
import sparePartRoutes from './routes/sparePartRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';

const app = express();

// Connect to PostgreSQL (or fall back to the in-memory demo store).
// The connection starts immediately and requests wait for it via middleware:
// a top-level await cannot be bundled for the Netlify serverless function.
const dbReady = initDb();
// Mark early failures as handled; each request still observes the rejection.
dbReady.catch(() => {});

app.use(async (req, res, next) => {
  try {
    await dbReady;
    return next();
  } catch (err) {
    console.error('[Startup] Database initialization failed:', err.message);
    // Production must never silently run on the in-memory demo store.
    return next(err);
  }
});

// CORS: restrict to configured origins in production. Same-origin requests
// (Netlify frontend -> Netlify function) do not need CORS headers.
const corsOrigins = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (corsOrigins.length > 0) {
  app.use(cors({ origin: corsOrigins }));
} else if (!IS_PRODUCTION) {
  app.use(cors());
}

app.use(express.json({ limit: '1mb' }));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/machines', machineRoutes);
app.use('/api/breakdowns', breakdownRoutes);
app.use('/api/job-cards', jobCardRoutes);
app.use('/api/spare-parts', sparePartRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/notifications', notificationRoutes);

// System health / runtime configuration (no secrets).
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    system: 'Smart Machine Breakdown & Maintenance Coordination API',
    environment: process.env.NETLIFY ? 'Netlify Serverless Functions' : 'Node.js Express Server',
    database: isPgActive() ? 'postgres' : 'in-memory-fallback',
    demoMode: DEMO_MODE_ALLOWED,
    timestamp: new Date()
  });
});

// JSON 404 for unknown API routes.
app.use((req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `No route matches ${req.method} ${req.originalUrl}.`
  });
});

// Central error handler. Routes call next(err) or throw httpError(...).
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    console.error('[API] Unhandled error:', err);
  }
  res.status(status).json({
    error: err.error || (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED'),
    message: err.message || 'Unexpected server error.',
    ...(err.extra || {})
  });
});

export default app;
