import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, AuthenticatedRequest, requireRole } from '../middleware/auth.js';
import {
  acceptOrScheduleReferral,
  buildAiAdminReferralDraft,
  completeRemoteConsultation,
  createSpecialistReferral,
  isWebRtcVideoConfigured,
  SPECIALIST_DEPARTMENTS,
} from '../services/specialistConsultService.js';

export const specialistsRouter = Router();
export const specialistReferralsRouter = Router();
export const remoteConsultationsRouter = Router();

const REFERRAL_STAFF_ROLES = [
  'DOCTOR',
  'PHC_MEDICAL_OFFICER',
  'CHC_MEDICAL_OFFICER',
  'ASHA_WORKER',
  'ANM_WORKER',
  'NURSE',
  'HOSPITAL_ADMIN',
  'DISTRICT_MHO',
  'STATE_HEALTH_ADMIN',
  'NATIONAL_HEALTH_ADMIN',
  'CENTRAL_ADMIN',
];

specialistsRouter.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const dept = req.query.department ? String(req.query.department) : undefined;
    const [specialists, referrals, consultations] = await Promise.all([
      db.specialistProfile.findMany({ take: 150 }),
      db.specialistReferral.findMany({ take: 200, orderBy: { createdAt: 'desc' } }),
      db.remoteConsultation.findMany({ take: 200, orderBy: { createdAt: 'desc' } }),
    ]);

    const verifiedOnly = specialists.filter(
      (s: any) => s.verificationStatus === 'VERIFIED_SYNTHETIC_DEMO' && (!dept || s.specialty === dept)
    );

    const completed = consultations.filter((c: any) => c.status === 'COMPLETED').length;
    res.json({
      success: true,
      departments: SPECIALIST_DEPARTMENTS,
      videoProviderConfigured: isWebRtcVideoConfigured(),
      eSanjeevaniAdapterStatus: 'AUTHORIZATION_PENDING',
      specialists: verifiedOnly,
      monitoringSummary: {
        verifiedSpecialistsCount: verifiedOnly.length,
        pendingReferralsCount: referrals.filter((r: any) => ['CREATED', 'CONSENT_PENDING', 'SUBMITTED', 'SPECIALIST_ASSIGNED'].includes(r.status)).length,
        acceptedReferralsCount: referrals.filter((r: any) => ['ACCEPTED', 'SCHEDULED', 'IN_PROGRESS'].includes(r.status)).length,
        completedConsultationsCount: completed,
        completionRatePct: referrals.length > 0 ? Math.round((completed / referrals.length) * 100) : 0,
      },
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load specialist registry.');
  }
});

specialistsRouter.get('/:id/availability', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const specialist = await db.specialistProfile.findUnique({ where: { id: req.params.id } });
    if (!specialist) {
      res.status(404).json({ success: false, message: 'Specialist not found.' });
      return;
    }
    const slots = await db.specialistAvailability.findMany({ where: { specialistId: specialist.id } });
    res.json({ success: true, specialist, slots, videoProviderConfigured: isWebRtcVideoConfigured() });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch specialist availability.');
  }
});

specialistReferralsRouter.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rows = await db.specialistReferral.findMany({ take: 200, orderBy: { createdAt: 'desc' } });
    const filtered = req.user!.role === 'PATIENT' ? rows.filter((r: any) => r.patientUserId === req.user!.id) : rows;
    res.json({ success: true, referrals: filtered });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch specialist referrals.');
  }
});

specialistReferralsRouter.post('/', authenticateToken, requireRole(REFERRAL_STAFF_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const referral = await createSpecialistReferral(req.user!, req.body || {});
    res.status(201).json({ success: true, referral });
  } catch (err) {
    sendRouteError(res, err, 'Failed to create specialist referral.');
  }
});

specialistReferralsRouter.post('/ai-summary', authenticateToken, requireRole(REFERRAL_STAFF_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const draft = buildAiAdminReferralDraft({
      specialty: req.body?.department || 'General Medicine',
      chiefComplaint: req.body?.chiefComplaint || '',
      notes: req.body?.notes,
      language: req.body?.language,
    });
    res.json({ success: true, draft });
  } catch (err) {
    sendRouteError(res, err, 'Failed to prepare referral summary.');
  }
});

specialistReferralsRouter.post('/:id/consent', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await acceptOrScheduleReferral({
      user: req.user!,
      referralId: req.params.id,
      action: 'CONSENT',
      body: req.body || {},
    });
    res.json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to record patient consent for specialist referral.');
  }
});

specialistReferralsRouter.post('/:id/accept', authenticateToken, requireRole(['DOCTOR', 'CHC_MEDICAL_OFFICER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await acceptOrScheduleReferral({
      user: req.user!,
      referralId: req.params.id,
      action: 'ACCEPT',
      body: req.body || {},
    });
    res.json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to accept specialist referral.');
  }
});

specialistReferralsRouter.post('/:id/schedule', authenticateToken, requireRole([...REFERRAL_STAFF_ROLES]), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await acceptOrScheduleReferral({
      user: req.user!,
      referralId: req.params.id,
      action: 'SCHEDULE',
      body: req.body || {},
    });
    res.json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to schedule remote specialist consultation.');
  }
});

remoteConsultationsRouter.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rows = await db.remoteConsultation.findMany({ take: 200, orderBy: { createdAt: 'desc' } });
    const filtered = req.user!.role === 'PATIENT' ? rows.filter((c: any) => c.patientUserId === req.user!.id) : rows;
    res.json({ success: true, videoProviderConfigured: isWebRtcVideoConfigured(), consultations: filtered });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load remote consultations.');
  }
});

remoteConsultationsRouter.post('/', authenticateToken, requireRole([...REFERRAL_STAFF_ROLES]), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.body?.referralId) {
      res.status(400).json({ success: false, message: 'referralId is required.' });
      return;
    }
    const out = await acceptOrScheduleReferral({
      user: req.user!,
      referralId: String(req.body.referralId),
      action: 'SCHEDULE',
      body: req.body,
    });
    res.status(201).json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to start remote consultation.');
  }
});

remoteConsultationsRouter.post('/:id/complete', authenticateToken, requireRole(['DOCTOR', 'CHC_MEDICAL_OFFICER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await completeRemoteConsultation(req.user!, req.params.id, req.body || {});
    res.json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to complete remote consultation.');
  }
});
