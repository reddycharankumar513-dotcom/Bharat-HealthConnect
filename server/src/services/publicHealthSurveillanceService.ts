import { db } from '../db.js';
import { AuthUser } from '../middleware/auth.js';
import { createOrDeduplicateAlert, emitOperationalEvent, recordGovAudit } from './governmentEventService.js';
import { generateNextUniqueIdInTx } from './uniqueIdService.js';

export const SURVEILLANCE_CATEGORIES = [
  'FEBRILE_ILLNESS',
  'DENGUE',
  'MALARIA',
  'RESPIRATORY_ILLNESS',
  'ACUTE_DIARRHOEAL',
  'WATERBORNE_ILLNESS',
  'TUBERCULOSIS',
  'VACCINE_PREVENTABLE',
  'HEAT_RELATED',
  'OTHER',
] as const;

export const CASE_CLASSIFICATIONS = [
  'LAB_CONFIRMED',
  'CLINICIAN_CONFIRMED',
  'CLINICIAN_SUSPECTED',
  'SELF_REPORTED',
] as const;

export const PUBLIC_HEALTH_ALERT_LIFECYCLE = [
  'SIGNAL_DETECTED',
  'DATA_VALIDATION_PENDING',
  'UNDER_REVIEW',
  'INVESTIGATION_REQUIRED',
  'INVESTIGATION_IN_PROGRESS',
  'CONFIRMED_BY_AUTHORITY',
  'DISMISSED',
  'ACTION_IN_PROGRESS',
  'MONITORING',
  'CLOSED',
] as const;

/**
 * Pure EWMA + CUSUM statistical detector on daily time series.
 * Requires >= 7 historical baseline points before activating anomaly flags.
 */
export function evaluateEwmaAndCusum(dailySeries: number[]): {
  sufficientBaseline: boolean;
  baselineMean: number;
  baselineStd: number;
  latestCount: number;
  ewmaValue: number;
  ewmaControlLimit: number;
  cusumValue: number;
  cusumThreshold: number;
  anomalyDetected: boolean;
  confidenceScore: number;
} {
  if (dailySeries.length < 7) {
    const latest = dailySeries[dailySeries.length - 1] || 0;
    const mean = dailySeries.length > 0 ? dailySeries.reduce((s, x) => s + x, 0) / dailySeries.length : 0;
    return {
      sufficientBaseline: false,
      baselineMean: Math.round(mean * 100) / 100,
      baselineStd: 0,
      latestCount: latest,
      ewmaValue: latest,
      ewmaControlLimit: mean,
      cusumValue: 0,
      cusumThreshold: 0,
      anomalyDetected: false,
      confidenceScore: 0,
    };
  }

  const baseline = dailySeries.slice(0, dailySeries.length - 1);
  const latestCount = dailySeries[dailySeries.length - 1];
  const mean = baseline.reduce((s, x) => s + x, 0) / baseline.length;
  const variance = baseline.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, baseline.length - 1);
  const std = Math.max(0.75, Math.sqrt(variance));

  const lambda = 0.3;
  let ewma = mean;
  let cusum = 0;
  const kAllowance = 0.5 * std;

  for (const val of dailySeries) {
    ewma = lambda * val + (1 - lambda) * ewma;
    cusum = Math.max(0, cusum + (val - mean - kAllowance));
  }

  const ewmaSigma = std * Math.sqrt(lambda / (2 - lambda));
  const ewmaControlLimit = mean + 2.5 * ewmaSigma;
  const cusumThreshold = 4.0 * std;

  const anomalyDetected = ewma > ewmaControlLimit || cusum > cusumThreshold || latestCount > mean + 2.5 * std;
  const zRatio = Math.max(0, (latestCount - mean) / std);
  const confidenceScore = Math.min(0.98, Math.round(Math.min(1, zRatio / 4) * 100) / 100);

  return {
    sufficientBaseline: true,
    baselineMean: Math.round(mean * 100) / 100,
    baselineStd: Math.round(std * 100) / 100,
    latestCount,
    ewmaValue: Math.round(ewma * 100) / 100,
    ewmaControlLimit: Math.round(ewmaControlLimit * 100) / 100,
    cusumValue: Math.round(cusum * 100) / 100,
    cusumThreshold: Math.round(cusumThreshold * 100) / 100,
    anomalyDetected,
    confidenceScore,
  };
}

export async function recordPublicHealthEvent(user: AuthUser, body: Record<string, any>) {
  const category = SURVEILLANCE_CATEGORIES.includes(body.category) ? body.category : 'FEBRILE_ILLNESS';
  const classification = CASE_CLASSIFICATIONS.includes(body.caseClassification) ? body.caseClassification : 'CLINICIAN_SUSPECTED';
  const caseCount = Math.max(1, Number(body.caseCount || 1));

  // Self-reported symptoms must NEVER be marked confirmed
  const verificationStatus =
    classification === 'LAB_CONFIRMED'
      ? 'LAB_VERIFIED'
      : classification === 'CLINICIAN_CONFIRMED'
        ? 'CLINICIAN_VERIFIED'
        : 'PENDING_LAB_OR_CLINICIAN_CONFIRMATION';

  const event = await db.$transaction(async (tx) => {
    const eventCode = await generateNextUniqueIdInTx(tx, 'PUBLIC_HEALTH_EVENT');
    return tx.publicHealthEvent.create({
      data: {
        eventCode,
        category,
        caseClassification: classification,
        verificationStatus,
        caseCount,
        reportingFacilityId: String(body.reportingFacilityId || user.scopeFacilityId || 'fac-phc-chinakakani'),
        stateCode: String(body.stateCode || user.scopeState || 'AP').toUpperCase(),
        districtId: String(body.districtId || user.scopeDistrict || 'dist-ap-guntur'),
        mandalId: String(body.mandalId || user.scopeMandal || 'mnd-ap-mangalagiri'),
        reportedDate: String(body.reportedDate || new Date().toISOString().split('T')[0]),
        dataSource: String(body.dataSource || 'PHC_CLINICAL_DESK'),
        reportingOfficerId: user.id,
        investigationStatus: 'NONE',
        completenessScorePct: Number(body.completenessScorePct || 94),
        isSyntheticDemo: true,
      },
    });
  });

  // Check rolling statistical series for this district + category
  const allCatEvents = await db.publicHealthEvent.findMany({
    where: { districtId: event.districtId, category },
    take: 300,
  });

  const byDate = new Map<string, number>();
  for (const e of allCatEvents) {
    const dt = String(e.reportedDate || '').slice(0, 10);
    byDate.set(dt, (byDate.get(dt) || 0) + Number(e.caseCount || 1));
  }
  const sortedDates = Array.from(byDate.keys()).sort();
  const series = sortedDates.map((d) => byDate.get(d) || 0);
  const stats = evaluateEwmaAndCusum(series);

  let signal: any = null;
  if (stats.sufficientBaseline && stats.anomalyDetected) {
    signal = await db.$transaction(async (tx) => {
      const sigCode = await generateNextUniqueIdInTx(tx, 'SURVEILLANCE_SIGNAL');
      return tx.publicHealthSignal.create({
        data: {
          signalCode: sigCode,
          category,
          stateCode: event.stateCode,
          districtId: event.districtId,
          mandalId: event.mandalId,
          baselineCases: stats.baselineMean,
          observedCases: stats.latestCount,
          ewmaValue: stats.ewmaValue,
          cusumValue: stats.cusumValue,
          confidenceScore: stats.confidenceScore,
          reviewStatus: 'SIGNAL_DETECTED',
          lifecycleStage: 'SIGNAL_DETECTED',
          outbreakConfirmedByAuthority: false,
          disclaimer:
            'Statistical EWMA/CUSUM signal only. Does NOT confirm an outbreak; requires Public Health Officer validation & investigation.',
          isSyntheticDemo: true,
        },
      });
    });

    await createOrDeduplicateAlert({
      category: 'PUBLIC_HEALTH_SIGNAL',
      severity: 'HIGH',
      title: `Surveillance Signal Detected (${category}): ${event.districtId}`,
      message: `Observed ${stats.latestCount} vs baseline mean ${stats.baselineMean} (EWMA ${stats.ewmaValue}, CUSUM ${stats.cusumValue}). Officer review required.`,
      sourceModule: 'PUBLIC_HEALTH_SURVEILLANCE',
      stateCode: event.stateCode,
      districtId: event.districtId,
      mandalId: event.mandalId,
      dedupKey: `PHE-SIG:${event.districtId}:${category}:${event.reportedDate}`,
    });
  }

  await emitOperationalEvent({
    sourceModule: 'PUBLIC_HEALTH_SURVEILLANCE',
    eventType: signal ? 'SURVEILLANCE_SIGNAL_DETECTED' : 'PUBLIC_HEALTH_EVENT_REPORTED',
    severity: signal ? 'HIGH' : 'INFO',
    facilityId: event.reportingFacilityId,
    stateCode: event.stateCode,
    districtId: event.districtId,
    mandalId: event.mandalId,
    entityType: 'PublicHealthEvent',
    entityId: event.id,
    actorUserId: user.id,
  });

  await recordGovAudit({
    userId: user.id,
    userRole: user.role,
    action: 'PUBLIC_HEALTH_EVENT_LOG',
    resource: 'PublicHealthEvent',
    resourceId: event.id,
    stateCode: event.stateCode,
    districtId: event.districtId,
    outcome: 'SUCCESS',
  });
  return { event, stats, signal };
}

export async function transitionSurveillanceSignal(params: {
  user: AuthUser;
  signalId: string;
  stage: string;
  body: Record<string, any>;
}) {
  const signal = await db.publicHealthSignal.findUnique({ where: { id: params.signalId } });
  if (!signal) throw Object.assign(new Error('Surveillance signal not found.'), { statusCode: 404 });

  if (!['PUBLIC_HEALTH_OFFICER', 'STATE_HEALTH_ADMIN', 'NATIONAL_HEALTH_ADMIN', 'DISTRICT_MHO', 'CENTRAL_ADMIN'].includes(params.user.role)) {
    throw Object.assign(new Error('Only authorized public health officials may confirm, dismiss, or investigate signals.'), {
      statusCode: 403,
    });
  }

  const nextStage = PUBLIC_HEALTH_ALERT_LIFECYCLE.includes(params.stage as any)
    ? params.stage
    : 'UNDER_REVIEW';

  const confirmedOutbreak = nextStage === 'CONFIRMED_BY_AUTHORITY';

  const updated = await db.publicHealthSignal.update({
    where: { id: signal.id },
    data: {
      lifecycleStage: nextStage,
      reviewStatus: nextStage,
      outbreakConfirmedByAuthority: confirmedOutbreak,
      reviewedByUserId: params.user.id,
      reviewNotes: String(params.body.notes || `Transitioned to ${nextStage} by ${params.user.fullName}`),
    },
  });

  let investigation = null;
  if (nextStage === 'INVESTIGATION_REQUIRED' || nextStage === 'INVESTIGATION_IN_PROGRESS') {
    investigation = await db.publicHealthInvestigation.create({
      data: {
        signalId: signal.id,
        districtId: signal.districtId,
        mandalId: signal.mandalId,
        leadOfficerId: params.user.id,
        teamMembersJson: JSON.stringify(params.body.teamMembers || [params.user.fullName]),
        findings: String(params.body.notes || 'Field investigation team dispatched for lab confirmation & vector survey.'),
        status: nextStage,
        isSyntheticDemo: true,
      },
    });
  }

  let responseAction = null;
  if (params.body.responseActionType) {
    responseAction = await db.publicHealthResponseAction.create({
      data: {
        signalId: signal.id,
        actionType: String(params.body.responseActionType),
        targetFacilityId: params.body.targetFacilityId || null,
        notes: String(params.body.actionNotes || 'Coordinated PHC/MMU support and awareness advisory approved by officer.'),
        approvedByUserId: params.user.id,
        status: 'APPROVED',
        isSyntheticDemo: true,
      },
    });
  }

  await emitOperationalEvent({
    sourceModule: 'PUBLIC_HEALTH_SURVEILLANCE',
    eventType: `SIGNAL_${nextStage}`,
    severity: confirmedOutbreak ? 'CRITICAL' : 'MEDIUM',
    stateCode: signal.stateCode,
    districtId: signal.districtId,
    mandalId: signal.mandalId,
    entityType: 'SyndromicSignal',
    entityId: signal.id,
    actorUserId: params.user.id,
  });

  await recordGovAudit({
    userId: params.user.id,
    userRole: params.user.role,
    action: `SIGNAL_${nextStage}`,
    resource: 'SyndromicSignal',
    resourceId: signal.id,
    stateCode: signal.stateCode,
    districtId: signal.districtId,
    outcome: 'SUCCESS',
  });
  return { signal: updated, investigation, responseAction };
}

export async function getSurveillanceOverview(scope: { stateCode?: string; districtId?: string; category?: string }) {
  const [events, signals, investigations, actions] = await Promise.all([
    db.publicHealthEvent.findMany({ take: 400 }),
    db.publicHealthSignal.findMany({ take: 150 }),
    db.publicHealthInvestigation.findMany({ take: 100 }),
    db.publicHealthResponseAction.findMany({ take: 100 }),
  ]);

  const f = (x: any) =>
    (!scope.stateCode || x.stateCode === scope.stateCode) &&
    (!scope.districtId || x.districtId === scope.districtId) &&
    (!scope.category || x.category === scope.category);

  const scopedEvents = events.filter(f);
  const scopedSignals = signals.filter(f);

  const confirmedCount = scopedEvents
    .filter((e: any) => e.caseClassification === 'LAB_CONFIRMED' || e.caseClassification === 'CLINICIAN_CONFIRMED')
    .reduce((s: number, e: any) => s + Number(e.caseCount || 1), 0);
  const suspectedCount = scopedEvents
    .filter((e: any) => e.caseClassification === 'CLINICIAN_SUSPECTED')
    .reduce((s: number, e: any) => s + Number(e.caseCount || 1), 0);
  const selfReportedCount = scopedEvents
    .filter((e: any) => e.caseClassification === 'SELF_REPORTED')
    .reduce((s: number, e: any) => s + Number(e.caseCount || 1), 0);

  // Mandal-wise privacy suppression (< 3 cases suppressed)
  const mandalTotals = new Map<string, number>();
  for (const e of scopedEvents) {
    const key = e.mandalId || 'unknown';
    mandalTotals.set(key, (mandalTotals.get(key) || 0) + Number(e.caseCount || 1));
  }
  const mandalBreakdown = Array.from(mandalTotals.entries()).map(([mandalId, count]) => ({
    mandalId,
    totalReported: count >= 3 ? count : null,
    suppressedSmallCell: count < 3,
    notice: count < 3 ? 'Case count < 3 suppressed for privacy' : undefined,
  }));

  // Daily trend series for active chart
  const byDate = new Map<string, { date: string; confirmed: number; suspected: number; total: number }>();
  for (const e of scopedEvents) {
    const d = String(e.reportedDate || '').slice(0, 10);
    const cur = byDate.get(d) || { date: d, confirmed: 0, suspected: 0, total: 0 };
    const n = Number(e.caseCount || 1);
    if (e.caseClassification === 'LAB_CONFIRMED' || e.caseClassification === 'CLINICIAN_CONFIRMED') {
      cur.confirmed += n;
    } else {
      cur.suspected += n;
    }
    cur.total += n;
    byDate.set(d, cur);
  }
  const dailyTrend = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  return {
    phiRedacted: true,
    totalEventsLogged: scopedEvents.length,
    confirmedCases: confirmedCount,
    suspectedCases: suspectedCount,
    selfReportedSymptoms: selfReportedCount,
    detectedSignalsCount: scopedSignals.filter((s: any) => !s.outbreakConfirmedByAuthority && s.lifecycleStage !== 'DISMISSED' && s.lifecycleStage !== 'CLOSED').length,
    confirmedOutbreaksCount: scopedSignals.filter((s: any) => s.outbreakConfirmedByAuthority).length,
    investigationsInProgress: investigations.filter((i: any) => i.status === 'INVESTIGATION_IN_PROGRESS').length,
    responseActionsCount: actions.length,
    reportingCompletenessPct:
      scopedEvents.length > 0
        ? Math.round(scopedEvents.reduce((s: number, e: any) => s + Number(e.completenessScorePct || 90), 0) / scopedEvents.length)
        : 0,
    dailyTrend,
    mandalBreakdown,
    signals: scopedSignals,
    externalReportingAdapters: [
      { system: 'IDSP (Integrated Disease Surveillance Programme)', status: 'AUTHORIZATION_PENDING', autoTransmit: false },
      { system: 'IHIP (Integrated Health Information Platform)', status: 'NOT_CONFIGURED', autoTransmit: false },
      { system: 'HMIS / NHM State Portal', status: 'NOT_CONFIGURED', autoTransmit: false },
      { system: 'Andhra Pradesh Public Health Command Bridge', status: 'SANDBOX_LOCAL_EXPORT_READY', autoTransmit: false },
    ],
    isSyntheticDemo: true,
    generatedAt: new Date().toISOString(),
  };
}
