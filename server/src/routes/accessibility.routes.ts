import { Router, Response } from 'express';
import PDFDocument from 'pdfkit';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, AuthenticatedRequest, requireRole } from '../middleware/auth.js';
import { runAccessibilityAnalysis } from '../services/accessibilityIntelligenceService.js';

const router = Router();

const GIS_GOV_ROLES = [
  'CENTRAL_ADMIN',
  'NATIONAL_HEALTH_ADMIN',
  'STATE_HEALTH_ADMIN',
  'DISTRICT_MHO',
  'DISTRICT_HEALTH_ADMIN',
  'MANDAL_HEALTH_OFFICER',
  'PHC_MEDICAL_OFFICER',
  'CHC_MEDICAL_OFFICER',
  'PUBLIC_HEALTH_OFFICER',
  'GOVT_HEALTHCARE_AUDITOR',
  'ASHA_WORKER',
  'ANM_WORKER',
];

router.get('/facilities', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stateCode = req.query.stateCode ? String(req.query.stateCode).toUpperCase() : undefined;
    const districtId = req.query.districtId ? String(req.query.districtId) : undefined;

    const [facilities, mobileUnits, villages, catchments] = await Promise.all([
      db.healthcareFacility.findMany({ take: 250 }),
      db.mobileMedicalUnit.findMany({ take: 100 }),
      db.villageRecord.findMany({ take: 250 }),
      db.facilityCatchment.findMany({ take: 250 }),
    ]);

    res.json({
      success: true,
      datasetProvenance: {
        source: 'Bharat HealthConnect Synthetic Pilot GIS Registry (AP Guntur Pilot District)',
        verificationStatus: 'SYNTHETIC_PILOT_DATASET',
        noIndividualPatientHomesDisplayed: true,
      },
      facilities: facilities.filter((f: any) => (!stateCode || f.stateCode === stateCode) && (!districtId || f.districtId === districtId)),
      mobileUnits: mobileUnits.filter((m: any) => (!stateCode || m.stateCode === stateCode) && (!districtId || m.districtId === districtId)),
      villages: villages.filter((v: any) => (!stateCode || v.stateCode === stateCode) && (!districtId || v.districtId === districtId)),
      catchments,
    });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load GIS facility registry.');
  }
});

router.get('/regions/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const analysis = await runAccessibilityAnalysis(req.user!);
    const matched = analysis.villages.filter(
      (v: any) => v.villageId === req.params.id || v.mandalId === req.params.id || v.districtId === req.params.id || v.stateCode === req.params.id.toUpperCase()
    );
    res.json({ success: true, regionId: req.params.id, assessments: matched });
  } catch (err) {
    sendRouteError(res, err, 'Failed to evaluate region accessibility.');
  }
});

router.get('/coverage', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stateCode = req.query.stateCode ? String(req.query.stateCode).toUpperCase() : req.user!.scopeState || undefined;
    const districtId = req.query.districtId ? String(req.query.districtId) : req.user!.scopeDistrict || undefined;
    const analysis = await runAccessibilityAnalysis(req.user!, { stateCode, districtId });
    res.json({ success: true, ...analysis });
  } catch (err) {
    sendRouteError(res, err, 'Failed to compute healthcare accessibility coverage.');
  }
});

router.get('/underserved-regions', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stateCode = req.query.stateCode ? String(req.query.stateCode).toUpperCase() : undefined;
    const districtId = req.query.districtId ? String(req.query.districtId) : undefined;
    const analysis = await runAccessibilityAnalysis(req.user!, { stateCode, districtId });
    const underserved = analysis.villages.filter((v: any) => v.isUnderserved || !v.isComplete);
    res.json({ success: true, underservedCount: underserved.length, underserved });
  } catch (err) {
    sendRouteError(res, err, 'Failed to query underserved regions.');
  }
});

router.post('/analysis', authenticateToken, requireRole(GIS_GOV_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const analysis = await runAccessibilityAnalysis(req.user!, {
      stateCode: req.body?.stateCode,
      districtId: req.body?.districtId,
      weights: req.body?.weights,
      maxTravelMinutesThreshold: req.body?.maxTravelMinutesThreshold,
    });
    res.json({ success: true, ...analysis });
  } catch (err) {
    sendRouteError(res, err, 'Failed to execute configurable GIS accessibility analysis.');
  }
});

router.get('/recommendations', authenticateToken, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const recommendations = await db.resourceAllocationRecommendation.findMany({ take: 100 });
    res.json({ success: true, recommendations });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load resource allocation recommendations.');
  }
});

router.patch('/recommendations/:id/review', authenticateToken, requireRole(GIS_GOV_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const status = ['APPROVED_FOR_PLANNING', 'DEFERRED', 'REJECTED'].includes(req.body?.reviewStatus)
      ? req.body.reviewStatus
      : 'APPROVED_FOR_PLANNING';
    const updated = await db.resourceAllocationRecommendation.update({
      where: { id: req.params.id },
      data: {
        reviewStatus: status,
        reviewedByUserId: req.user!.id,
        reviewNotes: String(req.body?.reviewNotes || 'Reviewed by public health authority.'),
      },
    });
    res.json({ success: true, recommendation: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to update recommendation review.');
  }
});

router.get('/export', authenticateToken, requireRole(GIS_GOV_ROLES), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    const analysis = await runAccessibilityAnalysis(req.user!, {
      stateCode: req.query.stateCode ? String(req.query.stateCode).toUpperCase() : undefined,
      districtId: req.query.districtId ? String(req.query.districtId) : undefined,
    });

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="bhc-accessibility-report.pdf"');
      const doc = new PDFDocument({ margin: 40 });
      doc.pipe(res);
      doc.fontSize(16).text('Bharat HealthConnect — Healthcare Accessibility Intelligence Report');
      doc.moveDown(0.5);
      doc.fontSize(10).text(`Notice: Synthetic pilot GIS dataset. Generated ${analysis.generatedAt}`);
      doc.moveDown();
      for (const v of analysis.villages) {
        doc.text(
          `${v.villageName} | Pop: ${v.estimatedPopulation ?? 'N/A'} | Index: ${v.overallIndex ?? 'INCOMPLETE'}/100 | Road ETA: ${v.distanceMetrics?.estimatedRoadTravelMinutes ?? 'N/A'}m | Gaps: ${(v.gaps || []).join(', ') || 'None'}`
        );
      }
      doc.end();
      return;
    }

    const header = 'Village,DistrictId,Population,AccessibilityIndex,StraightKm,RoadKm,TravelMinutes,IsUnderserved,Gaps,Notice';
    const rows = analysis.villages.map((v: any) =>
      [
        `"${v.villageName}"`,
        v.districtId,
        v.estimatedPopulation ?? '',
        v.overallIndex ?? 'INCOMPLETE',
        v.distanceMetrics?.straightLineKm ?? '',
        v.distanceMetrics?.estimatedRoadKm ?? '',
        v.distanceMetrics?.estimatedRoadTravelMinutes ?? '',
        v.isUnderserved ? 'YES' : 'NO',
        `"${(v.gaps || []).join(';')}"`,
        '"Synthetic Pilot Dataset"',
      ].join(',')
    );
    const csvContent = `${format === 'excel' ? '\uFEFF' : ''}${header}\n${rows.join('\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bhc-accessibility-${format === 'excel' ? 'excel.csv' : 'report.csv'}"`);
    res.send(csvContent);
  } catch (err) {
    sendRouteError(res, err, 'Failed to export accessibility report.');
  }
});

export default router;
