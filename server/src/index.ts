import './bootstrap.js';
import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import {
  adminRateLimiter,
  aiRateLimiter,
  apiRateLimiter,
  authRateLimiter,
  fhirRateLimiter,
  recordsRateLimiter,
} from './middleware/rateLimiter.js';

// Routes
import authRoutes from './routes/auth.routes.js';
import pharmacyRoutes from './routes/pharmacy.routes.js';
import marketplaceRoutes from './routes/marketplace.routes.js';
import labRoutes from './routes/lab.routes.js';
import adminRoutes from './routes/admin.routes.js';
import supplierRoutes from './routes/supplier.routes.js';
import bedRoutes from './routes/bed.routes.js';
import billingRoutes from './routes/billing.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import insuranceRoutes from './routes/insurance.routes.js';
import financeRoutes from './routes/finance.routes.js';
import hospitalRoutes from './routes/hospital.routes.js';
import queueRoutes from './routes/queue.routes.js';
import appointmentRoutes from './routes/appointment.routes.js';
import recordsRoutes from './routes/records.routes.js';
import aiRoutes from './routes/ai.routes.js';
import telemedicineRoutes from './routes/telemedicine.routes.js';
import emergencyRoutes from './routes/emergency.routes.js';
import bloodbankRoutes from './routes/bloodbank.routes.js';
import { homeCareRouter, rentalsRouter, vaccinationsRouter, familyRouter } from './routes/ecosystem.routes.js';
import interopRoutes from './routes/interop.routes.js';
import v1Routes from './routes/v1.routes.js';
import categoryRoutes, { getDoctorAvailabilityHandler } from './routes/category.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import operationsRoutes from './routes/operations.routes.js';
import { ensureFirestoreSeeded } from './seedFirestore.js';
import { checkFirestoreConnectivity, getFirebaseDiagnostics, isFirebaseAdminConfigured } from './services/firebaseAdmin.js';
import { buildCentralErrorResponse, getDbRequestMetrics, getGlobalDbMetrics, runWithRequestCache } from './db.js';

dotenv.config();

// Guard against fatal Node 24 termination if a background promise rejects in Express 4
if (!(process as any).__bhcUnhandledHooked) {
  (process as any).__bhcUnhandledHooked = true;
  process.on('unhandledRejection', (reason) => {
    console.error('[Server] Unhandled async rejection caught safely:', reason);
  });
}

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.CLIENT_URL || process.env.APP_BASE_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// Security, Correlation ID & CORS Middleware
app.use((req, res, next) => {
  const correlationId = String(req.headers['x-request-id'] || crypto.randomUUID());
  req.headers['x-request-id'] = correlationId;
  res.setHeader('X-Request-Id', correlationId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const isProductionEnv = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const productionVercelOrigin = 'https://bharat-healthconnect.vercel.app';
const currentVercelUrlOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : null;

app.use(cors({
  origin: (origin, cb) => {
    const isLocalOrigin = Boolean(origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin));
    const isAllowedVercel = Boolean(
      origin && (origin === productionVercelOrigin || (currentVercelUrlOrigin && origin === currentVercelUrlOrigin))
    );
    if (
      !origin ||
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin) ||
      isAllowedVercel ||
      (!isProductionEnv && isLocalOrigin)
    ) {
      cb(null, true);
    } else {
      const corsErr: any = new Error('CORS policy rejected untrusted origin.');
      corsErr.status = 403;
      cb(corsErr);
    }
  },
  credentials: true
}));
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true }));
app.use((_req, res, next) =>
  runWithRequestCache(() => {
    const origJson = res.json.bind(res);
    res.json = ((body: any) => {
      const m = getDbRequestMetrics();
      if (!res.headersSent) {
        res.setHeader('X-Firestore-Reads', String(m.firestoreReads));
        res.setHeader('X-Firestore-Cache-Hits', String(m.cacheHits));
        res.setHeader('X-Firestore-Queries', String(m.queriesExecuted));
      }
      return origJson(body);
    }) as any;
    next();
  })
);

// Auto-initialize Firestore collections only in local/emulator environments (or explicit AUTO_SEED_ON_BOOT=true)
// Avoids burning Firestore Spark reads or causing serverless root /index timeouts on Vercel cold starts
app.use(async (req, _res, next) => {
  if (req.path === '/' || req.path === '/index' || req.path === '/api/health') return next();
  const shouldAutoSeed =
    (process.env.VERCEL !== '1' && (!isFirebaseAdminConfigured() || process.env.NODE_ENV !== 'test')) ||
    process.env.AUTO_SEED_ON_BOOT === 'true';
  if (shouldAutoSeed) {
    try {
      await ensureFirestoreSeeded();
    } catch (e) {
      console.warn('[FirestoreInit] Deferred seed check:', (e as any)?.message);
    }
  }
  next();
});

// Ensure upload directory exists (fallback to /tmp in serverless/Vercel)
const uploadDir = process.env.VERCEL === '1'
  ? path.join('/tmp', 'uploads', 'reports')
  : path.resolve(process.cwd(), 'uploads/reports');

try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (e) {
  console.warn('Could not create upload directory:', e);
}

// Security note: Medical reports and uploaded clinical documents are stored privately
// and NEVER served via public static URLs. They are streamed only via authorized endpoints.

// Rate limiting (per-domain + global API safeguard)
app.use('/api/auth', authRateLimiter);
app.use('/api/ai', aiRateLimiter);
app.use('/api/v1/ai', aiRateLimiter);
app.use('/api/interoperability', fhirRateLimiter);
app.use('/api/v1/fhir', fhirRateLimiter);
app.use('/api/records', recordsRateLimiter);
app.use('/api/v1/records', recordsRateLimiter);
app.use('/api/admin', adminRateLimiter);
app.use('/api', apiRateLimiter);

// Bounded request deadline guard (prevents serverless functions from hanging to 300s)
app.use((req, res, next) => {
  if (req.path.includes('/stream')) return next();
  const isLongOp = req.path.includes('/ai/') || req.path.includes('/fhir') || req.path.includes('/pdf');
  const deadlineMs = isLongOp ? 45000 : 25000;
  const timer = setTimeout(() => {
    if (!res.headersSent) {
      res.status(504).json({
        success: false,
        code: 'REQUEST_DEADLINE_EXCEEDED',
        retryable: true,
        message: 'Request exceeded server execution deadline. Please retry safely.',
      });
    }
  }, deadlineMs);
  timer.unref?.();
  res.on('finish', () => clearTimeout(timer));
  res.on('close', () => clearTimeout(timer));
  next();
});

// Fast-path root /index response (avoids cold-start timeouts when platform healthprobes hit /)
app.get(['/', '/index'], (_req, res) => {
  res.json({
    status: 'ONLINE',
    service: 'Bharat HealthConnect API Backend',
    version: '3.0.0',
    apiBase: '/api/v1',
    health: '/api/health',
    ready: '/api/health/ready',
  });
});

// Liveness health check endpoint (fast, sanitized, zero credential exposure)
app.get('/api/health', (_req, res) => {
  const diag = getFirebaseDiagnostics();
  res.json({
    status: 'ONLINE',
    service: 'Bharat HealthConnect API Backend',
    tagline: 'One Nation. One Connected Healthcare Ecosystem.',
    databaseProvider: 'FIREBASE_FIRESTORE',
    firebase: {
      provider: diag.provider,
      sdkInitialized: diag.sdkInitialized,
      configured: diag.configured,
      firestoreConnected: diag.firestoreConnected,
      authReady: diag.authReady,
      messagingReady: diag.messagingReady,
      mode: diag.mode,
      projectId: diag.projectId,
      databaseId: diag.databaseId,
      storageBucketConfigured: diag.storageBucketConfigured,
      initError: diag.initError,
    },
    dbMetrics: getGlobalDbMetrics(),
    nodeVersion: process.version,
    version: '3.0.0',
    timestamp: new Date().toISOString()
  });
});

// Readiness check endpoint (bounded 4s Firestore connectivity probe, cached 15s)
app.get('/api/health/ready', async (_req, res) => {
  const conn = await checkFirestoreConnectivity({ timeoutMs: 4000 });
  const diag = getFirebaseDiagnostics();
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const ready = conn.connected || (!isProd && diag.mode === 'MEMORY_DEV_FALLBACK');
  res.status(ready ? 200 : 503).json({
    ready,
    status: ready ? 'READY' : 'DEGRADED',
    databaseId: diag.databaseId,
    projectId: diag.projectId,
    mode: diag.mode,
    connectivity: conn,
    timestamp: new Date().toISOString(),
  });
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/pharmacy', pharmacyRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/lab', labRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/supplier', supplierRoutes);
app.use('/api/beds', bedRoutes);
app.use('/api/hospital', hospitalRoutes);
app.use('/api/hospitals', hospitalRoutes);
app.use('/api/queues', queueRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/categories', categoryRoutes);
app.get('/api/doctors/:id/availability', getDoctorAvailabilityHandler);
app.use('/api/notifications', notificationRoutes);
app.use('/api/records', recordsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/v1/ai', aiRoutes);
app.use('/api/telemedicine', telemedicineRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/blood-bank', bloodbankRoutes);
app.use('/api/home-care', homeCareRouter);
app.use('/api/rentals', rentalsRouter);
app.use('/api/vaccinations', vaccinationsRouter);
app.use('/api/family', familyRouter);
app.use('/api/interoperability', interopRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/v1', v1Routes);

// Billing, Payments & Finance Routes (v1 supported)
app.use('/api/billing', billingRoutes);
app.use('/api/v1/billing', billingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/insurance', insuranceRoutes);
app.use('/api/v1/insurance', insuranceRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/v1/finance', financeRoutes);

// Centralized Error Handling Middleware (Sanitized in production to prevent stack/path leakage)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const { status, retryAfter, body } = buildCentralErrorResponse(
    err,
    'Internal server error occurred. Please contact support with your request timestamp.'
  );
  if (status >= 500 && body.code !== 'DATABASE_QUOTA_EXCEEDED') {
    console.error('Unhandled server error:', err?.message || err);
  }
  if (retryAfter) {
    res.setHeader('Retry-After', String(retryAfter));
  }
  res.status(status).json(body);
});

// Start Server (only if executed directly outside serverless & test harnesses)
if (process.env.VERCEL !== '1' && process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🏥 Bharat HealthConnect API Server`);
    console.log(`🚀 Running at: http://localhost:${PORT}`);
    console.log(`🌐 Health Check: http://localhost:${PORT}/api/health`);
    console.log(`=======================================================`);
  });
}

export default app;
