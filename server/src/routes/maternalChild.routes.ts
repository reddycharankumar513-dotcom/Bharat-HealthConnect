import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, AuthenticatedRequest, hasJurisdictionAccess, requireRole } from '../middleware/auth.js';
import {
  canAccessMaternalOrChildRecord,
  getMaternalGovernmentSummary,
  recordAntenatalVisit,
  recordChildGrowthAndImmunization,
  recordDeliveryAndNewborn,
  registerMaternalProfile,
} from '../services/maternalChildService.js';
import { createSpecialistReferral } from '../services/specialistConsultService.js';
import { generateNextUniqueIdInTx } from '../services/uniqueIdService.js';

export const maternalRouter = Router();
export const childrenRouter = Router();

const GOV_STATS_ROLES = [
  'CENTRAL_ADMIN',
  'NATIONAL_HEALTH_ADMIN',
  'STATE_HEALTH_ADMIN',
  'DISTRICT_MHO',
  'DISTRICT_HEALTH_ADMIN',
  'MANDAL_HEALTH_OFFICER',
  'PUBLIC_HEALTH_OFFICER',
  'PHC_MEDICAL_OFFICER',
  'CHC_MEDICAL_OFFICER',
  'GOVT_HEALTHCARE_AUDITOR',
];

const CARE_TEAM_ROLES = [
  'PATIENT',
  'ASHA_WORKER',
  'ANM_WORKER',
  'PHC_MEDICAL_OFFICER',
  'CHC_MEDICAL_OFFICER',
  'DOCTOR',
  'NURSE',
  'CENTRAL_ADMIN',
];

// Privacy-preserving government maternal & child overview
maternalRouter.get('/govt-summary', authenticateToken, requireRole(GOV_STATS_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stateCode = req.query.stateCode ? String(req.query.stateCode).toUpperCase() : req.user!.scopeState || undefined;
    const districtId = req.query.districtId ? String(req.query.districtId) : req.user!.scopeDistrict || undefined;
    const summary = await getMaternalGovernmentSummary({ stateCode, districtId });
    res.json({ success: true, summary });
  } catch (err) {
    sendRouteError(res, err, 'Failed to aggregate maternal & child statistics.');
  }
});

// List maternal & child caseload for care team / guardian (blocks oversight gov roles from bulk PHI list)
maternalRouter.get('/', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const [profiles, pregnancies, followUps, children, immunizations] = await Promise.all([
      db.maternalProfile.findMany({ take: 200 }),
      db.pregnancyRecord.findMany({ take: 200 }),
      db.maternalFollowUp.findMany({ take: 250 }),
      db.childProfile.findMany({ take: 200 }),
      db.immunizationRecord.findMany({ take: 300 }),
    ]);

    const visibleProfiles = profiles.filter((p: any) => canAccessMaternalOrChildRecord(req.user!, p));
    const visibleProfileIds = new Set(visibleProfiles.map((p: any) => p.id));
    const visibleChildren = children.filter((c: any) => canAccessMaternalOrChildRecord(req.user!, { ...c, patientUserId: c.guardianUserId }));
    const visibleChildIds = new Set(visibleChildren.map((c: any) => c.id));

    res.json({
      success: true,
      maternalProfiles: visibleProfiles,
      pregnancies: pregnancies.filter((p: any) => visibleProfileIds.has(p.maternalProfileId)),
      followUps: followUps.filter((f: any) => visibleProfileIds.has(f.maternalProfileId)),
      children: visibleChildren,
      immunizations: immunizations.filter((i: any) => visibleChildIds.has(i.childProfileId)),
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load maternal and child caseload.');
  }
});

maternalRouter.post('/register', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.body?.motherName) {
      res.status(400).json({ success: false, message: 'motherName is required.' });
      return;
    }
    const created = await registerMaternalProfile(req.user!, req.body);
    res.status(201).json({ success: true, ...created });
  } catch (err) {
    sendRouteError(res, err, 'Failed to register maternal healthcare profile.');
  }
});

maternalRouter.get('/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const profile = await db.maternalProfile.findUnique({ where: { id: req.params.id } });
    if (!profile) {
      res.status(404).json({ success: false, message: 'Maternal profile not found.' });
      return;
    }
    if (!canAccessMaternalOrChildRecord(req.user!, profile)) {
      res.status(403).json({
        success: false,
        code: 'MATERNAL_PHI_ACCESS_DENIED',
        message: 'Access denied: Only authorized care team members or the consented beneficiary may view individual maternal records.',
      });
      return;
    }

    const [pregnancies, visits, followUps, deliveries, postnatalVisits, children] = await Promise.all([
      db.pregnancyRecord.findMany({ where: { maternalProfileId: profile.id } }),
      db.antenatalVisit.findMany({ where: { maternalProfileId: profile.id }, orderBy: { createdAt: 'desc' } }),
      db.maternalFollowUp.findMany({ where: { maternalProfileId: profile.id } }),
      db.deliveryRecord.findMany({ where: { maternalProfileId: profile.id } }),
      db.postnatalVisit.findMany({ where: { maternalProfileId: profile.id } }),
      db.childProfile.findMany({ where: { maternalProfileId: profile.id } }),
    ]);

    res.json({ success: true, profile, pregnancies, visits, followUps, deliveries, postnatalVisits, children });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load maternal record.');
  }
});

maternalRouter.post('/:id/visits', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await recordAntenatalVisit(req.user!, req.params.id, req.body || {});
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    sendRouteError(res, err, 'Failed to record antenatal visit.');
  }
});

maternalRouter.post('/:id/referrals', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const profile = await db.maternalProfile.findUnique({ where: { id: req.params.id } });
    if (!profile) {
      res.status(404).json({ success: false, message: 'Maternal profile not found.' });
      return;
    }
    const referral = await createSpecialistReferral(req.user!, {
      patientUserId: profile.patientUserId,
      patientLabel: `${profile.motherName} (${profile.maternalCode})`,
      referringFacilityId: profile.phcId,
      department: req.body?.department || 'Obstetrics and Gynaecology',
      urgency: req.body?.urgency || 'URGENT',
      chiefComplaint: req.body?.reason || 'Clinician-approved high-risk maternal specialist referral',
      consentGranted: req.body?.consentGranted !== false,
      stateCode: profile.stateCode,
      districtId: profile.districtId,
      mandalId: profile.mandalId,
    });
    res.status(201).json({ success: true, referral });
  } catch (err) {
    sendRouteError(res, err, 'Failed to create maternal referral.');
  }
});

maternalRouter.post('/:id/delivery', authenticateToken, requireRole(['DOCTOR', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'NURSE', 'ANM_WORKER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await recordDeliveryAndNewborn(req.user!, req.params.id, req.body || {});
    res.status(201).json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to record delivery and newborn registration.');
  }
});

maternalRouter.post('/:id/follow-up', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const profile = await db.maternalProfile.findUnique({ where: { id: req.params.id } });
    if (!profile) {
      res.status(404).json({ success: false, message: 'Maternal profile not found.' });
      return;
    }
    const pnc = await db.postnatalVisit.create({
      data: {
        maternalProfileId: profile.id,
        childProfileId: req.body?.childProfileId || null,
        visitDayTag: String(req.body?.visitDayTag || 'PNC_FOLLOWUP'),
        scheduledDate: String(req.body?.scheduledDate || new Date().toISOString().split('T')[0]),
        breastfeedingCounselling: req.body?.breastfeedingCounselling !== false,
        mentalHealthScreeningStatus: String(req.body?.mentalHealthScreeningStatus || 'PENDING_CLINICIAN_REVIEW'),
        assignedWorkerId: profile.assignedAshaUserId,
        status: String(req.body?.status || 'COMPLETED'),
        notes: String(req.body?.notes || 'Postnatal recovery and newborn check completed.'),
        isSyntheticDemo: true,
      },
    });
    res.status(201).json({ success: true, postnatalVisit: pnc });
  } catch (err) {
    sendRouteError(res, err, 'Failed to record maternal follow-up.');
  }
});

// Child routes
childrenRouter.post('/register', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const child = await db.$transaction(async (tx) => {
      const childCode = await generateNextUniqueIdInTx(tx, 'CHILD');
      return tx.childProfile.create({
        data: {
          childCode,
          maternalProfileId: req.body?.maternalProfileId || null,
          guardianUserId: req.body?.guardianUserId || req.user!.id,
          childName: String(req.body?.childName || 'Child Beneficiary (Demo)'),
          dateOfBirth: String(req.body?.dateOfBirth || new Date().toISOString().split('T')[0]),
          gender: String(req.body?.gender || 'F'),
          birthWeightKg: Number(req.body?.birthWeightKg || 3.0),
          phcId: String(req.body?.phcId || req.user!.scopeFacilityId || 'fac-phc-chinakakani'),
          assignedAshaUserId: req.body?.assignedAshaUserId || 'seed-user-asha-chinakakani',
          stateCode: String(req.body?.stateCode || 'AP').toUpperCase(),
          districtId: String(req.body?.districtId || 'dist-ap-guntur'),
          mandalId: String(req.body?.mandalId || 'mnd-ap-mangalagiri'),
          villageName: String(req.body?.villageName || 'Chinakakani'),
          guardianConsentGranted: req.body?.guardianConsentGranted !== false,
          status: 'ACTIVE',
          isSyntheticDemo: true,
        },
      });
    });
    res.status(201).json({ success: true, child });
  } catch (err) {
    sendRouteError(res, err, 'Failed to register child profile.');
  }
});

childrenRouter.get('/:id/growth', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const child = await db.childProfile.findUnique({ where: { id: req.params.id } });
    if (!child) {
      res.status(404).json({ success: false, message: 'Child profile not found.' });
      return;
    }
    if (!canAccessMaternalOrChildRecord(req.user!, { ...child, patientUserId: child.guardianUserId })) {
      res.status(403).json({ success: false, message: 'Guardian authorization or care-team access required.' });
      return;
    }
    const [growthRecords, immunizations] = await Promise.all([
      db.childGrowthRecord.findMany({ where: { childProfileId: child.id }, orderBy: { createdAt: 'desc' } }),
      db.immunizationRecord.findMany({ where: { childProfileId: child.id }, orderBy: { dueDate: 'asc' } }),
    ]);
    res.json({ success: true, child, growthRecords, immunizations });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch child growth and immunization records.');
  }
});

childrenRouter.post('/:id/growth', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await recordChildGrowthAndImmunization({
      user: req.user!,
      childId: req.params.id,
      mode: 'GROWTH',
      body: req.body || {},
    });
    res.status(201).json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to log child growth measurement.');
  }
});

childrenRouter.post('/:id/immunizations', authenticateToken, requireRole(CARE_TEAM_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await recordChildGrowthAndImmunization({
      user: req.user!,
      childId: req.params.id,
      mode: 'IMMUNIZATION',
      body: req.body || {},
    });
    res.status(201).json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to record child immunization.');
  }
});
