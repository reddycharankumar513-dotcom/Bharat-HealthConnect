import crypto from 'crypto';
import { db, FirestoreDbClient } from '../db.js';

export type UniqueEntityType =
  | 'PATIENT'
  | 'APPOINTMENT'
  | 'CONSULTATION'
  | 'PRESCRIPTION'
  | 'LAB_REQUEST'
  | 'SAMPLE'
  | 'DIAGNOSTIC_REPORT'
  | 'DISPENSING'
  | 'MATERNAL'
  | 'CHILD'
  | 'MOBILE_UNIT'
  | 'MEDICAL_CAMP'
  | 'SPECIALIST_REFERRAL'
  | 'PUBLIC_HEALTH_EVENT'
  | 'SURVEILLANCE_SIGNAL';

const PREFIX_MAP: Record<UniqueEntityType, string> = {
  PATIENT: 'BHC-PAT',
  APPOINTMENT: 'BHC-APT',
  CONSULTATION: 'BHC-CON',
  PRESCRIPTION: 'BHC-RX',
  LAB_REQUEST: 'BHC-REQ',
  SAMPLE: 'BHC-SMP',
  DIAGNOSTIC_REPORT: 'BHC-LAB',
  DISPENSING: 'BHC-DSP',
  MATERNAL: 'BHC-MCH',
  CHILD: 'BHC-CHD',
  MOBILE_UNIT: 'BHC-MMU',
  MEDICAL_CAMP: 'BHC-CMP',
  SPECIALIST_REFERRAL: 'BHC-SPL',
  PUBLIC_HEALTH_EVENT: 'BHC-PHE',
  SURVEILLANCE_SIGNAL: 'BHC-SIG',
};

function formatDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Generates an immutable, monotonically increasing, concurrency-safe reference ID
 * inside an active Firestore transaction using a single counter document read+write.
 *
 * Formats:
 * - Patient: BHC-PAT-000001
 * - Appointment: BHC-APT-YYYYMMDD-000001
 * - Consultation: BHC-CON-YYYYMMDD-000001
 * - Prescription: BHC-RX-YYYYMMDD-000001
 * - Lab request: BHC-REQ-YYYYMMDD-000001
 * - Sample: BHC-SMP-YYYYMMDD-000001
 * - Diagnostic report: BHC-LAB-YYYYMMDD-000001
 * - Pharmacy dispensing: BHC-DSP-YYYYMMDD-000001
 */
export async function generateNextUniqueIdInTx(
  tx: FirestoreDbClient,
  entityType: UniqueEntityType,
  date: Date = new Date()
): Promise<string> {
  const prefix = PREFIX_MAP[entityType];
  const isDated = entityType !== 'PATIENT';
  const dateKey = isDated ? formatDateKey(date) : 'GLOBAL';
  const counterId = `${entityType}:${dateKey}`;

  const existing = await tx.sequenceCounter.findUnique({ where: { id: counterId } });
  const nextSeq = Number(existing?.seq || 0) + 1;

  if (existing) {
    await tx.sequenceCounter.update({
      where: { id: counterId },
      data: { seq: nextSeq },
    });
  } else {
    await tx.sequenceCounter.create({
      data: {
        id: counterId,
        entityType,
        dateKey,
        seq: nextSeq,
      },
    });
  }

  const padded = String(nextSeq).padStart(6, '0');
  return isDated ? `${prefix}-${dateKey}-${padded}` : `${prefix}-${padded}`;
}

/**
 * Convenience wrapper that executes atomic unique ID generation inside a transaction.
 */
export async function generateUniqueId(
  entityType: UniqueEntityType,
  date: Date = new Date()
): Promise<string> {
  return db.$transaction((tx) => generateNextUniqueIdInTx(tx, entityType, date));
}

/**
 * Generates an opaque, zero-PHI verification token for QR codes.
 */
export function generateOpaqueVerificationToken(prefix = 'BHC-VRF'): string {
  return `${prefix}-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
}

/**
 * Looks up an idempotency record inside an active transaction so retried requests
 * return the original created resource without duplicating IDs or documents.
 */
export async function findIdempotencyRecordInTx(
  tx: FirestoreDbClient,
  scope: string,
  idempotencyKey?: string | null
): Promise<Record<string, any> | null> {
  const cleanKey = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : '';
  if (!cleanKey) return null;
  const docId = `${scope}:${cleanKey}`.replace(/[^a-zA-Z0-9:_-]/g, '_').slice(0, 140);
  return tx.idempotencyRecord.findUnique({ where: { id: docId } });
}

export async function saveIdempotencyRecordInTx(
  tx: FirestoreDbClient,
  params: {
    scope: string;
    idempotencyKey?: string | null;
    resourceId: string;
    referenceNumber: string;
    responsePayload: Record<string, any>;
  }
): Promise<void> {
  const cleanKey = typeof params.idempotencyKey === 'string' ? params.idempotencyKey.trim() : '';
  if (!cleanKey) return;
  const docId = `${params.scope}:${cleanKey}`.replace(/[^a-zA-Z0-9:_-]/g, '_').slice(0, 140);
  await tx.idempotencyRecord.create({
    data: {
      id: docId,
      scope: params.scope,
      key: cleanKey,
      resourceId: params.resourceId,
      referenceNumber: params.referenceNumber,
      responseJson: JSON.stringify(params.responsePayload),
    },
  });
}

/**
 * Idempotently backfills missing standardized reference numbers on existing records
 * without deleting, overwriting valid existing numbers, or duplicating records.
 */
export async function backfillMissingReferenceNumbers(): Promise<{
  patientsUpdated: number;
  appointmentsUpdated: number;
  consultationsUpdated: number;
  prescriptionsUpdated: number;
  labRequestsUpdated: number;
  samplesUpdated: number;
  reportsUpdated: number;
}> {
  const counts = {
    patientsUpdated: 0,
    appointmentsUpdated: 0,
    consultationsUpdated: 0,
    prescriptionsUpdated: 0,
    labRequestsUpdated: 0,
    samplesUpdated: 0,
    reportsUpdated: 0,
  };

  await db.$transaction(async (tx) => {
    const patients = await tx.patientProfile.findMany({ orderBy: { createdAt: 'asc' } });
    for (const p of patients) {
      if (!p.patientCode || !/^BHC-PAT-\d{6}$/.test(String(p.patientCode))) {
        const code = await generateNextUniqueIdInTx(tx, 'PATIENT');
        await tx.patientProfile.update({ where: { id: p.id }, data: { patientCode: code } });
        counts.patientsUpdated++;
      }
    }

    const appointments = await tx.appointment.findMany({ orderBy: { createdAt: 'asc' } });
    for (const a of appointments) {
      if (!a.appointmentNumber || !/^BHC-APT-\d{8}-\d{6}$/.test(String(a.appointmentNumber))) {
        const ref = await generateNextUniqueIdInTx(tx, 'APPOINTMENT', a.createdAt ? new Date(a.createdAt) : new Date());
        await tx.appointment.update({ where: { id: a.id }, data: { appointmentNumber: ref } });
        counts.appointmentsUpdated++;
      }
    }

    const consultations = await tx.consultation.findMany({ orderBy: { createdAt: 'asc' } });
    for (const c of consultations) {
      if (!c.consultationNumber || !/^BHC-CON-\d{8}-\d{6}$/.test(String(c.consultationNumber))) {
        const ref = await generateNextUniqueIdInTx(tx, 'CONSULTATION', c.createdAt ? new Date(c.createdAt) : new Date());
        await tx.consultation.update({ where: { id: c.id }, data: { consultationNumber: ref } });
        counts.consultationsUpdated++;
      }
    }

    const prescriptions = await tx.prescription.findMany({ orderBy: { createdAt: 'asc' } });
    for (const rx of prescriptions) {
      const updates: Record<string, any> = {};
      if (!rx.prescriptionNumber || !/^BHC-RX-\d{8}-\d{6}$/.test(String(rx.prescriptionNumber))) {
        updates.prescriptionNumber = await generateNextUniqueIdInTx(
          tx,
          'PRESCRIPTION',
          rx.createdAt ? new Date(rx.createdAt) : new Date()
        );
      }
      if (!rx.verificationToken) {
        updates.verificationToken = generateOpaqueVerificationToken('BHC-VRF');
      }
      if (!rx.recordVersion) updates.recordVersion = 1;
      if (Object.keys(updates).length > 0) {
        await tx.prescription.update({ where: { id: rx.id }, data: updates });
        if (updates.prescriptionNumber) counts.prescriptionsUpdated++;
      }
    }

    const bookings = await tx.testBooking.findMany({ orderBy: { createdAt: 'asc' } });
    for (const b of bookings) {
      const updates: Record<string, any> = {};
      if (!b.bookingRef || !/^BHC-REQ-\d{8}-\d{6}$/.test(String(b.bookingRef))) {
        updates.bookingRef = await generateNextUniqueIdInTx(
          tx,
          'LAB_REQUEST',
          b.createdAt ? new Date(b.createdAt) : new Date()
        );
        counts.labRequestsUpdated++;
      }
      if (['SAMPLE_COLLECTED', 'PROCESSING', 'RESULTS_ENTERED', 'VERIFIED', 'PUBLISHED', 'AVAILABLE_TO_PATIENT', 'COMPLETED'].includes(String(b.status)) && (!b.sampleId || !/^BHC-SMP-\d{8}-\d{6}$/.test(String(b.sampleId)))) {
        updates.sampleId = await generateNextUniqueIdInTx(tx, 'SAMPLE', b.createdAt ? new Date(b.createdAt) : new Date());
        counts.samplesUpdated++;
      }
      if (Object.keys(updates).length > 0) {
        await tx.testBooking.update({ where: { id: b.id }, data: updates });
      }
    }

    const reports = await tx.diagnosticReport.findMany({ orderBy: { createdAt: 'asc' } });
    for (const rep of reports) {
      const updates: Record<string, any> = {};
      if (!rep.reportNumber || !/^BHC-LAB-\d{8}-\d{6}$/.test(String(rep.reportNumber))) {
        updates.reportNumber = await generateNextUniqueIdInTx(
          tx,
          'DIAGNOSTIC_REPORT',
          rep.createdAt ? new Date(rep.createdAt) : new Date()
        );
        counts.reportsUpdated++;
      }
      if (!rep.verificationToken) {
        updates.verificationToken = generateOpaqueVerificationToken('BHC-VRF');
      }
      if (!rep.recordVersion) updates.recordVersion = 1;
      if (Object.keys(updates).length > 0) {
        await tx.diagnosticReport.update({ where: { id: rep.id }, data: updates });
      }
    }
  });

  return counts;
}
