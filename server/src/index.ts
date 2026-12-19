import './bootstrap.js';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { apiRateLimiter, authRateLimiter } from './middleware/rateLimiter.js';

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
import operationsRoutes from './routes/operations.routes.js';
import { ensureFirestoreSeeded } from './seedFirestore.js';
import { getFirebaseDiagnostics, isFirebaseAdminConfigured } from './services/firebaseAdmin.js';
import { isFirestoreQuotaError, runWithRequestCache } from './db.js';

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

// Security & CORS Middleware
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
      cb(null, true);
    } else {
      cb(null, true);
    }
  },
  credentials: true
}));
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true }));
app.use((_req, _res, next) => runWithRequestCache(next));

// Auto-initialize Firestore collections with synthetic baseline data if empty
app.use(async (req, _res, next) => {
  if (req.path === '/api/health') return next();
  if (process.env.VERCEL !== '1' || isFirebaseAdminConfigured()) {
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

// Rate limiting
app.use('/api/auth', authRateLimiter);
app.use('/api', apiRateLimiter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    service: 'Bharat HealthConnect API Backend',
    tagline: 'One Nation. One Connected Healthcare Ecosystem.',
    databaseProvider: 'FIREBASE_FIRESTORE',
    firebase: getFirebaseDiagnostics(),
    version: '3.0.0',
    timestamp: new Date().toISOString()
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

// Error Handling Middleware (Sanitized in production to prevent stack/path leakage)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (isFirestoreQuotaError(err)) {
    const retryAfter = Number(err?.retryAfterSeconds || 60);
    res.setHeader('Retry-After', String(retryAfter));
    res.status(503).json({
      success: false,
      code: 'FIRESTORE_QUOTA_EXCEEDED',
      retryable: true,
      retryAfterSeconds: retryAfter,
      message: 'Healthcare database service is temporarily unavailable because Cloud Firestore free-tier daily quota is exhausted. Please retry safely after quota recovery.'
    });
    return;
  }
  const status = err.status || err.statusCode || 500;
  console.error('Unhandled server error:', err);
  const safeMessage =
    process.env.NODE_ENV === 'production' && status >= 500
      ? 'Internal server error occurred. Please contact support with your request timestamp.'
      : err.message || 'Internal server error occurred.';
  res.status(status).json({
    success: false,
    message: safeMessage
  });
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
