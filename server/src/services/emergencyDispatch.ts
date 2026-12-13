import crypto from 'crypto';
import { Response } from 'express';
import { prisma } from '../db.js';
import {
  clearFirestoreLiveLocation,
  getFirebaseStatus,
  runFirestoreAtomicDispatchTransaction,
  syncEmergencyDoc,
} from './firebaseEmergency.js';

export const EMERGENCY_STATES = [
  'SOS_ACTIVATED',
  'LOCATION_CAPTURED',
  'SEARCHING_AMBULANCES',
  'PROVIDERS_ALERTED',
  'AMBULANCE_ASSIGNED',
  'EN_ROUTE',
  'ARRIVED_AT_PICKUP',
  'PATIENT_TRANSPORT',
  'HOSPITAL_ARRIVAL',
  'COMPLETED',
  'CANCELLED',
  'LOCATION_UNAVAILABLE',
  'DISPATCH_FAILURE',
  'NO_AMBULANCE_AVAILABLE',
] as const;

export type EmergencyState = (typeof EMERGENCY_STATES)[number];

const TERMINAL_STATES = new Set<string>(['COMPLETED', 'CANCELLED']);
const ACTIVE_PRE_ASSIGN_STATES = new Set<string>([
  'SOS_ACTIVATED',
  'LOCATION_CAPTURED',
  'SEARCHING_AMBULANCES',
  'PROVIDERS_ALERTED',
  'LOCATION_UNAVAILABLE',
  'NO_AMBULANCE_AVAILABLE',
  'DISPATCH_FAILURE',
]);

// Lightweight in-process SSE subscriber registry keyed by sosRef or '*' for control room / operators
const sseClients = new Map<string, Set<Response>>();

export function subscribeEmergencySse(channelKey: string, res: Response): () => void {
  if (!sseClients.has(channelKey)) sseClients.set(channelKey, new Set());
  sseClients.get(channelKey)!.add(res);
  return () => {
    const set = sseClients.get(channelKey);
    if (set) {
      set.delete(res);
      if (set.size === 0) sseClients.delete(channelKey);
    }
  };
}

export function publishEmergencyEvent(sosRef: string, eventType: string, payload: Record<string, any>): void {
  const frame = `event: ${eventType}\ndata: ${JSON.stringify({ sosRef, eventType, timestamp: new Date().toISOString(), ...payload })}\n\n`;
  for (const key of [sosRef, '*', 'control-room', 'operators']) {
    const set = sseClients.get(key);
    if (!set) continue;
    for (const res of set) {
      try {
        res.write(frame);
      } catch {
        set.delete(res);
      }
    }
  }
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export async function calculateEtaMinutes(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number
): Promise<{ distanceKm: number; etaMinutes: number; etaSource: 'GOOGLE_ROUTES_API' | 'HAVERSINE_ESTIMATE' }> {
  const fallbackKm = haversineKm(originLat, originLng, destLat, destLng);
  const fallbackEta = Math.max(3, Math.ceil((fallbackKm / 32) * 60));

  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim();
  if (!apiKey) {
    return { distanceKm: fallbackKm, etaMinutes: fallbackEta, etaSource: 'HAVERSINE_ESTIMATE' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: originLat, longitude: originLng } } },
        destination: { location: { latLng: { latitude: destLat, longitude: destLng } } },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      }),
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return { distanceKm: fallbackKm, etaMinutes: fallbackEta, etaSource: 'HAVERSINE_ESTIMATE' };
    }
    const data: any = await resp.json();
    const route = data?.routes?.[0];
    if (!route?.duration || !route?.distanceMeters) {
      return { distanceKm: fallbackKm, etaMinutes: fallbackEta, etaSource: 'HAVERSINE_ESTIMATE' };
    }
    const sec = parseInt(String(route.duration).replace('s', ''), 10);
    const km = Math.round((Number(route.distanceMeters) / 1000) * 10) / 10;
    const mins = Math.max(2, Math.ceil((Number.isFinite(sec) ? sec : fallbackEta * 60) / 60));
    return { distanceKm: km, etaMinutes: mins, etaSource: 'GOOGLE_ROUTES_API' };
  } catch {
    return { distanceKm: fallbackKm, etaMinutes: fallbackEta, etaSource: 'HAVERSINE_ESTIMATE' };
  }
}

export async function selectClinicallySuitableHospitals(
  lat: number | null,
  lng: number | null,
  emergencyType = 'GENERAL_EMERGENCY'
) {
  const [hospitals, erUnits] = await Promise.all([
    prisma.hospital.findMany({ where: { emergencyAvailable: true } }),
    prisma.hospitalEmergencyUnit.findMany({ where: { isVerifiedReceiving: true } }),
  ]);

  const unitMap = new Map(erUnits.map((u) => [u.hospitalId, u]));
  const normalizedType = emergencyType.toUpperCase();

  return hospitals
    .map((h) => {
      const unit = unitMap.get(h.id);
      let caps: string[] = [];
      try {
        caps = unit?.capabilitiesJson ? JSON.parse(unit.capabilitiesJson) : [];
      } catch {
        caps = [];
      }
      const hasCapabilityMatch =
        caps.includes(normalizedType) ||
        (normalizedType === 'CARDIAC' && (unit?.traumaLevel === 'CARDIAC_CENTER' || caps.some((c) => /cath|pci|cardiac/i.test(c)))) ||
        (normalizedType === 'STROKE' && (unit?.traumaLevel === 'STROKE_READY' || unit?.traumaLevel === 'LEVEL_1')) ||
        (normalizedType === 'TRAUMA_ACCIDENT' && unit?.traumaLevel === 'LEVEL_1') ||
        unit?.traumaLevel === 'LEVEL_1';

      const erBeds = unit?.erBedsAvailable ?? h.availableBeds;
      const distanceKm = lat != null && lng != null ? haversineKm(lat, lng, h.lat, h.lng) : null;
      const clinicalScore =
        (hasCapabilityMatch ? 100 : 10) +
        (erBeds > 0 ? 30 : 0) +
        (unit?.traumaLevel === 'LEVEL_1' ? 15 : 5);

      return {
        ...h,
        erUnit: unit || null,
        capabilities: caps,
        clinicallyAppropriate: hasCapabilityMatch && erBeds > 0,
        clinicalScore,
        distanceKm,
      };
    })
    .sort((a, b) => {
      if (b.clinicalScore !== a.clinicalScore) return b.clinicalScore - a.clinicalScore;
      return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
    });
}

function requiredCapabilityMatch(vehicleType: string, caps: string[], emergencyType: string): number {
  const t = emergencyType.toUpperCase();
  const joined = `${vehicleType} ${caps.join(' ')}`.toUpperCase();
  if (t === 'CARDIAC') return joined.includes('CARDIAC') || joined.includes('DEFIBRILLATOR') ? 3 : vehicleType === 'ALS' ? 2 : 0;
  if (t === 'RESPIRATORY') return joined.includes('VENTILATOR') || joined.includes('OXYGEN') ? 3 : vehicleType === 'ALS' ? 2 : 1;
  if (t === 'TRAUMA_ACCIDENT') return vehicleType === 'ALS' || joined.includes('TRAUMA') ? 3 : 1;
  return vehicleType === 'ALS' || vehicleType === 'CARDIAC' ? 2 : 1;
}

export interface CreateSosInput {
  callerName?: string;
  callerPhone?: string;
  userId?: string | null;
  patientId?: string | null;
  forSelf?: boolean;
  recipientName?: string | null;
  patientAge?: number | null;
  emergencyType?: string;
  pickupAddress?: string;
  lat?: number | null;
  lng?: number | null;
  gpsAccuracyM?: number | null;
  locationSource?: 'GPS' | 'MANUAL' | 'FALLBACK_CITY';
  severity?: string;
  notes?: string | null;
  notifyEmergencyContacts?: boolean;
  skipCancelGrace?: boolean;
  idempotencyKey?: string;
}

async function sendEmergencyNotification(params: {
  requestId: string;
  recipientType: string;
  recipientRef: string;
  payload: Record<string, any>;
  channel?: 'IN_APP' | 'PUSH_FCM' | 'SMS_GATEWAY';
}) {
  const smsConfigured = Boolean(process.env.TWILIO_ACCOUNT_SID || process.env.MSG91_AUTH_KEY);
  const fcmConfigured = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const channel = params.channel || 'IN_APP';
  let deliveryStatus = 'SENT';
  if (channel === 'SMS_GATEWAY' && !smsConfigured) deliveryStatus = 'QUEUED_UNCONFIGURED_PROVIDER';
  if (channel === 'PUSH_FCM' && !fcmConfigured) deliveryStatus = 'QUEUED_UNCONFIGURED_PROVIDER';

  const notif = await prisma.emergencyNotification.create({
    data: {
      requestId: params.requestId,
      recipientType: params.recipientType,
      recipientRef: params.recipientRef,
      channel,
      deliveryStatus,
      payloadJson: JSON.stringify(params.payload),
    },
  });

  await syncEmergencyDoc('emergencyNotifications', notif.id, {
    requestId: params.requestId,
    recipientType: params.recipientType,
    recipientRef: params.recipientRef,
    channel,
    deliveryStatus,
    payload: params.payload,
  });

  return notif;
}

export async function recordAudit(requestId: string, event: string, actorId?: string | null, actorRole = 'SYSTEM', details?: string) {
  const entry = await prisma.emergencyAuditLog.create({
    data: {
      requestId,
      actorId: actorId || null,
      actorRole,
      event,
      details: details || null,
    },
  });
  await syncEmergencyDoc('emergencyAuditLogs', entry.id, {
    requestId,
    actorId: actorId || null,
    actorRole,
    event,
    details: details || null,
    createdAt: entry.createdAt.toISOString(),
  });
  return entry;
}

export async function initiateEmergencySos(input: CreateSosInput) {
  // 1. Idempotency check
  if (input.idempotencyKey) {
    const existing = await prisma.emergencyRequest.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { ambulance: true, dispatchAttempts: { include: { ambulance: true } }, assignment: true, trip: true, auditLogs: true },
    });
    if (existing) return { request: existing, deduplicated: true };
  }

  const hasCoords = typeof input.lat === 'number' && Number.isFinite(input.lat) && typeof input.lng === 'number' && Number.isFinite(input.lng);
  const addressClean = (input.pickupAddress || '').trim();
  if (!hasCoords && !addressClean) {
    // Location unavailable handling without blocking emergency record creation if callerPhone exists
    const sosRef = `SOS-BH-${Math.floor(100000 + Math.random() * 900000)}`;
    const reqLocMissing = await prisma.emergencyRequest.create({
      data: {
        sosRef,
        callerName: (input.callerName || 'Emergency Caller').trim(),
        callerPhone: (input.callerPhone || '112-CALLBACK-NEEDED').trim(),
        userId: input.userId || null,
        forSelf: input.forSelf ?? true,
        recipientName: input.recipientName || null,
        patientAge: input.patientAge ?? null,
        emergencyType: input.emergencyType || 'GENERAL_EMERGENCY',
        pickupAddress: 'Location pending — caller should share landmark or dial 112/108',
        locationSource: 'FALLBACK_CITY',
        severity: input.severity || 'CRITICAL',
        notes: input.notes || null,
        state: 'LOCATION_UNAVAILABLE',
        status: 'LOCATION_UNAVAILABLE',
        paymentBlocked: false,
      },
    });
    await recordAudit(reqLocMissing.id, 'LOCATION_UNAVAILABLE', input.userId, 'PUBLIC_CALLER', 'GPS denied and manual address omitted');
    return { request: reqLocMissing, escalatedCount: 0, alertedProviders: [] };
  }

  // Use coordinates or approximate city center for candidate lookup when manual address entered
  const searchLat = hasCoords ? Number(input.lat) : 17.4156;
  const searchLng = hasCoords ? Number(input.lng) : 78.4347;
  const locationSource = hasCoords ? (input.locationSource || 'GPS') : 'MANUAL';

  const rankedHospitals = await selectClinicallySuitableHospitals(searchLat, searchLng, input.emergencyType || 'GENERAL_EMERGENCY');
  const recommendedHospital = rankedHospitals[0] || null;

  // Search verified online, available ambulances (never assign unverified/offline/occupied units)
  const candidatesRaw = await prisma.ambulance.findMany({
    where: { status: 'AVAILABLE', isOnline: true },
    include: { provider: true, driver: true },
  });

  const eligible = candidatesRaw
    .filter((a) => !a.provider || (a.provider.verificationStatus === 'VERIFIED' && a.provider.isOnline))
    .map((a) => {
      let caps: string[] = [];
      try {
        caps = JSON.parse(a.capabilitiesJson || '[]');
      } catch {
        caps = [];
      }
      const capScore = requiredCapabilityMatch(a.vehicleType, caps, input.emergencyType || 'GENERAL_EMERGENCY');
      const distKm = haversineKm(searchLat, searchLng, a.lat, a.lng);
      return { ambulance: a, caps, capScore, distKm };
    })
    .sort((a, b) => {
      if (b.capScore !== a.capScore) return b.capScore - a.capScore;
      return a.distKm - b.distKm;
    });

  const topCandidates = eligible.slice(0, 3);
  const sosRef = `SOS-BH-${Math.floor(100000 + Math.random() * 900000)}`;
  const trackingToken = crypto.randomBytes(16).toString('hex');
  const trackingExpiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
  const cancelGraceEndsAt = input.skipCancelGrace ? new Date() : new Date(Date.now() + 8000);
  const initialState: EmergencyState = topCandidates.length > 0 ? 'PROVIDERS_ALERTED' : 'NO_AMBULANCE_AVAILABLE';

  const created = await prisma.emergencyRequest.create({
    data: {
      sosRef,
      callerName: (input.callerName || 'Emergency Caller').trim(),
      callerPhone: (input.callerPhone || 'Not Provided (112 Recommended)').trim(),
      userId: input.userId || null,
      patientId: input.patientId || null,
      forSelf: input.forSelf ?? true,
      recipientName: input.recipientName || null,
      patientAge: input.patientAge ?? null,
      emergencyType: (input.emergencyType || 'GENERAL_EMERGENCY').toUpperCase(),
      pickupAddress: addressClean || `GPS ${searchLat.toFixed(5)}, ${searchLng.toFixed(5)}`,
      lat: searchLat,
      lng: searchLng,
      gpsAccuracyM: input.gpsAccuracyM ?? null,
      locationSource,
      severity: (input.severity || 'CRITICAL').toUpperCase(),
      notes: input.notes || null,
      hospitalId: recommendedHospital?.id || null,
      hospitalName: recommendedHospital?.name || null,
      hospitalAckStatus: recommendedHospital ? 'PENDING' : 'PENDING',
      status: initialState,
      state: initialState,
      cancelGraceEndsAt,
      trackingToken,
      trackingExpiresAt,
      idempotencyKey: input.idempotencyKey || null,
      paymentBlocked: false,
    },
  });

  await recordAudit(created.id, 'SOS_ACTIVATED', input.userId, input.userId ? 'PATIENT' : 'PUBLIC_CALLER', `Emergency type=${created.emergencyType}, zero-payment-gate=true`);
  await recordAudit(created.id, 'LOCATION_CAPTURED', input.userId, 'SYSTEM', `${locationSource} (${searchLat}, ${searchLng}, acc=${input.gpsAccuracyM ?? 'N/A'}m)`);

  // Create DispatchAttempt alerts (NOT confirmed assignment!)
  const dispatchAttempts = [];
  for (let i = 0; i < topCandidates.length; i++) {
    const cand = topCandidates[i];
    const etaInfo = await calculateEtaMinutes(cand.ambulance.lat, cand.ambulance.lng, searchLat, searchLng);
    const attempt = await prisma.dispatchAttempt.create({
      data: {
        requestId: created.id,
        ambulanceId: cand.ambulance.id,
        providerId: cand.ambulance.providerId || null,
        attemptRank: i + 1,
        distanceKm: etaInfo.distanceKm,
        etaMinutes: etaInfo.etaMinutes,
        etaSource: etaInfo.etaSource,
        status: 'ALERTED',
        expiresAt: new Date(Date.now() + 90 * 1000),
      },
      include: { ambulance: true },
    });
    dispatchAttempts.push(attempt);

    await syncEmergencyDoc('dispatchAttempts', attempt.id, {
      requestId: created.id,
      sosRef: created.sosRef,
      ambulanceId: cand.ambulance.id,
      vehicleNumber: cand.ambulance.vehicleNumber,
      providerId: cand.ambulance.providerId || null,
      operatorUserId: cand.ambulance.operatorUserId || null,
      attemptRank: i + 1,
      distanceKm: etaInfo.distanceKm,
      etaMinutes: etaInfo.etaMinutes,
      etaSource: etaInfo.etaSource,
      status: 'ALERTED',
    });

    await sendEmergencyNotification({
      requestId: created.id,
      recipientType: 'AMBULANCE_OPERATOR',
      recipientRef: cand.ambulance.operatorUserId || cand.ambulance.driverPhone,
      channel: 'PUSH_FCM',
      payload: {
        sosRef: created.sosRef,
        attemptId: attempt.id,
        pickupAddress: created.pickupAddress,
        lat: created.lat,
        lng: created.lng,
        emergencyType: created.emergencyType,
        etaMinutes: etaInfo.etaMinutes,
      },
    });
  }

  if (topCandidates.length > 0) {
    await recordAudit(
      created.id,
      'PROVIDERS_ALERTED',
      'SYSTEM',
      'DISPATCH_ENGINE',
      `Alerted ${topCandidates.length} verified provider unit(s): ${topCandidates.map((c) => c.ambulance.vehicleNumber).join(', ')}`
    );
  } else {
    await recordAudit(created.id, 'NO_AMBULANCE_AVAILABLE', 'SYSTEM', 'DISPATCH_ENGINE', 'No verified online ambulance unit available; caller directed to 112 / 108.');
  }

  // Notify recommended hospital Emergency Department
  if (recommendedHospital) {
    await sendEmergencyNotification({
      requestId: created.id,
      recipientType: 'HOSPITAL_ED',
      recipientRef: recommendedHospital.id,
      channel: 'IN_APP',
      payload: {
        sosRef: created.sosRef,
        hospitalName: recommendedHospital.name,
        emergencyType: created.emergencyType,
        severity: created.severity,
        forSelf: created.forSelf,
      },
    });
  }

  // Notify configured Emergency Contacts if user authenticated and opted in
  let contactsNotified = 0;
  if (input.userId && input.notifyEmergencyContacts !== false) {
    const contacts = await prisma.emergencyContact.findMany({
      where: { userId: input.userId, notifyOnSos: true },
    });
    for (const c of contacts) {
      await sendEmergencyNotification({
        requestId: created.id,
        recipientType: 'EMERGENCY_CONTACT',
        recipientRef: c.phone,
        channel: 'SMS_GATEWAY',
        payload: {
          contactName: c.name,
          sosRef: created.sosRef,
          sharePath: `/emergency/share/${trackingToken}`,
          expiresAt: trackingExpiresAt.toISOString(),
          notice: 'Time-limited emergency status link. Sensitive medical notes withheld.',
        },
      });
      contactsNotified++;
    }
  }

  const fullRequest = await prisma.emergencyRequest.findUnique({
    where: { id: created.id },
    include: {
      ambulance: { include: { provider: true, driver: true } },
      dispatchAttempts: { include: { ambulance: { include: { provider: true } } }, orderBy: { attemptRank: 'asc' } },
      assignment: true,
      trip: true,
      notifications: true,
      auditLogs: { orderBy: { createdAt: 'asc' } },
    },
  });

  await syncEmergencyDoc('emergencyRequests', created.id, {
    sosRef: created.sosRef,
    userId: created.userId || null,
    state: initialState,
    status: initialState,
    lat: created.lat,
    lng: created.lng,
    gpsAccuracyM: created.gpsAccuracyM,
    emergencyType: created.emergencyType,
    hospitalId: created.hospitalId,
    hospitalName: created.hospitalName,
    hospitalAckStatus: created.hospitalAckStatus,
  });

  publishEmergencyEvent(created.sosRef, 'SOS_UPDATE', { state: initialState, request: fullRequest });

  return {
    request: fullRequest,
    recommendedHospital,
    contactsNotified,
    firebaseStatus: getFirebaseStatus(),
  };
}

export async function respondToDispatchAttempt(params: {
  attemptId: string;
  action: 'ACCEPT' | 'DECLINE';
  actorId: string;
  actorRole: string;
  reason?: string;
}) {
  const attempt = await prisma.dispatchAttempt.findUnique({
    where: { id: params.attemptId },
    include: { request: true, ambulance: { include: { provider: true } } },
  });
  if (!attempt) throw new Error('DISPATCH_ATTEMPT_NOT_FOUND');

  if (params.action === 'DECLINE') {
    await prisma.dispatchAttempt.update({
      where: { id: attempt.id },
      data: { status: 'DECLINED', declineReason: params.reason || 'Operator declined alert', respondedAt: new Date() },
    });
    await recordAudit(attempt.requestId, 'DISPATCH_DECLINED', params.actorId, params.actorRole, `${attempt.ambulance.vehicleNumber}: ${params.reason || 'Declined'}`);

    const escalated = await escalateUnansweredRequest(attempt.requestId, params.actorId);
    publishEmergencyEvent(attempt.request.sosRef, 'DISPATCH_DECLINED', { attemptId: attempt.id, escalated });
    return { action: 'DECLINED', escalated };
  }

  // Atomic ACCEPT transaction to strictly prevent two simultaneous operators accepting or double-assigning an ambulance
  const reqRecord = attempt.request;
  if (TERMINAL_STATES.has(reqRecord.state) || !ACTIVE_PRE_ASSIGN_STATES.has(reqRecord.state)) {
    throw new Error('REQUEST_ALREADY_ASSIGNED_OR_CLOSED');
  }

  const etaInfo =
    reqRecord.lat != null && reqRecord.lng != null
      ? await calculateEtaMinutes(attempt.ambulance.lat, attempt.ambulance.lng, reqRecord.lat, reqRecord.lng)
      : { distanceKm: attempt.distanceKm || 3.5, etaMinutes: attempt.etaMinutes || 8, etaSource: 'HAVERSINE_ESTIMATE' as const };

  const assignmentId = crypto.randomUUID();
  const tripId = crypto.randomUUID();

  // Check Firestore transaction first when configured
  const fsTx = await runFirestoreAtomicDispatchTransaction({
    attemptId: attempt.id,
    requestId: reqRecord.id,
    ambulanceId: attempt.ambulanceId,
    assignmentId,
    tripId,
    operatorUserId: params.actorId,
    providerId: attempt.providerId,
    etaMinutes: etaInfo.etaMinutes,
  });
  if (!fsTx.ok) {
    throw new Error(fsTx.reason || 'CONCURRENT_ASSIGNMENT_CONFLICT');
  }

  const txResult = await prisma.$transaction(async (tx) => {
    // Optimistic atomic guard on BOTH emergencyRequest AND ambulance
    const ambClaim = await tx.ambulance.updateMany({
      where: { id: attempt.ambulanceId, status: 'AVAILABLE', isOnline: true },
      data: { status: 'DISPATCHED' },
    });
    if (ambClaim.count !== 1) {
      throw new Error('AMBULANCE_NO_LONGER_AVAILABLE');
    }

    const reqClaim = await tx.emergencyRequest.updateMany({
      where: { id: reqRecord.id, ambulanceId: null, state: { in: Array.from(ACTIVE_PRE_ASSIGN_STATES) } },
      data: {
        ambulanceId: attempt.ambulanceId,
        state: 'AMBULANCE_ASSIGNED',
        status: 'AMBULANCE_ASSIGNED',
        etaMinutes: etaInfo.etaMinutes,
        etaSource: etaInfo.etaSource,
        distanceKm: etaInfo.distanceKm,
      },
    });
    if (reqClaim.count !== 1) {
      // Roll back entire transaction so ambulance remains untouched
      throw new Error('REQUEST_ALREADY_ASSIGNED_CONFLICT');
    }

    await tx.dispatchAttempt.update({
      where: { id: attempt.id },
      data: { status: 'ACCEPTED', respondedAt: new Date() },
    });

    await tx.dispatchAttempt.updateMany({
      where: { requestId: reqRecord.id, id: { not: attempt.id }, status: 'ALERTED' },
      data: { status: 'SUPERSEDED', respondedAt: new Date() },
    });

    const assignment = await tx.ambulanceAssignment.create({
      data: {
        id: assignmentId,
        requestId: reqRecord.id,
        ambulanceId: attempt.ambulanceId,
        providerId: attempt.providerId || null,
        operatorUserId: params.actorId,
        assignedBy: 'AUTO_OPERATOR_ACCEPT',
        etaMinutes: etaInfo.etaMinutes,
        etaSource: etaInfo.etaSource,
      },
    });

    const trip = await tx.ambulanceTrip.create({
      data: {
        id: tripId,
        requestId: reqRecord.id,
        ambulanceId: attempt.ambulanceId,
        hospitalId: reqRecord.hospitalId || null,
        stage: 'AMBULANCE_ASSIGNED',
        locationSharingActive: true,
      },
    });

    const updatedRequest = await tx.emergencyRequest.findUnique({
      where: { id: reqRecord.id },
      include: {
        ambulance: { include: { provider: true, driver: true } },
        assignment: true,
        trip: true,
        dispatchAttempts: true,
        auditLogs: { orderBy: { createdAt: 'asc' } },
      },
    });

    return { assignment, trip, request: updatedRequest };
  });

  await recordAudit(
    reqRecord.id,
    'DISPATCH_ACCEPTED',
    params.actorId,
    params.actorRole,
    `Confirmed assignment of ${attempt.ambulance.vehicleNumber} (ETA ${etaInfo.etaMinutes} min via ${etaInfo.etaSource})`
  );

  publishEmergencyEvent(reqRecord.sosRef, 'AMBULANCE_ASSIGNED', {
    request: txResult.request,
    assignment: txResult.assignment,
    trip: txResult.trip,
  });

  return { action: 'ACCEPTED', ...txResult };
}

export async function escalateUnansweredRequest(requestId: string, actorId = 'SYSTEM') {
  const req = await prisma.emergencyRequest.findUnique({
    where: { id: requestId },
    include: { dispatchAttempts: true },
  });
  if (!req || req.ambulanceId || TERMINAL_STATES.has(req.state)) {
    return { escalated: false, reason: 'Request already assigned or closed' };
  }

  const pendingOther = req.dispatchAttempts.filter((a) => a.status === 'ALERTED');
  const triedIds = new Set(req.dispatchAttempts.map((a) => a.ambulanceId));

  const fallbackAmbulances = await prisma.ambulance.findMany({
    where: { status: 'AVAILABLE', isOnline: true, id: { notIn: Array.from(triedIds) } },
    include: { provider: true },
  });

  const eligibleNext = fallbackAmbulances.filter((a) => !a.provider || a.provider.verificationStatus === 'VERIFIED');
  if (eligibleNext.length === 0) {
    if (pendingOther.length === 0) {
      await prisma.emergencyRequest.update({
        where: { id: requestId },
        data: { state: 'NO_AMBULANCE_AVAILABLE', status: 'NO_AMBULANCE_AVAILABLE' },
      });
      await recordAudit(requestId, 'NO_AMBULANCE_AVAILABLE', actorId, 'DISPATCH_ENGINE', 'All nearby providers declined or unreachable. Fallback: call 112 / 108.');
      publishEmergencyEvent(req.sosRef, 'NO_AMBULANCE_AVAILABLE', { helplines: ['112', '108'] });
    }
    return { escalated: false, pendingRemaining: pendingOther.length, state: pendingOther.length > 0 ? 'PROVIDERS_ALERTED' : 'NO_AMBULANCE_AVAILABLE' };
  }

  const next = eligibleNext[0];
  const etaInfo = req.lat != null && req.lng != null
    ? await calculateEtaMinutes(next.lat, next.lng, req.lat, req.lng)
    : { distanceKm: 4.5, etaMinutes: 10, etaSource: 'HAVERSINE_ESTIMATE' as const };

  const attempt = await prisma.dispatchAttempt.create({
    data: {
      requestId: req.id,
      ambulanceId: next.id,
      providerId: next.providerId || null,
      attemptRank: req.dispatchAttempts.length + 1,
      distanceKm: etaInfo.distanceKm,
      etaMinutes: etaInfo.etaMinutes,
      etaSource: etaInfo.etaSource,
      status: 'ALERTED',
      expiresAt: new Date(Date.now() + 90 * 1000),
    },
  });

  await prisma.emergencyRequest.update({
    where: { id: req.id },
    data: { state: 'PROVIDERS_ALERTED', status: 'PROVIDERS_ALERTED' },
  });
  await recordAudit(req.id, 'ESCALATED', actorId, 'DISPATCH_ENGINE', `Escalated alert to ${next.vehicleNumber}`);
  publishEmergencyEvent(req.sosRef, 'ESCALATED', { attempt });

  return { escalated: true, newAttempt: attempt };
}

export async function manualControlRoomDispatch(requestId: string, ambulanceId: string, actorId: string, actorRole: string) {
  const reqRecord = await prisma.emergencyRequest.findUnique({ where: { id: requestId } });
  const amb = await prisma.ambulance.findUnique({ where: { id: ambulanceId } });
  if (!reqRecord || !amb) throw new Error('REQUEST_OR_AMBULANCE_NOT_FOUND');

  const etaInfo =
    reqRecord.lat != null && reqRecord.lng != null
      ? await calculateEtaMinutes(amb.lat, amb.lng, reqRecord.lat, reqRecord.lng)
      : { distanceKm: 4, etaMinutes: 9, etaSource: 'HAVERSINE_ESTIMATE' as const };

  const result = await prisma.$transaction(async (tx) => {
    const ambClaim = await tx.ambulance.updateMany({
      where: { id: ambulanceId, status: 'AVAILABLE' },
      data: { status: 'DISPATCHED' },
    });
    if (ambClaim.count !== 1) throw new Error('AMBULANCE_NOT_AVAILABLE');

    const reqClaim = await tx.emergencyRequest.updateMany({
      where: { id: requestId, ambulanceId: null },
      data: {
        ambulanceId,
        state: 'AMBULANCE_ASSIGNED',
        status: 'AMBULANCE_ASSIGNED',
        etaMinutes: etaInfo.etaMinutes,
        etaSource: etaInfo.etaSource,
        distanceKm: etaInfo.distanceKm,
      },
    });
    if (reqClaim.count !== 1) throw new Error('REQUEST_ALREADY_HAS_AMBULANCE');

    await tx.dispatchAttempt.updateMany({
      where: { requestId, status: 'ALERTED' },
      data: { status: 'SUPERSEDED', respondedAt: new Date() },
    });

    const assignment = await tx.ambulanceAssignment.create({
      data: {
        requestId,
        ambulanceId,
        providerId: amb.providerId || null,
        operatorUserId: actorId,
        assignedBy: 'CONTROL_ROOM_MANUAL',
        etaMinutes: etaInfo.etaMinutes,
        etaSource: etaInfo.etaSource,
      },
    });

    const trip = await tx.ambulanceTrip.create({
      data: {
        requestId,
        ambulanceId,
        hospitalId: reqRecord.hospitalId || null,
        stage: 'AMBULANCE_ASSIGNED',
        locationSharingActive: true,
      },
    });

    return { assignment, trip };
  });

  await recordAudit(requestId, 'MANUAL_DISPATCH', actorId, actorRole, `Control room manually dispatched ${amb.vehicleNumber}`);
  publishEmergencyEvent(reqRecord.sosRef, 'AMBULANCE_ASSIGNED', { requestId, ambulanceId, ...result });
  return result;
}

const STAGE_TO_AMBULANCE_STATUS: Record<string, string> = {
  AMBULANCE_ASSIGNED: 'DISPATCHED',
  EN_ROUTE: 'EN_ROUTE',
  ARRIVED_AT_PICKUP: 'ON_SCENE',
  PATIENT_TRANSPORT: 'TRANSPORTING',
  HOSPITAL_ARRIVAL: 'TRANSPORTING',
  COMPLETED: 'AVAILABLE',
};

export async function advanceEmergencyTripStage(params: {
  requestId: string;
  stage: string;
  actorId: string;
  actorRole: string;
}) {
  const reqRecord = await prisma.emergencyRequest.findUnique({
    where: { id: params.requestId },
    include: { trip: true, ambulance: true },
  });
  if (!reqRecord) throw new Error('SOS_REQUEST_NOT_FOUND');

  const stage = params.stage.toUpperCase();
  const now = new Date();
  const isCompleted = stage === 'COMPLETED';
  const nextAmbStatus = STAGE_TO_AMBULANCE_STATUS[stage] || 'EN_ROUTE';

  const updated = await prisma.$transaction(async (tx) => {
    const reqUpd = await tx.emergencyRequest.update({
      where: { id: reqRecord.id },
      data: {
        state: stage,
        status: stage,
        ...(isCompleted ? { completedAt: now } : {}),
      },
      include: { ambulance: { include: { provider: true, driver: true } }, trip: true, assignment: true },
    });

    if (reqRecord.ambulanceId) {
      await tx.ambulance.update({
        where: { id: reqRecord.ambulanceId },
        data: { status: nextAmbStatus },
      });
    }

    if (reqRecord.trip) {
      await tx.ambulanceTrip.update({
        where: { id: reqRecord.trip.id },
        data: {
          stage,
          locationSharingActive: !isCompleted,
          ...(stage === 'EN_ROUTE' ? { enRouteAt: now } : {}),
          ...(stage === 'ARRIVED_AT_PICKUP' ? { arrivedPickupAt: now } : {}),
          ...(stage === 'PATIENT_TRANSPORT' ? { transportStartedAt: now } : {}),
          ...(stage === 'HOSPITAL_ARRIVAL' ? { hospitalArrivalAt: now } : {}),
          ...(isCompleted ? { completedAt: now } : {}),
        },
      });
    }

    if (isCompleted && reqRecord.ambulanceId) {
      await tx.ambulanceLocation.updateMany({
        where: { ambulanceId: reqRecord.ambulanceId, requestId: reqRecord.id, trackingActive: true },
        data: { trackingActive: false },
      });
    }

    return reqUpd;
  });

  if (isCompleted && reqRecord.ambulanceId) {
    await clearFirestoreLiveLocation(reqRecord.ambulanceId);
  }

  await syncEmergencyDoc('emergencyRequests', reqRecord.id, { state: stage, status: stage, locationSharingActive: !isCompleted });
  await recordAudit(reqRecord.id, 'STAGE_CHANGED', params.actorId, params.actorRole, `Stage transitioned to ${stage}`);
  publishEmergencyEvent(reqRecord.sosRef, 'STAGE_CHANGED', { state: stage, locationSharingActive: !isCompleted, request: updated });

  return updated;
}

export async function cancelEmergencyRequest(sosRefOrId: string, actorId?: string | null, reason?: string) {
  const existing = await prisma.emergencyRequest.findFirst({
    where: { OR: [{ sosRef: sosRefOrId }, { id: sosRefOrId }] },
    include: { trip: true },
  });
  if (!existing) throw new Error('SOS_REQUEST_NOT_FOUND');
  if (existing.state === 'COMPLETED' || existing.state === 'CANCELLED') {
    return existing;
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const reqUpd = await tx.emergencyRequest.update({
      where: { id: existing.id },
      data: {
        state: 'CANCELLED',
        status: 'CANCELLED',
        cancelReason: reason || 'Cancelled by requester',
        cancelledAt: now,
      },
    });

    await tx.dispatchAttempt.updateMany({
      where: { requestId: existing.id, status: 'ALERTED' },
      data: { status: 'SUPERSEDED', respondedAt: now },
    });

    if (existing.ambulanceId) {
      await tx.ambulance.update({
        where: { id: existing.ambulanceId },
        data: { status: 'AVAILABLE' },
      });
      await tx.ambulanceLocation.updateMany({
        where: { ambulanceId: existing.ambulanceId, requestId: existing.id },
        data: { trackingActive: false },
      });
    }

    if (existing.trip) {
      await tx.ambulanceTrip.update({
        where: { id: existing.trip.id },
        data: { locationSharingActive: false, completedAt: now },
      });
    }

    return reqUpd;
  });

  if (existing.ambulanceId) {
    await clearFirestoreLiveLocation(existing.ambulanceId);
  }
  await syncEmergencyDoc('emergencyRequests', existing.id, { state: 'CANCELLED', status: 'CANCELLED', locationSharingActive: false });
  await recordAudit(existing.id, 'CANCELLED', actorId || null, actorId ? 'USER' : 'PUBLIC_CALLER', reason || 'Accidental / caller cancellation');
  publishEmergencyEvent(existing.sosRef, 'CANCELLED', { state: 'CANCELLED', locationSharingActive: false });

  return updated;
}

export async function updateAmbulanceLiveGps(params: {
  ambulanceId: string;
  lat: number;
  lng: number;
  accuracyM?: number;
  speedKmph?: number;
  headingDeg?: number;
  source?: 'OPERATOR_GPS' | 'SYNTHETIC_SIMULATOR';
}) {
  const now = new Date();
  const activeTrip = await prisma.ambulanceTrip.findFirst({
    where: { ambulanceId: params.ambulanceId, locationSharingActive: true },
    include: { request: true },
  });

  const amb = await prisma.ambulance.update({
    where: { id: params.ambulanceId },
    data: {
      lat: params.lat,
      lng: params.lng,
      gpsAccuracyM: params.accuracyM ?? 10,
      lastGpsAt: now,
    },
  });

  const loc = await prisma.ambulanceLocation.create({
    data: {
      ambulanceId: params.ambulanceId,
      requestId: activeTrip?.requestId || null,
      lat: params.lat,
      lng: params.lng,
      accuracyM: params.accuracyM ?? 10,
      speedKmph: params.speedKmph ?? null,
      headingDeg: params.headingDeg ?? null,
      source: params.source || 'OPERATOR_GPS',
      trackingActive: Boolean(activeTrip),
    },
  });

  if (activeTrip?.request && activeTrip.request.lat != null && activeTrip.request.lng != null) {
    const destLat = activeTrip.stage === 'PATIENT_TRANSPORT' ? undefined : activeTrip.request.lat;
    const destLng = activeTrip.stage === 'PATIENT_TRANSPORT' ? undefined : activeTrip.request.lng;
    if (destLat != null && destLng != null) {
      const eta = await calculateEtaMinutes(params.lat, params.lng, destLat, destLng);
      await prisma.emergencyRequest.update({
        where: { id: activeTrip.request.id },
        data: { etaMinutes: eta.etaMinutes, etaSource: eta.etaSource, distanceKm: eta.distanceKm },
      });
    }
    await syncEmergencyDoc('ambulanceLocations', params.ambulanceId, {
      ambulanceId: params.ambulanceId,
      requestId: activeTrip.requestId,
      lat: params.lat,
      lng: params.lng,
      accuracyM: params.accuracyM ?? 10,
      source: params.source || 'OPERATOR_GPS',
      trackingActive: true,
      authorizedPatientUid: activeTrip.request.userId || null,
    });
    publishEmergencyEvent(activeTrip.request.sosRef, 'GPS_UPDATE', {
      ambulanceId: params.ambulanceId,
      lat: params.lat,
      lng: params.lng,
      accuracyM: params.accuracyM ?? 10,
      source: params.source || 'OPERATOR_GPS',
      recordedAt: loc.recordedAt.toISOString(),
    });
  }

  return { ambulance: amb, location: loc, trackingActive: Boolean(activeTrip) };
}
