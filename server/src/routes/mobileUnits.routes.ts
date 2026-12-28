import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, AuthenticatedRequest, requireRole } from '../middleware/auth.js';
import {
  getMobileUnitsGovSummary,
  planMobileUnitRoute,
  recordCampVisitAndDispense,
  registerMobileUnit,
  scheduleVillageMedicalCamp,
} from '../services/mobileUnitService.js';

export const mobileUnitsRouter = Router();
export const medicalCampsRouter = Router();

const MMU_ADMIN_ROLES = [
  'CENTRAL_ADMIN',
  'NATIONAL_HEALTH_ADMIN',
  'STATE_HEALTH_ADMIN',
  'DISTRICT_MHO',
  'DISTRICT_HEALTH_ADMIN',
  'MANDAL_HEALTH_OFFICER',
  'PHC_MEDICAL_OFFICER',
  'HOSPITAL_ADMIN',
  'PUBLIC_HEALTH_OFFICER',
];

const MMU_FIELD_ROLES = [...MMU_ADMIN_ROLES, 'DOCTOR', 'NURSE', 'PHARMACIST', 'LAB_STAFF', 'ASHA_WORKER', 'ANM_WORKER'];

mobileUnitsRouter.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stateCode = req.query.stateCode ? String(req.query.stateCode).toUpperCase() : undefined;
    const districtId = req.query.districtId ? String(req.query.districtId) : undefined;
    const [units, teams, routes, inventory, camps, summary] = await Promise.all([
      db.mobileMedicalUnit.findMany({ take: 100 }),
      db.mobileMedicalTeam.findMany({ take: 150 }),
      db.mobileClinicRoute.findMany({ take: 100, orderBy: { createdAt: 'desc' } }),
      db.mobileClinicInventory.findMany({ take: 250 }),
      db.medicalCamp.findMany({ take: 150, orderBy: { campDate: 'asc' } }),
      getMobileUnitsGovSummary({ stateCode, districtId }),
    ]);

    res.json({
      success: true,
      summary,
      units: units.filter((u: any) => (!stateCode || u.stateCode === stateCode) && (!districtId || u.districtId === districtId)),
      teams,
      routes,
      inventory,
      camps,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load mobile medical units.');
  }
});

mobileUnitsRouter.post('/', authenticateToken, requireRole(MMU_ADMIN_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const unit = await registerMobileUnit(req.user!, req.body || {});
    res.status(201).json({ success: true, unit });
  } catch (err) {
    sendRouteError(res, err, 'Failed to register mobile medical unit.');
  }
});

mobileUnitsRouter.post('/:id/schedules', authenticateToken, requireRole(MMU_ADMIN_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const schedule = await db.mobileClinicSchedule.create({
      data: {
        unitId: req.params.id,
        scheduleDate: String(req.body?.scheduleDate || new Date().toISOString().split('T')[0]),
        shiftWindow: String(req.body?.shiftWindow || '09:00-16:00'),
        mandalId: String(req.body?.mandalId || 'mnd-ap-pedakakani'),
        villagesJson: JSON.stringify(Array.isArray(req.body?.villages) ? req.body.villages : ['Koppuravuru']),
        status: 'SCHEDULED',
        isSyntheticDemo: true,
      },
    });
    res.status(201).json({ success: true, schedule });
  } catch (err) {
    sendRouteError(res, err, 'Failed to create mobile clinic schedule.');
  }
});

mobileUnitsRouter.post('/:id/routes', authenticateToken, requireRole(MMU_ADMIN_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stops = Array.isArray(req.body?.stops) ? req.body.stops : [];
    if (stops.length === 0) {
      res.status(400).json({ success: false, message: 'At least one village stop with coordinates is required.' });
      return;
    }
    const planned = await planMobileUnitRoute(req.user!, req.params.id, stops);
    res.status(201).json({ success: true, ...planned });
  } catch (err) {
    sendRouteError(res, err, 'Failed to plan mobile unit route.');
  }
});

mobileUnitsRouter.get('/:id/status', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const unit = await db.mobileMedicalUnit.findUnique({ where: { id: req.params.id } });
    if (!unit) {
      res.status(404).json({ success: false, message: 'Mobile medical unit not found.' });
      return;
    }
    const [inventory, maintenance, routes] = await Promise.all([
      db.mobileClinicInventory.findMany({ where: { unitId: unit.id } }),
      db.mobileClinicMaintenance.findMany({ where: { unitId: unit.id } }),
      db.mobileClinicRoute.findMany({ where: { unitId: unit.id }, orderBy: { createdAt: 'desc' }, take: 5 }),
    ]);
    res.json({ success: true, unit, inventory, maintenance, routes });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch mobile medical unit status.');
  }
});

mobileUnitsRouter.post('/:id/location', authenticateToken, requireRole(MMU_FIELD_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const unit = await db.mobileMedicalUnit.findUnique({ where: { id: req.params.id } });
    if (!unit) {
      res.status(404).json({ success: false, message: 'Mobile medical unit not found.' });
      return;
    }
    if (!req.body?.activeDutyShift) {
      res.status(403).json({
        success: false,
        message: 'Location tracking restricted strictly to active authorized mobile clinic working periods.',
      });
      return;
    }
    const updated = await db.mobileMedicalUnit.update({
      where: { id: unit.id },
      data: {
        currentLat: Number(req.body.lat),
        currentLng: Number(req.body.lng),
        trackingActive: true,
        operationalStatus: 'ON_CAMP',
      },
    });
    res.json({ success: true, unit: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to update mobile unit duty location.');
  }
});

medicalCampsRouter.get('/', authenticateToken, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const [camps, visits] = await Promise.all([
      db.medicalCamp.findMany({ take: 150, orderBy: { campDate: 'asc' } }),
      db.mobileClinicVisit.findMany({ take: 200, orderBy: { createdAt: 'desc' } }),
    ]);
    res.json({ success: true, camps, visits });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch medical camps.');
  }
});

medicalCampsRouter.post('/', authenticateToken, requireRole(MMU_ADMIN_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.body?.unitId) {
      res.status(400).json({ success: false, message: 'unitId is required to schedule a camp.' });
      return;
    }
    const camp = await scheduleVillageMedicalCamp(req.user!, req.body);
    res.status(201).json({ success: true, camp });
  } catch (err) {
    sendRouteError(res, err, 'Failed to schedule medical camp.');
  }
});

medicalCampsRouter.patch('/:id/status', authenticateToken, requireRole(MMU_ADMIN_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.medicalCamp.update({
      where: { id: req.params.id },
      data: {
        status: String(req.body?.status || 'RESCHEDULED'),
        ...(req.body?.campDate ? { campDate: String(req.body.campDate) } : {}),
      },
    });
    res.json({ success: true, camp: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to update medical camp status.');
  }
});

medicalCampsRouter.post('/:id/visits', authenticateToken, requireRole(MMU_FIELD_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await recordCampVisitAndDispense(req.user!, req.params.id, req.body || {});
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    sendRouteError(res, err, 'Failed to record mobile clinic camp visit.');
  }
});
