import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { getJwtSecret } from '../config/env.js';
import { createRateLimiter } from '../middleware/rateLimiter.js';
import { getFirebaseStatus } from '../services/firebaseEmergency.js';
import {
  advanceEmergencyTripStage,
  cancelEmergencyRequest,
  escalateUnansweredRequest,
  haversineKm,
  initiateEmergencySos,
  manualControlRoomDispatch,
  publishEmergencyEvent,
  recordAudit,
  respondToDispatchAttempt,
  selectClinicallySuitableHospitals,
  subscribeEmergencySse,
  updateAmbulanceLiveGps,
} from '../services/emergencyDispatch.js';

const router = Router();
const EMERGENCY_ACCESS_ROLES = new Set([
  'CENTRAL_ADMIN',
  'HOSPITAL_ADMIN',
  'HOSPITAL_STAFF',
  'HOSPITAL_RECEPTIONIST',
  'AMBULANCE_OPERATOR',
  'DOCTOR',
  'NURSE',
]);

// Generous emergency abuse protection rate-limiter that still serves 112/108 instructions on burst limit
const emergencySosLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 40,
  message: 'High SOS request rate detected. Please call 112 or 108 immediately for urgent dispatch.',
});

function extractOptionalActor(req: Request): { id: string; role?: string } | null {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    if (!token) return null;
    const decoded = jwt.verify(token, getJwtSecret()) as { id?: string; role?: string };
    return decoded?.id ? { id: decoded.id, role: decoded.role } : null;
  } catch {
    return null;
  }
}

function getSosTokenFromRequest(req: Request): string {
  const hdr = req.headers['x-sos-token'];
  const qTok = req.query.token;
  const bTok = req.body?.trackingToken;
  return String((Array.isArray(hdr) ? hdr[0] : hdr) || qTok || bTok || '').trim();
}

async function isAuthorizedForSos(
  req: Request,
  requestRecord: { userId?: string | null; trackingToken?: string | null }
): Promise<{ ok: boolean; actorId: string | null }> {
  const providedTok = getSosTokenFromRequest(req);
  const actor = extractOptionalActor(req);
  if (providedTok && requestRecord.trackingToken && providedTok === requestRecord.trackingToken) {
    return { ok: true, actorId: actor?.id || null };
  }
  if (actor) {
    if (requestRecord.userId && actor.id === requestRecord.userId) {
      return { ok: true, actorId: actor.id };
    }
    const dbUser = await db.user.findUnique({ where: { id: actor.id }, select: { role: true } });
    if (dbUser?.role && EMERGENCY_ACCESS_ROLES.has(dbUser.role)) {
      return { ok: true, actorId: actor.id };
    }
  }
  return { ok: false, actorId: actor?.id || null };
}

// GET /api/emergency/nearby - Public nearby clinically verified ER hospitals + available online ambulances
router.get('/nearby', async (req: Request, res: Response): Promise<void> => {
  try {
    const lat = req.query.lat ? parseFloat(String(req.query.lat)) : 17.4156;
    const lng = req.query.lng ? parseFloat(String(req.query.lng)) : 78.4347;
    const emergencyType = req.query.emergencyType ? String(req.query.emergencyType) : 'GENERAL_EMERGENCY';

    const [sortedHospitals, ambulances] = await Promise.all([
      selectClinicallySuitableHospitals(lat, lng, emergencyType),
      db.ambulance.findMany({
        where: { status: 'AVAILABLE', isOnline: true },
        include: { provider: true, driver: true },
      }),
    ]);

    const sortedAmbulances = ambulances
      .map((a) => ({
        ...a,
        distanceKm: haversineKm(lat, lng, a.lat, a.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({
      success: true,
      hospitals: sortedHospitals,
      availableAmbulances: sortedAmbulances,
      integrations: {
        googleMapsRoutesConfigured: Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()),
        firebase: getFirebaseStatus(),
      },
      helplines: ['112', '108', '102'],
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to retrieve nearby emergency resources.' });
  }
});

// POST /api/emergency/sos - ZERO login or payment gate SOS activation & provider alerting
router.post('/sos', emergencySosLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const optionalUserId = extractOptionalActor(req)?.id || null;
    const {
      callerName,
      callerPhone,
      forSelf,
      recipientName,
      patientAge,
      emergencyType,
      pickupAddress,
      lat,
      lng,
      gpsAccuracyM,
      locationSource,
      severity,
      notes,
      notifyEmergencyContacts,
      skipCancelGrace,
      idempotencyKey,
    } = req.body || {};

    const result = await initiateEmergencySos({
      callerName,
      callerPhone,
      userId: optionalUserId,
      forSelf: forSelf !== undefined ? Boolean(forSelf) : true,
      recipientName,
      patientAge: patientAge != null && patientAge !== '' ? Number(patientAge) : null,
      emergencyType,
      pickupAddress,
      lat: lat != null && lat !== '' ? Number(lat) : null,
      lng: lng != null && lng !== '' ? Number(lng) : null,
      gpsAccuracyM: gpsAccuracyM != null && gpsAccuracyM !== '' ? Number(gpsAccuracyM) : null,
      locationSource,
      severity,
      notes,
      notifyEmergencyContacts: notifyEmergencyContacts !== false,
      skipCancelGrace: Boolean(skipCancelGrace),
      idempotencyKey,
    });

    const reqState = result.request?.state;
    const message =
      reqState === 'NO_AMBULANCE_AVAILABLE'
        ? 'No verified online ambulance is currently free. Call 112 or 108 immediately!'
        : reqState === 'LOCATION_UNAVAILABLE'
          ? 'Emergency logged without GPS coordinates. Share a nearby landmark or call 112 / 108.'
          : 'Emergency alerts sent to nearby verified ambulance operators. Awaiting operator confirmation (zero payment required).';

    res.status(201).json({
      success: true,
      paymentBlocked: false,
      helplines: ['112', '108'],
      request: result.request,
      recommendedHospital: (result as any).recommendedHospital || null,
      contactsNotified: (result as any).contactsNotified || 0,
      firebaseStatus: (result as any).firebaseStatus || getFirebaseStatus(),
      message,
    });
  } catch (err) {
    console.error('Emergency SOS dispatch error:', err);
    res.status(500).json({
      success: false,
      message: 'Dispatch service encountered an error. Please call 112 or 108 immediately.',
      helplines: ['112', '108'],
    });
  }
});

// POST /api/emergency/sos/:sosRef/cancel - Accidental cancellation protected by tracking token or authorized caller
router.post('/sos/:sosRef/cancel', async (req: Request, res: Response): Promise<void> => {
  try {
    const existing = await db.emergencyRequest.findFirst({
      where: { OR: [{ sosRef: req.params.sosRef }, { id: req.params.sosRef }] },
      select: { id: true, sosRef: true, userId: true, trackingToken: true },
    });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Emergency SOS request not found.' });
      return;
    }
    const authz = await isAuthorizedForSos(req, existing);
    if (!authz.ok) {
      res.status(401).json({ success: false, message: 'Valid SOS tracking token or authorization required to cancel.' });
      return;
    }
    const updated = await cancelEmergencyRequest(req.params.sosRef, authz.actorId, req.body?.reason);
    res.json({ success: true, request: updated, message: 'Emergency SOS cancelled and resources released.' });
  } catch (err: any) {
    if (err?.message === 'SOS_REQUEST_NOT_FOUND') {
      res.status(404).json({ success: false, message: 'Emergency SOS request not found.' });
      return;
    }
    res.status(500).json({ success: false, message: 'Failed to cancel SOS request.' });
  }
});

// GET /api/emergency/track/:sosRef - Real-time emergency status & active ambulance telemetry (token/auth gated)
router.get('/track/:sosRef', async (req: Request, res: Response): Promise<void> => {
  try {
    const request = await db.emergencyRequest.findFirst({
      where: { OR: [{ sosRef: req.params.sosRef }, { id: req.params.sosRef }] },
      include: {
        ambulance: {
          include: { provider: true, driver: true },
        },
        dispatchAttempts: {
          include: { ambulance: { select: { id: true, vehicleNumber: true, vehicleType: true, isSynthetic: true } } },
          orderBy: { attemptRank: 'asc' },
        },
        assignment: true,
        trip: true,
        auditLogs: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!request) {
      res.status(404).json({ success: false, message: 'SOS tracking reference not found.' });
      return;
    }

    const authz = await isAuthorizedForSos(req, request);
    if (!authz.ok) {
      res.status(401).json({
        success: false,
        message: 'Authorization or valid SOS tracking token is required to view live emergency telemetry.',
      });
      return;
    }

    // Privacy safeguard: stop sharing live ambulance location coordinates once COMPLETED or CANCELLED
    const isSharingActive =
      Boolean(request.trip?.locationSharingActive) &&
      request.state !== 'COMPLETED' &&
      request.state !== 'CANCELLED';

    let latestLocation: any = null;
    if (isSharingActive && request.ambulanceId) {
      latestLocation = await db.ambulanceLocation.findFirst({
        where: { ambulanceId: request.ambulanceId, trackingActive: true },
        orderBy: { recordedAt: 'desc' },
      });
    }

    const sanitizedAmbulance = request.ambulance
      ? {
          id: request.ambulance.id,
          vehicleNumber: request.ambulance.vehicleNumber,
          vehicleType: request.ambulance.vehicleType,
          capabilitiesJson: request.ambulance.capabilitiesJson,
          driverName: request.ambulance.driverName,
          driverPhone: request.ambulance.driverPhone,
          isSynthetic: request.ambulance.isSynthetic,
          providerName: request.ambulance.provider?.name || 'Verified EMS Provider',
          isSyntheticDemo: request.ambulance.provider?.isSyntheticDemo ?? request.ambulance.isSynthetic,
          lat: isSharingActive ? (latestLocation?.lat ?? request.ambulance.lat) : null,
          lng: isSharingActive ? (latestLocation?.lng ?? request.ambulance.lng) : null,
          gpsAccuracyM: isSharingActive ? (latestLocation?.accuracyM ?? request.ambulance.gpsAccuracyM) : null,
          lastGpsAt: isSharingActive ? (latestLocation?.recordedAt ?? request.ambulance.lastGpsAt) : null,
          locationSource: latestLocation?.source || (request.ambulance.isSynthetic ? 'SYNTHETIC_SIMULATOR' : 'OPERATOR_GPS'),
        }
      : null;

    res.json({
      success: true,
      request: {
        ...request,
        ambulance: sanitizedAmbulance,
        locationSharingActive: isSharingActive,
      },
      integrations: {
        googleMapsRoutesConfigured: Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()),
        firebase: getFirebaseStatus(),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to retrieve tracking details.' });
  }
});

// GET /api/emergency/share/:token - Expiring minimal-PHI emergency contact share view
router.get('/share/:token', async (req: Request, res: Response): Promise<void> => {
  try {
    const request = await db.emergencyRequest.findUnique({
      where: { trackingToken: req.params.token },
      include: { ambulance: true, trip: true },
    });
    if (!request) {
      res.status(404).json({ success: false, message: 'Invalid emergency tracking share link.' });
      return;
    }
    if (request.trackingExpiresAt && request.trackingExpiresAt < new Date()) {
      res.status(410).json({ success: false, message: 'This time-limited emergency share link has expired.' });
      return;
    }

    const isSharingActive = Boolean(request.trip?.locationSharingActive) && !['COMPLETED', 'CANCELLED'].includes(request.state);
    res.json({
      success: true,
      shareView: {
        sosRef: request.sosRef,
        state: request.state,
        emergencyType: request.emergencyType,
        forSelf: request.forSelf,
        recipientName: request.recipientName || request.callerName,
        hospitalName: request.hospitalName,
        hospitalAckStatus: request.hospitalAckStatus,
        etaMinutes: request.etaMinutes,
        etaSource: request.etaSource,
        pickupLat: isSharingActive ? request.lat : null,
        pickupLng: isSharingActive ? request.lng : null,
        ambulanceLat: isSharingActive ? request.ambulance?.lat ?? null : null,
        ambulanceLng: isSharingActive ? request.ambulance?.lng ?? null : null,
        gpsAccuracyM: isSharingActive ? request.ambulance?.gpsAccuracyM ?? null : null,
        lastUpdatedAt: request.updatedAt,
        locationSharingActive: isSharingActive,
        expiresAt: request.trackingExpiresAt,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load shared emergency link.' });
  }
});

// GET /api/emergency/stream - Server-Sent Events (SSE) for real-time tracker / operator / control room updates
router.get('/stream', (req: Request, res: Response): void => {
  const channel = req.query.sosRef ? String(req.query.sosRef) : '*';
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write('retry: 15000\n');
  res.write(`event: CONNECTED\ndata: ${JSON.stringify({ channel, serverless: process.env.VERCEL === '1', timestamp: new Date().toISOString() })}\n\n`);
  const unsubscribe = subscribeEmergencySse(channel, res);

  if (req.query.snapshot === '1' || req.query.snapshot === 'true') {
    unsubscribe();
    res.end();
    return;
  }

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    if (serverlessTimer) clearTimeout(serverlessTimer);
    unsubscribe();
    try {
      if (!res.writableEnded) res.end();
    } catch {
      // ignore stream close error
    }
  };

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      cleanup();
    }
  }, 15000);
  heartbeat.unref?.();

  // Prevent Vercel Serverless /index 300s invocation timeouts on open EventSource tabs
  const serverlessTimer =
    process.env.VERCEL === '1'
      ? setTimeout(() => {
          try {
            res.write(`event: STREAM_CYCLE\ndata: ${JSON.stringify({ reason: 'serverless_window_complete' })}\n\n`);
          } catch {
            // ignore
          }
          cleanup();
        }, 20000)
      : null;
  serverlessTimer?.unref?.();

  req.on('close', cleanup);
});

// ==========================================
// EMERGENCY CONTACTS CRUD (Authenticated Users)
// ==========================================
router.get('/contacts', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const contacts = await db.emergencyContact.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ success: true, contacts });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to fetch emergency contacts.' });
  }
});

router.post('/contacts', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { name, relationship, phone, email, notifyOnSos } = req.body || {};
    if (!name || !phone) {
      res.status(400).json({ success: false, message: 'Contact name and phone number are required.' });
      return;
    }
    const contact = await db.emergencyContact.create({
      data: {
        userId: req.user!.id,
        name: String(name).trim(),
        relationship: relationship ? String(relationship).trim() : 'Family',
        phone: String(phone).trim(),
        email: email ? String(email).trim() : null,
        notifyOnSos: notifyOnSos !== false,
      },
    });
    res.status(201).json({ success: true, contact });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to save emergency contact.' });
  }
});

router.delete('/contacts/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  await db.emergencyContact.deleteMany({
    where: { id: req.params.id, userId: req.user!.id },
  });
  res.json({ success: true });
});

// ==========================================
// AMBULANCE OPERATOR & CONTROL ROOM ROUTES
// ==========================================
router.get(
  '/ambulances',
  authenticateToken,
  requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN', 'HOSPITAL_RECEPTIONIST']),
  async (_req, res): Promise<void> => {
    const [ambulances, requests, pendingAttempts, hospitalUnits] = await Promise.all([
      db.ambulance.findMany({
        include: { provider: true, driver: true },
        orderBy: { vehicleNumber: 'asc' },
      }),
      db.emergencyRequest.findMany({
        include: { ambulance: { include: { provider: true } }, trip: true, dispatchAttempts: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      db.dispatchAttempt.findMany({
        where: { status: 'ALERTED' },
        include: {
          ambulance: true,
          request: {
            select: {
              id: true,
              sosRef: true,
              callerName: true,
              callerPhone: true,
              pickupAddress: true,
              lat: true,
              lng: true,
              emergencyType: true,
              severity: true,
              hospitalName: true,
              state: true,
              createdAt: true,
            },
          },
        },
        orderBy: { alertedAt: 'desc' },
      }),
      db.hospitalEmergencyUnit.findMany({ orderBy: { hospitalName: 'asc' } }),
    ]);

    res.json({
      success: true,
      ambulances,
      requests,
      pendingAttempts,
      hospitalUnits,
      firebaseStatus: getFirebaseStatus(),
    });
  }
);

router.patch(
  '/ambulances/:id/status',
  authenticateToken,
  requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']),
  async (req, res): Promise<void> => {
    try {
      const { id } = req.params;
      const { status, isOnline, lat, lng, gpsAccuracyM } = req.body || {};
      const updated = await db.ambulance.update({
        where: { id },
        data: {
          ...(status ? { status } : {}),
          ...(isOnline !== undefined ? { isOnline: Boolean(isOnline) } : {}),
          ...(lat != null ? { lat: Number(lat) } : {}),
          ...(lng != null ? { lng: Number(lng) } : {}),
          ...(gpsAccuracyM != null ? { gpsAccuracyM: Number(gpsAccuracyM), lastGpsAt: new Date() } : {}),
        },
      });
      publishEmergencyEvent('*', 'FLEET_STATUS_UPDATE', { ambulance: updated });
      res.json({ success: true, ambulance: updated });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to update ambulance status.' });
    }
  }
);

// POST /api/emergency/dispatch/:attemptId/respond - Atomic ACCEPT or DECLINE + auto-escalation
router.post(
  '/dispatch/:attemptId/respond',
  authenticateToken,
  requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { action, reason } = req.body || {};
      if (!['ACCEPT', 'DECLINE'].includes(String(action).toUpperCase())) {
        res.status(400).json({ success: false, message: 'action must be ACCEPT or DECLINE.' });
        return;
      }

      const result = await respondToDispatchAttempt({
        attemptId: req.params.attemptId,
        action: String(action).toUpperCase() as 'ACCEPT' | 'DECLINE',
        actorId: req.user!.id,
        actorRole: req.user!.role,
        reason,
      });

      res.json({ success: true, ...result });
    } catch (err: any) {
      const msg = err?.message || 'Dispatch response failed';
      const status = msg.includes('CONFLICT') || msg.includes('ALREADY') || msg.includes('AVAILABLE') ? 409 : 400;
      res.status(status).json({ success: false, message: msg });
    }
  }
);

// POST /api/emergency/requests/:id/escalate - Escalate unanswered request to next eligible provider
router.post(
  '/requests/:id/escalate',
  authenticateToken,
  requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN', 'HOSPITAL_RECEPTIONIST']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const result = await escalateUnansweredRequest(req.params.id, req.user!.id);
      res.json({ success: true, ...result });
    } catch {
      res.status(500).json({ success: false, message: 'Escalation failed.' });
    }
  }
);

// POST /api/emergency/control-room/manual-dispatch - Authorized manual control room assignment
router.post(
  '/control-room/manual-dispatch',
  authenticateToken,
  requireRole(['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'AMBULANCE_OPERATOR', 'HOSPITAL_RECEPTIONIST']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { requestId, ambulanceId } = req.body || {};
      if (!requestId || !ambulanceId) {
        res.status(400).json({ success: false, message: 'requestId and ambulanceId are required.' });
        return;
      }
      const result = await manualControlRoomDispatch(requestId, ambulanceId, req.user!.id, req.user!.role);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(409).json({ success: false, message: err?.message || 'Manual dispatch conflict.' });
    }
  }
);

// POST /api/emergency/location - Live GPS ping from ambulance operator
router.post(
  '/location',
  authenticateToken,
  requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { ambulanceId, lat, lng, accuracyM, speedKmph, headingDeg, source } = req.body || {};
      if (!ambulanceId || lat == null || lng == null) {
        res.status(400).json({ success: false, message: 'ambulanceId, lat, and lng are required.' });
        return;
      }
      const data = await updateAmbulanceLiveGps({
        ambulanceId,
        lat: Number(lat),
        lng: Number(lng),
        accuracyM: accuracyM != null ? Number(accuracyM) : undefined,
        speedKmph: speedKmph != null ? Number(speedKmph) : undefined,
        headingDeg: headingDeg != null ? Number(headingDeg) : undefined,
        source: source === 'SYNTHETIC_SIMULATOR' ? 'SYNTHETIC_SIMULATOR' : 'OPERATOR_GPS',
      });
      res.json({ success: true, ...data });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to update live GPS.' });
    }
  }
);

// PATCH /api/emergency/requests/:id/status - Advance trip stage (stops location sharing when COMPLETED)
router.patch(
  '/requests/:id/status',
  authenticateToken,
  requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const stage = String(req.body?.status || req.body?.stage || '').toUpperCase();
      if (!stage) {
        res.status(400).json({ success: false, message: 'Target stage is required.' });
        return;
      }
      const updated = await advanceEmergencyTripStage({
        requestId: req.params.id,
        stage,
        actorId: req.user!.id,
        actorRole: req.user!.role,
      });
      res.json({ success: true, request: updated });
    } catch (err: any) {
      if (err?.message === 'SOS_REQUEST_NOT_FOUND') {
        res.status(404).json({ success: false, message: 'SOS request not found.' });
        return;
      }
      res.status(500).json({ success: false, message: 'Failed to advance trip stage.' });
    }
  }
);

// PATCH /api/emergency/hospital-ack/:requestId - Receiving Hospital ED acknowledgement
router.patch(
  '/hospital-ack/:requestId',
  authenticateToken,
  requireRole(['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'DOCTOR', 'NURSE', 'HOSPITAL_STAFF', 'CENTRAL_ADMIN']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const ackStatus = String(req.body?.status || 'ACKNOWLEDGED').toUpperCase();
      const updated = await db.emergencyRequest.update({
        where: { id: req.params.requestId },
        data: {
          hospitalAckStatus: ackStatus,
          hospitalAckBy: req.user!.fullName,
          hospitalAckAt: new Date(),
        },
      });
      await recordAudit(updated.id, 'HOSPITAL_ACK', req.user!.id, req.user!.role, `${ackStatus} by ${req.user!.fullName}`);
      publishEmergencyEvent(updated.sosRef, 'HOSPITAL_ACK', {
        requestId: updated.id,
        hospitalAckStatus: ackStatus,
        hospitalAckBy: req.user!.fullName,
      });
      res.json({ success: true, request: updated });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to record hospital ED acknowledgement.' });
    }
  }
);

// GET /api/emergency/control-room - Full Emergency Control Room live snapshot
router.get(
  '/control-room',
  authenticateToken,
  requireRole(['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'AMBULANCE_OPERATOR', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF']),
  async (_req, res): Promise<void> => {
    try {
      const [requests, ambulances, providers, hospitalUnits, recentAudits] = await Promise.all([
        db.emergencyRequest.findMany({
          include: {
            ambulance: { include: { provider: true, driver: true } },
            dispatchAttempts: { include: { ambulance: true }, orderBy: { attemptRank: 'asc' } },
            assignment: true,
            trip: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 60,
        }),
        db.ambulance.findMany({ include: { provider: true, driver: true }, orderBy: { vehicleNumber: 'asc' } }),
        db.ambulanceProvider.findMany(),
        db.hospitalEmergencyUnit.findMany({ orderBy: { hospitalName: 'asc' } }),
        db.emergencyAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 40 }),
      ]);

      const activeStates = new Set([
        'SOS_ACTIVATED',
        'LOCATION_CAPTURED',
        'SEARCHING_AMBULANCES',
        'PROVIDERS_ALERTED',
        'AMBULANCE_ASSIGNED',
        'EN_ROUTE',
        'ARRIVED_AT_PICKUP',
        'PATIENT_TRANSPORT',
        'HOSPITAL_ARRIVAL',
      ]);

      const activeRequests = requests.filter((r) => activeStates.has(r.state));
      const unansweredRequests = requests.filter((r) => r.state === 'PROVIDERS_ALERTED');
      const dispatchFailures = requests.filter((r) => ['NO_AMBULANCE_AVAILABLE', 'DISPATCH_FAILURE', 'LOCATION_UNAVAILABLE'].includes(r.state));

      const responseTimesSec = requests
        .filter((r) => r.assignment?.assignedAt)
        .map((r) => Math.max(1, Math.round((new Date(r.assignment!.assignedAt).getTime() - new Date(r.createdAt).getTime()) / 1000)));
      const avgResponseSec = responseTimesSec.length
        ? Math.round(responseTimesSec.reduce((a, b) => a + b, 0) / responseTimesSec.length)
        : null;

      res.json({
        success: true,
        metrics: {
          activeSosCount: activeRequests.length,
          unansweredCount: unansweredRequests.length,
          availableAmbulances: ambulances.filter((a) => a.status === 'AVAILABLE' && a.isOnline).length,
          assignedAmbulances: ambulances.filter((a) => ['DISPATCHED', 'EN_ROUTE', 'ON_SCENE', 'TRANSPORTING'].includes(a.status)).length,
          dispatchFailureCount: dispatchFailures.length,
          hospitalAckCount: requests.filter((r) => r.hospitalAckStatus === 'ACKNOWLEDGED').length,
          avgAssignResponseSec: avgResponseSec,
        },
        activeRequests,
        unansweredRequests,
        dispatchFailures,
        requests,
        ambulances,
        providers,
        hospitalUnits,
        recentAudits,
        firebaseStatus: getFirebaseStatus(),
      });
    } catch (err) {
      res.status(500).json({ success: false, message: 'Failed to load Emergency Control Room data.' });
    }
  }
);

export default router;
