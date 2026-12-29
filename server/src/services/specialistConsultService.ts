import { db } from '../db.js';
import { AuthUser } from '../middleware/auth.js';
import { createOrDeduplicateAlert, emitOperationalEvent, recordGovAudit } from './governmentEventService.js';
import { generateNextUniqueIdInTx } from './uniqueIdService.js';

export const SPECIALIST_DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Neurology',
  'Dermatology',
  'Paediatrics',
  'Obstetrics and Gynaecology',
  'Orthopaedics',
  'Ophthalmology',
  'ENT',
  'Psychiatry',
  'Pulmonology',
  'Nephrology',
  'Endocrinology',
  'Gastroenterology',
  'Oncology',
] as const;

export const SPECIALIST_REFERRAL_STATUSES = [
  'CREATED',
  'CONSENT_PENDING',
  'SUBMITTED',
  'SPECIALIST_ASSIGNED',
  'ACCEPTED',
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'FOLLOW_UP_REQUIRED',
  'REFERRED_IN_PERSON',
  'CANCELLED',
  'UNRESOLVED',
] as const;

export function isWebRtcVideoConfigured(): boolean {
  return Boolean(process.env.AGORA_APP_ID || process.env.TWILIO_ACCOUNT_SID || process.env.TURN_SERVER_URL);
}

export function buildAiAdminReferralDraft(params: {
  specialty: string;
  chiefComplaint: string;
  notes?: string;
  language?: string;
}) {
  return {
    suggestedDepartment: params.specialty || 'General Medicine',
    administrativeSummary: `PHC referral packet organized for ${params.specialty || 'General Medicine'} review. Presenting context: ${String(params.chiefComplaint || '').slice(0, 180)}.`,
    requiresClinicianApproval: true,
    aiPolicyNotice:
      'AI prepares administrative referral organization only; referring clinician must approve department and clinical notes before transmission.',
    preferredLanguage: params.language || 'te',
  };
}

export async function createSpecialistReferral(user: AuthUser, body: Record<string, any>) {
  const nowIso = new Date().toISOString();
  const consentGranted = Boolean(body.consentGranted);
  const initialStatus = consentGranted ? (body.specialistId ? 'SUBMITTED' : 'CREATED') : 'CONSENT_PENDING';

  const referral = await db.$transaction(async (tx) => {
    const referralCode = await generateNextUniqueIdInTx(tx, 'SPECIALIST_REFERRAL');
    return tx.specialistReferral.create({
      data: {
        referralCode,
        patientUserId: String(body.patientUserId || 'seed-user-patient'),
        patientLabel: String(body.patientLabel || 'Rural Patient (Synthetic Demo)'),
        referringDoctorId: user.id,
        referringFacilityId: String(body.referringFacilityId || user.scopeFacilityId || 'fac-phc-chinakakani'),
        specialistId: body.specialistId ? String(body.specialistId) : null,
        department: String(body.department || 'Obstetrics and Gynaecology'),
        urgency: ['URGENT', 'SCHEDULED', 'IN_PERSON'].includes(String(body.urgency).toUpperCase())
          ? String(body.urgency).toUpperCase()
          : 'SCHEDULED',
        chiefComplaint: String(body.chiefComplaint || 'Specialist review requested from PHC'),
        clinicianApprovedNotes: String(body.clinicianApprovedNotes || body.chiefComplaint || ''),
        sharedRecordIdsJson: consentGranted ? JSON.stringify(body.sharedRecordIds || []) : '[]',
        consentGranted,
        consentRecordedAt: consentGranted ? nowIso : null,
        preferredLanguage: String(body.preferredLanguage || 'te'),
        stateCode: String(body.stateCode || user.scopeState || 'AP').toUpperCase(),
        districtId: String(body.districtId || user.scopeDistrict || 'dist-ap-guntur'),
        mandalId: String(body.mandalId || user.scopeMandal || 'mnd-ap-mangalagiri'),
        status: initialStatus,
        auditHistoryJson: JSON.stringify([
          { status: initialStatus, at: nowIso, by: user.id, note: consentGranted ? 'PHC referral submitted with recorded patient consent' : 'Awaiting patient consent before record sharing' },
        ]),
        isSyntheticDemo: true,
      },
    });
  });

  if (referral.urgency === 'URGENT' || initialStatus === 'SUBMITTED') {
    await createOrDeduplicateAlert({
      category: 'PENDING_SPECIALIST_REFERRAL',
      severity: referral.urgency === 'URGENT' ? 'HIGH' : 'MEDIUM',
      title: `PHC Specialist Referral (${referral.department}): ${referral.referralCode}`,
      message: `${referral.urgency} consultation referral awaiting specialist acceptance.`,
      sourceModule: 'SPECIALIST_CONSULTATION',
      facilityId: referral.referringFacilityId,
      stateCode: referral.stateCode,
      districtId: referral.districtId,
      mandalId: referral.mandalId,
      dedupKey: `SPL-REF:${referral.id}`,
    });
  }

  await emitOperationalEvent({
    sourceModule: 'SPECIALIST_CONSULTATION',
    eventType: 'SPECIALIST_REFERRAL_CREATED',
    severity: referral.urgency === 'URGENT' ? 'HIGH' : 'INFO',
    facilityId: referral.referringFacilityId,
    stateCode: referral.stateCode,
    districtId: referral.districtId,
    mandalId: referral.mandalId,
    entityType: 'SpecialistReferral',
    entityId: referral.id,
    actorUserId: user.id,
  });

  await recordGovAudit({
    userId: user.id,
    userRole: user.role,
    action: 'SPECIALIST_REFERRAL_CREATE',
    resource: 'SpecialistReferral',
    resourceId: referral.id,
    stateCode: referral.stateCode,
    districtId: referral.districtId,
    outcome: 'SUCCESS',
  });
  return referral;
}

export async function acceptOrScheduleReferral(params: {
  user: AuthUser;
  referralId: string;
  action: 'CONSENT' | 'ACCEPT' | 'SCHEDULE';
  body: Record<string, any>;
}) {
  const ref = await db.specialistReferral.findUnique({ where: { id: params.referralId } });
  if (!ref) throw Object.assign(new Error('Specialist referral not found.'), { statusCode: 404 });

  const nowIso = new Date().toISOString();
  const history = JSON.parse(ref.auditHistoryJson || '[]');

  if (params.action === 'CONSENT') {
    if (params.user.role === 'PATIENT') {
      if (ref.patientUserId && ref.patientUserId !== params.user.id) {
        throw Object.assign(new Error('Forbidden: Patients can only consent for their own referrals.'), { statusCode: 403 });
      }
    } else if (!['CENTRAL_ADMIN', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'DOCTOR', 'ASHA_WORKER', 'ANM_WORKER'].includes(params.user.role)) {
      throw Object.assign(new Error('Forbidden: Role not permitted to record referral consent.'), { statusCode: 403 });
    }
    history.push({ status: 'SUBMITTED', at: nowIso, by: params.user.id, note: 'Patient consent recorded for clinical record sharing.' });
    const updated = await db.specialistReferral.update({
      where: { id: ref.id },
      data: {
        consentGranted: true,
        consentRecordedAt: nowIso,
        sharedRecordIdsJson: JSON.stringify(params.body.sharedRecordIds || []),
        status: 'SUBMITTED',
        auditHistoryJson: JSON.stringify(history),
      },
    });
    return { referral: updated };
  }

  if (!ref.consentGranted) {
    throw Object.assign(new Error('Patient consent must be recorded before specialist acceptance or clinical record sharing.'), {
      statusCode: 403,
    });
  }

  if (params.action === 'ACCEPT') {
    const specId = String(params.body.specialistId || ref.specialistId || params.user.id);
    history.push({ status: 'ACCEPTED', at: nowIso, by: params.user.id, note: `Accepted by specialist ${specId}` });
    const updated = await db.specialistReferral.update({
      where: { id: ref.id },
      data: { specialistId: specId, status: 'ACCEPTED', auditHistoryJson: JSON.stringify(history) },
    });
    return { referral: updated };
  }

  // SCHEDULE -> create remoteConsultation + reuse telemedicineSession
  const scheduledSlot = String(params.body.scheduledAt || new Date(Date.now() + 2 * 3600_000).toISOString());
  const requestedChannel = String(params.body.channelMode || (isWebRtcVideoConfigured() ? 'WEBRTC_VIDEO' : 'LOW_BANDWIDTH_AUDIO'));
  const effectiveChannel = requestedChannel === 'WEBRTC_VIDEO' && !isWebRtcVideoConfigured() ? 'LOW_BANDWIDTH_AUDIO' : requestedChannel;

  history.push({ status: 'SCHEDULED', at: nowIso, by: params.user.id, note: `Scheduled via ${effectiveChannel} at ${scheduledSlot}` });

  const updated = await db.specialistReferral.update({
    where: { id: ref.id },
    data: { status: 'SCHEDULED', auditHistoryJson: JSON.stringify(history) },
  });

  const session = await db.remoteConsultation.create({
    data: {
      referralId: ref.id,
      referralCode: ref.referralCode,
      specialistId: ref.specialistId || params.user.id,
      patientUserId: ref.patientUserId,
      referringFacilityId: ref.referringFacilityId,
      scheduledAt: scheduledSlot,
      channelMode: effectiveChannel,
      webrtcSignalingReady: isWebRtcVideoConfigured(),
      turnServerConfigured: Boolean(process.env.TURN_SERVER_URL),
      lowBandwidthFallbackActive: !isWebRtcVideoConfigured(),
      waitingRoomStatus: 'OPEN',
      status: 'SCHEDULED',
      stateCode: ref.stateCode,
      districtId: ref.districtId,
      isSyntheticDemo: true,
    },
  });

  await emitOperationalEvent({
    sourceModule: 'SPECIALIST_CONSULTATION',
    eventType: 'REMOTE_CONSULTATION_SCHEDULED',
    severity: 'INFO',
    facilityId: ref.referringFacilityId,
    stateCode: ref.stateCode,
    districtId: ref.districtId,
    entityType: 'RemoteConsultation',
    entityId: session.id,
    actorUserId: params.user.id,
  });

  return { referral: updated, consultation: session };
}

export async function completeRemoteConsultation(
  user: AuthUser,
  consultationId: string,
  body: Record<string, any>
) {
  const consult = await db.remoteConsultation.findUnique({ where: { id: consultationId } });
  if (!consult) throw Object.assign(new Error('Remote consultation not found.'), { statusCode: 404 });

  const nowIso = new Date().toISOString();
  const nextStatus = body.followUpRequired ? 'FOLLOW_UP_REQUIRED' : body.referInPerson ? 'REFERRED_IN_PERSON' : 'COMPLETED';

  const updatedConsult = await db.remoteConsultation.update({
    where: { id: consult.id },
    data: {
      status: 'COMPLETED',
      waitingRoomStatus: 'CLOSED',
      recommendations: String(body.recommendations || 'Clinical advice shared back with referring PHC Medical Officer.'),
      prescriptionId: body.prescriptionId || null,
      completedAt: nowIso,
    },
  });

  if (consult.referralId) {
    const ref = await db.specialistReferral.findUnique({ where: { id: consult.referralId } });
    if (ref) {
      const history = JSON.parse(ref.auditHistoryJson || '[]');
      history.push({ status: nextStatus, at: nowIso, by: user.id, note: updatedConsult.recommendations });
      await db.specialistReferral.update({
        where: { id: ref.id },
        data: { status: nextStatus, auditHistoryJson: JSON.stringify(history) },
      });
    }
  }

  let followUp = null;
  if (body.followUpDate) {
    followUp = await db.specialistFollowUp.create({
      data: {
        consultationId: consult.id,
        referralId: consult.referralId,
        patientUserId: consult.patientUserId,
        referringFacilityId: consult.referringFacilityId,
        followUpDate: String(body.followUpDate),
        instructions: String(body.followUpInstructions || updatedConsult.recommendations),
        status: 'PENDING',
        isSyntheticDemo: true,
      },
    });
  }

  await emitOperationalEvent({
    sourceModule: 'SPECIALIST_CONSULTATION',
    eventType: 'REMOTE_CONSULTATION_COMPLETED',
    severity: 'INFO',
    facilityId: consult.referringFacilityId,
    stateCode: consult.stateCode,
    districtId: consult.districtId,
    entityType: 'RemoteConsultation',
    entityId: consult.id,
    actorUserId: user.id,
  });

  return { consultation: updatedConsult, followUp, finalReferralStatus: nextStatus };
}
