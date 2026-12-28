import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, AuthenticatedRequest, requireRole } from '../middleware/auth.js';
import {
  getSurveillanceOverview,
  PUBLIC_HEALTH_ALERT_LIFECYCLE,
  recordPublicHealthEvent,
  SURVEILLANCE_CATEGORIES,
  transitionSurveillanceSignal,
} from '../services/publicHealthSurveillanceService.js';

const router = Router();

const SURVEILLANCE_REPORT_ROLES = [
  'DOCTOR',
  'PHC_MEDICAL_OFFICER',
  'CHC_MEDICAL_OFFICER',
  'ASHA_WORKER',
  'ANM_WORKER',
  'LAB_ADMIN',
  'LAB_STAFF',
  'HOSPITAL_ADMIN',
  'PUBLIC_HEALTH_OFFICER',
  'DISTRICT_MHO',
  'DISTRICT_HEALTH_ADMIN',
  'STATE_HEALTH_ADMIN',
  'NATIONAL_HEALTH_ADMIN',
  'CENTRAL_ADMIN',
];

const PUBLIC_HEALTH_AUTHORITY_ROLES = [
  'PUBLIC_HEALTH_OFFICER',
  'DISTRICT_MHO',
  'DISTRICT_HEALTH_ADMIN',
  'STATE_HEALTH_ADMIN',
  'NATIONAL_HEALTH_ADMIN',
  'GOVT_HEALTHCARE_AUDITOR',
  'CENTRAL_ADMIN',
];

router.post('/events', authenticateToken, requireRole(SURVEILLANCE_REPORT_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await recordPublicHealthEvent(req.user!, req.body || {});
    res.status(201).json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to record public health surveillance event.');
  }
});

router.get('/trends', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stateCode = req.query.stateCode ? String(req.query.stateCode).toUpperCase() : undefined;
    const districtId = req.query.districtId ? String(req.query.districtId) : undefined;
    const category = req.query.category ? String(req.query.category) : undefined;
    const overview = await getSurveillanceOverview({ stateCode, districtId, category });
    res.json({
      success: true,
      categories: SURVEILLANCE_CATEGORIES,
      lifecycleStages: PUBLIC_HEALTH_ALERT_LIFECYCLE,
      ...overview,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to compute public health surveillance trends.');
  }
});

router.get('/signals', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const signals = await db.publicHealthSignal.findMany({ take: 150, orderBy: { createdAt: 'desc' } });
    const investigations = await db.publicHealthInvestigation.findMany({ take: 100 });
    const actions = await db.publicHealthResponseAction.findMany({ take: 100 });
    res.json({
      success: true,
      lifecycleStages: PUBLIC_HEALTH_ALERT_LIFECYCLE,
      signals,
      investigations,
      actions,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load public health signals.');
  }
});

router.post('/signals/:id/review', authenticateToken, requireRole(PUBLIC_HEALTH_AUTHORITY_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stage = String(req.body?.stage || 'UNDER_REVIEW');
    const out = await transitionSurveillanceSignal({
      user: req.user!,
      signalId: req.params.id,
      stage,
      body: req.body || {},
    });
    res.json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to review surveillance signal.');
  }
});

router.post('/signals/:id/investigate', authenticateToken, requireRole(PUBLIC_HEALTH_AUTHORITY_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const out = await transitionSurveillanceSignal({
      user: req.user!,
      signalId: req.params.id,
      stage: 'INVESTIGATION_IN_PROGRESS',
      body: req.body || {},
    });
    res.json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to initiate public health investigation.');
  }
});

router.post('/signals/:id/resolve', authenticateToken, requireRole(PUBLIC_HEALTH_AUTHORITY_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stage = ['CONFIRMED_BY_AUTHORITY', 'DISMISSED', 'CLOSED', 'MONITORING'].includes(req.body?.stage)
      ? req.body.stage
      : 'CLOSED';
    const out = await transitionSurveillanceSignal({
      user: req.user!,
      signalId: req.params.id,
      stage,
      body: req.body || {},
    });
    res.json({ success: true, ...out });
  } catch (err) {
    sendRouteError(res, err, 'Failed to resolve surveillance signal.');
  }
});

router.get('/reports', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const overview = await getSurveillanceOverview({
      stateCode: req.query.stateCode ? String(req.query.stateCode).toUpperCase() : undefined,
      districtId: req.query.districtId ? String(req.query.districtId) : undefined,
    });
    res.json({
      success: true,
      reportMetadata: {
        id: `PHR-${Date.now()}`,
        title: 'Synthetic District Public Health Surveillance Digest',
        autoTransmitToGovSystems: false,
        notice: 'Requires authorized IDSP/IHIP credentials before external submission.',
      },
      overview,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to generate public health surveillance report.');
  }
});

export default router;
