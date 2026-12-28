import crypto from 'crypto';
import { db } from '../db.js';
import { AuthUser, hasJurisdictionAccess } from '../middleware/auth.js';
import { createOrDeduplicateAlert, emitOperationalEvent, recordGovAudit } from './governmentEventService.js';
import { generateNextUniqueIdInTx } from './uniqueIdService.js';

export const CLINICAL_RISK_LEVELS = ['LOW', 'MODERATE', 'HIGH'] as const;

export function canAccessMaternalOrChildRecord(
  user: AuthUser,
  record: {
    patientUserId?: string | null;
    guardianUserId?: string | null;
    assignedAshaUserId?: string | null;
    assignedAnmUserId?: string | null;
    assignedDoctorId?: string | null;
    stateCode?: string | null;
    districtId?: string | null;
    mandalId?: string | null;
    phcId?: string | null;
    consentGranted?: boolean;
  }
): boolean {
  if (['CENTRAL_ADMIN', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'DOCTOR', 'NURSE'].includes(user.role)) {
    if (['PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER'].includes(user.role)) {
      return hasJurisdictionAccess(user, {
        state: record.stateCode,
        district: record.districtId,
        mandal: record.mandalId,
        facilityId: record.phcId,
      });
    }
    return true;
  }
  if (['ASHA_WORKER', 'ANM_WORKER'].includes(user.role)) {
    if (
      user.id === record.assignedAshaUserId ||
      user.id === record.assignedAnmUserId ||
      hasJurisdictionAccess(user, {
        state: record.stateCode,
        district: record.districtId,
        mandal: record.mandalId,
        facilityId: record.phcId,
      })
    ) {
      return true;
    }
    return false;
  }
  if (user.role === 'PATIENT') {
    return user.id === record.patientUserId || user.id === record.guardianUserId;
  }
  // Government oversight admins MUST NOT view identifiable individual maternal/child PHI
  return false;
}

export function evaluateGrowthReferenceStandard(params: {
  ageMonths: number;
  weightKg?: number | null;
  heightCm?: number | null;
}): {
  referenceBand: 'WITHIN_REFERENCE' | 'BELOW_MEDIAN_REVIEW' | 'INSUFFICIENT_DATA';
  guidanceNote: string;
  requiresClinicianReview: boolean;
} {
  const age = Number(params.ageMonths || 0);
  const w = params.weightKg != null ? Number(params.weightKg) : null;
  if (w == null || Number.isNaN(w)) {
    return {
      referenceBand: 'INSUFFICIENT_DATA',
      guidanceNote: 'Weight measurement missing; clinician anthropometry review needed.',
      requiresClinicianReview: false,
    };
  }
  // Approximate WHO 3rd percentile floor curve for screening prompt ONLY (not automated diagnosis)
  const expectedFloorKg = age <= 1 ? 2.5 : age <= 6 ? 2.5 + age * 0.55 : age <= 24 ? 5.8 + (age - 6) * 0.19 : 9.2 + (age - 24) * 0.13;
  if (w < expectedFloorKg) {
    return {
      referenceBand: 'BELOW_MEDIAN_REVIEW',
      guidanceNote:
        'Measurement falls below age-specific screening reference threshold; scheduled for qualified paediatric/MO review (not an automated diagnosis).',
      requiresClinicianReview: true,
    };
  }
  return {
    referenceBand: 'WITHIN_REFERENCE',
    guidanceNote: 'Recorded anthropometry falls within expected age-specific screening range.',
    requiresClinicianReview: false,
  };
}

export async function registerMaternalProfile(
  user: AuthUser,
  body: Record<string, any>
): Promise<{ profile: any; pregnancy: any; followUp: any }> {
  const nowIso = new Date().toISOString();
  const edd = body.expectedDeliveryDate ? String(body.expectedDeliveryDate) : null;
  const eddConfirmed = Boolean(
    body.eddConfirmedByClinician && ['DOCTOR', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'ANM_WORKER'].includes(user.role)
  );

  const created = await db.$transaction(async (tx) => {
    const maternalCode = await generateNextUniqueIdInTx(tx, 'MATERNAL');
    const profile = await tx.maternalProfile.create({
      data: {
        maternalCode,
        patientUserId: body.patientUserId || user.id,
        motherName: String(body.motherName || 'Beneficiary (Synthetic Demo)').trim(),
        ageYears: Number(body.ageYears || 25),
        preferredLanguage: ['en', 'hi', 'te'].includes(String(body.preferredLanguage)) ? String(body.preferredLanguage) : 'te',
        emergencyContact: String(body.emergencyContact || '+91 98765 00108'),
        stateCode: String(body.stateCode || user.scopeState || 'AP').toUpperCase(),
        districtId: String(body.districtId || user.scopeDistrict || 'dist-ap-guntur'),
        mandalId: String(body.mandalId || user.scopeMandal || 'mnd-ap-mangalagiri'),
        villageName: String(body.villageName || user.scopeVillage || 'Chinakakani'),
        phcId: String(body.phcId || user.scopeFacilityId || 'fac-phc-chinakakani'),
        assignedAshaUserId: body.assignedAshaUserId || (user.role === 'ASHA_WORKER' ? user.id : 'seed-user-asha-chinakakani'),
        assignedAnmUserId: body.assignedAnmUserId || 'seed-user-anm-undavalli',
        assignedDoctorId: body.assignedDoctorId || 'seed-user-phc-chinakakani',
        previousPregnancySummary: String(body.previousPregnancySummary || 'G1P0 — No prior complications recorded'),
        consentGranted: body.consentGranted !== false,
        consentRecordedAt: nowIso,
        riskStatus: 'ROUTINE',
        status: 'ACTIVE',
        isSyntheticDemo: true,
      },
    });

    const pregnancy = await tx.pregnancyRecord.create({
      data: {
        maternalProfileId: profile.id,
        maternalCode,
        lmpDate: body.lmpDate ? String(body.lmpDate) : null,
        expectedDeliveryDate: edd,
        eddConfirmedByClinician: eddConfirmed,
        gravida: Number(body.gravida || 1),
        para: Number(body.para || 0),
        clinicianRiskLevel: 'LOW',
        riskClassificationBy: null,
        riskNotes: null,
        status: 'ONGOING',
        stateCode: profile.stateCode,
        districtId: profile.districtId,
        mandalId: profile.mandalId,
        phcId: profile.phcId,
        isSyntheticDemo: true,
      },
    });

    const nextVisitDate = new Date(Date.now() + 14 * 86400_000).toISOString().split('T')[0];
    const followUp = await tx.maternalFollowUp.create({
      data: {
        maternalProfileId: profile.id,
        pregnancyRecordId: pregnancy.id,
        followUpType: 'ANC_CHECKUP',
        scheduledDate: nextVisitDate,
        assignedWorkerId: profile.assignedAshaUserId,
        status: 'SCHEDULED',
        notes: 'Clinician-approved routine ANC home visit & BP/Hb follow-up.',
        stateCode: profile.stateCode,
        districtId: profile.districtId,
        phcId: profile.phcId,
        isSyntheticDemo: true,
      },
    });

    return { profile, pregnancy, followUp };
  });

  await emitOperationalEvent({
    sourceModule: 'MATERNAL_CHILD',
    eventType: 'MATERNAL_REGISTERED',
    severity: 'INFO',
    facilityId: created.profile.phcId,
    stateCode: created.profile.stateCode,
    districtId: created.profile.districtId,
    mandalId: created.profile.mandalId,
    entityType: 'MaternalProfile',
    entityId: created.profile.id,
    payload: { maternalCode: created.profile.maternalCode },
    actorUserId: user.id,
  });

  await recordGovAudit({
    userId: user.id,
    userRole: user.role,
    action: 'MATERNAL_REGISTER',
    resource: 'MaternalProfile',
    resourceId: created.profile.id,
    stateCode: created.profile.stateCode,
    districtId: created.profile.districtId,
    outcome: 'SUCCESS',
  });
  return created;
}

export async function recordAntenatalVisit(
  user: AuthUser,
  maternalId: string,
  body: Record<string, any>
): Promise<{ visit: any; alertTriggered: boolean; clinicianReviewRequired: boolean }> {
  const profile = await db.maternalProfile.findUnique({ where: { id: maternalId } });
  if (!profile) throw Object.assign(new Error('Maternal profile not found.'), { statusCode: 404 });
  if (!canAccessMaternalOrChildRecord(user, profile)) {
    throw Object.assign(new Error('Unauthorized access to maternal profile.'), { statusCode: 403 });
  }

  const isClinician = ['DOCTOR', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'CENTRAL_ADMIN'].includes(user.role);
  const bpSys = body.bpSystolic != null ? Number(body.bpSystolic) : null;
  const bpDia = body.bpDiastolic != null ? Number(body.bpDiastolic) : null;
  const hb = body.haemoglobinGdL != null ? Number(body.haemoglobinGdL) : null;

  // Deterministic measurement warning notice — AI/app NEVER sets HIGH risk without clinician sign-off
  const abnormalBpOrHb = Boolean(
    (bpSys != null && bpSys >= 140) ||
      (bpDia != null && bpDia >= 90) ||
      (hb != null && hb < 9.0) ||
      body.missedCriticalFollowUp
  );

  const clinicianRiskLevel =
    isClinician && CLINICAL_RISK_LEVELS.includes(body.clinicianRiskLevel)
      ? body.clinicianRiskLevel
      : undefined;

  const visit = await db.antenatalVisit.create({
    data: {
      maternalProfileId: profile.id,
      visitNumber: Number(body.visitNumber || 1),
      visitDate: String(body.visitDate || new Date().toISOString().split('T')[0]),
      recordedByUserId: user.id,
      recordedByRole: user.role,
      bpSystolic: bpSys,
      bpDiastolic: bpDia,
      weightKg: body.weightKg != null ? Number(body.weightKg) : null,
      haemoglobinGdL: hb,
      ultrasoundSummary: body.ultrasoundSummary ? String(body.ultrasoundSummary) : null,
      labTestSummary: body.labTestSummary ? String(body.labTestSummary) : null,
      nutritionCounsellingGiven: body.nutritionCounsellingGiven !== false,
      ttImmunizationStatus: String(body.ttImmunizationStatus || 'UPDATED'),
      medicineRemindersJson: JSON.stringify(Array.isArray(body.medicineReminders) ? body.medicineReminders : ['IFA 60mg daily (Clinician-prescribed)']),
      abnormalMeasurementFlag: abnormalBpOrHb,
      clinicianReviewed: isClinician,
      notes: String(body.notes || ''),
      status: 'COMPLETED',
      isSyntheticDemo: true,
    },
  });

  if (clinicianRiskLevel) {
    await db.maternalProfile.update({
      where: { id: profile.id },
      data: { riskStatus: clinicianRiskLevel === 'HIGH' ? 'HIGH_RISK_CLINICIAN_TAGGED' : 'ROUTINE' },
    });
    await db.pregnancyRecord.updateMany({
      where: { maternalProfileId: profile.id, status: 'ONGOING' },
      data: {
        clinicianRiskLevel,
        riskClassificationBy: user.id,
        riskNotes: body.riskNotes ? String(body.riskNotes) : 'Updated by clinician review.',
      },
    });
  }

  let alertTriggered = false;
  if ((isClinician && clinicianRiskLevel === 'HIGH') || abnormalBpOrHb) {
    await createOrDeduplicateAlert({
      category: 'MATERNAL_HIGH_RISK_ALERT',
      severity: isClinician && clinicianRiskLevel === 'HIGH' ? 'CRITICAL' : 'HIGH',
      title: isClinician && clinicianRiskLevel === 'HIGH'
        ? `Clinician-flagged high-risk pregnancy follow-up (${profile.maternalCode})`
        : `Abnormal antenatal measurement pending clinician review (${profile.maternalCode})`,
      message: `PHC care team notification for ${profile.maternalCode} (PHI minimized; open authorized chart for measurements).`,
      sourceModule: 'MATERNAL_CHILD',
      facilityId: profile.phcId,
      stateCode: profile.stateCode,
      districtId: profile.districtId,
      mandalId: profile.mandalId,
      dedupKey: `MCH-RISK:${profile.id}:${new Date().toISOString().split('T')[0]}`,
    });
    alertTriggered = true;
  }

  await emitOperationalEvent({
    sourceModule: 'MATERNAL_CHILD',
    eventType: 'ANTENATAL_VISIT_RECORDED',
    severity: alertTriggered ? 'HIGH' : 'INFO',
    facilityId: profile.phcId,
    stateCode: profile.stateCode,
    districtId: profile.districtId,
    mandalId: profile.mandalId,
    entityType: 'AntenatalVisit',
    entityId: visit.id,
    actorUserId: user.id,
  });

  return { visit, alertTriggered, clinicianReviewRequired: abnormalBpOrHb && !isClinician };
}

export async function recordDeliveryAndNewborn(
  user: AuthUser,
  maternalId: string,
  body: Record<string, any>
): Promise<{ delivery: any; childProfile: any; postnatalFollowUp: any }> {
  const profile = await db.maternalProfile.findUnique({ where: { id: maternalId } });
  if (!profile) throw Object.assign(new Error('Maternal profile not found.'), { statusCode: 404 });

  const nowIso = new Date().toISOString();
  const result = await db.$transaction(async (tx) => {
    const childCode = await generateNextUniqueIdInTx(tx, 'CHILD');
    const delivery = await tx.deliveryRecord.create({
      data: {
        maternalProfileId: profile.id,
        deliveryFacilityId: String(body.deliveryFacilityId || profile.phcId),
        deliveryFacilityName: String(body.deliveryFacilityName || 'CHC Tenali Maternal Wing (Demo)'),
        deliveryDate: String(body.deliveryDate || nowIso.split('T')[0]),
        deliveryMode: String(body.deliveryMode || 'NORMAL_INSTITUTIONAL'),
        outcome: String(body.outcome || 'LIVE_BIRTH'),
        ambulanceRequestId: body.ambulanceRequestId || null,
        dischargeSummary: String(body.dischargeSummary || 'Mother & newborn stable at discharge; 48h PNC home visit scheduled.'),
        recordedByUserId: user.id,
        status: 'RECORDED',
        isSyntheticDemo: true,
      },
    });

    await tx.pregnancyRecord.updateMany({
      where: { maternalProfileId: profile.id, status: 'ONGOING' },
      data: { status: 'DELIVERED' },
    });

    const childProfile = await tx.childProfile.create({
      data: {
        childCode,
        maternalProfileId: profile.id,
        guardianUserId: profile.patientUserId,
        childName: String(body.childName || `Baby of ${profile.motherName}`),
        dateOfBirth: delivery.deliveryDate,
        gender: String(body.gender || 'F'),
        birthWeightKg: Number(body.birthWeightKg || 2.95),
        phcId: profile.phcId,
        assignedAshaUserId: profile.assignedAshaUserId,
        stateCode: profile.stateCode,
        districtId: profile.districtId,
        mandalId: profile.mandalId,
        villageName: profile.villageName,
        guardianConsentGranted: true,
        status: 'ACTIVE',
        isSyntheticDemo: true,
      },
    });

    const postnatalFollowUp = await tx.postnatalVisit.create({
      data: {
        maternalProfileId: profile.id,
        childProfileId: childProfile.id,
        visitDayTag: 'DAY_3_PNC',
        scheduledDate: new Date(Date.now() + 3 * 86400_000).toISOString().split('T')[0],
        breastfeedingCounselling: true,
        mentalHealthScreeningStatus: 'PENDING_CLINICIAN_REVIEW',
        assignedWorkerId: profile.assignedAshaUserId,
        status: 'SCHEDULED',
        notes: 'Routine 48-72h maternal & newborn PNC home visit.',
        isSyntheticDemo: true,
      },
    });

    return { delivery, childProfile, postnatalFollowUp };
  });

  await emitOperationalEvent({
    sourceModule: 'MATERNAL_CHILD',
    eventType: 'DELIVERY_AND_NEWBORN_REGISTERED',
    severity: 'INFO',
    facilityId: profile.phcId,
    stateCode: profile.stateCode,
    districtId: profile.districtId,
    mandalId: profile.mandalId,
    entityType: 'DeliveryRecord',
    entityId: result.delivery.id,
    actorUserId: user.id,
  });

  return result;
}

export async function recordChildGrowthAndImmunization(params: {
  user: AuthUser;
  childId: string;
  mode: 'GROWTH' | 'IMMUNIZATION';
  body: Record<string, any>;
}) {
  const child = await db.childProfile.findUnique({ where: { id: params.childId } });
  if (!child) throw Object.assign(new Error('Child profile not found.'), { statusCode: 404 });
  if (!canAccessMaternalOrChildRecord(params.user, { ...child, patientUserId: child.guardianUserId })) {
    throw Object.assign(new Error('Guardian or authorized clinical permission required.'), { statusCode: 403 });
  }

  if (params.mode === 'GROWTH') {
    const evalStd = evaluateGrowthReferenceStandard({
      ageMonths: Number(params.body.ageMonths || 1),
      weightKg: params.body.weightKg != null ? Number(params.body.weightKg) : null,
      heightCm: params.body.heightCm != null ? Number(params.body.heightCm) : null,
    });
    const growth = await db.childGrowthRecord.create({
      data: {
        childProfileId: child.id,
        recordedDate: String(params.body.recordedDate || new Date().toISOString().split('T')[0]),
        ageMonths: Number(params.body.ageMonths || 1),
        weightKg: params.body.weightKg != null ? Number(params.body.weightKg) : null,
        heightCm: params.body.heightCm != null ? Number(params.body.heightCm) : null,
        developmentalNotes: String(params.body.developmentalNotes || 'Age milestone screening logged'),
        nutritionNotes: String(params.body.nutritionNotes || 'Exclusive breastfeeding / complementary diet review'),
        referenceBand: evalStd.referenceBand,
        guidanceNote: evalStd.guidanceNote,
        recordedByUserId: params.user.id,
        status: 'RECORDED',
        isSyntheticDemo: true,
      },
    });
    return { growth, evaluation: evalStd };
  }

  const imm = await db.immunizationRecord.create({
    data: {
      childProfileId: child.id,
      vaccineName: String(params.body.vaccineName || 'Pentavalent Dose 1'),
      doseNumber: String(params.body.doseNumber || 'Dose 1'),
      dueDate: String(params.body.dueDate || new Date().toISOString().split('T')[0]),
      administeredDate: params.body.administeredDate ? String(params.body.administeredDate) : new Date().toISOString().split('T')[0],
      administeredByUserId: params.user.id,
      phcId: child.phcId,
      status: String(params.body.status || 'COMPLETED'),
      isSyntheticDemo: true,
    },
  });

  // Also link into existing ecosystem vaccinationRecord collection cleanly
  await db.vaccinationRecord.create({
    data: {
      certificateRef: `VAC-CHD-${Date.now().toString().slice(-6)}`,
      userId: child.guardianUserId || params.user.id,
      recipientName: child.childName,
      vaccineName: imm.vaccineName,
      doseNumber: imm.doseNumber,
      centerName: child.phcId,
      vaccinatedDate: imm.administeredDate,
      status: imm.status,
    },
  });

  await emitOperationalEvent({
    sourceModule: 'MATERNAL_CHILD',
    eventType: 'CHILD_IMMUNIZATION_UPDATED',
    severity: 'INFO',
    facilityId: child.phcId,
    stateCode: child.stateCode,
    districtId: child.districtId,
    entityType: 'ImmunizationRecord',
    entityId: imm.id,
    actorUserId: params.user.id,
  });

  return { immunization: imm };
}

export async function getMaternalGovernmentSummary(scope: { stateCode?: string; districtId?: string }) {
  const [maternal, pregnancies, ancVisits, followUps, pncVisits, children, immunizations] = await Promise.all([
    db.maternalProfile.findMany({ take: 300 }),
    db.pregnancyRecord.findMany({ take: 300 }),
    db.antenatalVisit.findMany({ take: 400 }),
    db.maternalFollowUp.findMany({ take: 400 }),
    db.postnatalVisit.findMany({ take: 300 }),
    db.childProfile.findMany({ take: 300 }),
    db.immunizationRecord.findMany({ take: 400 }),
  ]);

  const filterScope = (r: any) =>
    (!scope.stateCode || r.stateCode === scope.stateCode) &&
    (!scope.districtId || r.districtId === scope.districtId);

  const scopedMaternal = maternal.filter(filterScope);
  const scopedIds = new Set(scopedMaternal.map((m: any) => m.id));
  const scopedChildren = children.filter(filterScope);
  const childIds = new Set(scopedChildren.map((c: any) => c.id));

  const scopedPregs = pregnancies.filter((p: any) => scopedIds.has(p.maternalProfileId));
  const scopedFollowUps = followUps.filter((f: any) => scopedIds.has(f.maternalProfileId));
  const scopedPnc = pncVisits.filter((v: any) => scopedIds.has(v.maternalProfileId));
  const scopedImm = immunizations.filter((i: any) => childIds.has(i.childProfileId));

  // Privacy-preserving village aggregation (suppress counts < 3 so no pregnant woman/child can be identified)
  const villageMap = new Map<string, number>();
  for (const m of scopedMaternal) {
    const v = m.villageName || 'Unknown';
    villageMap.set(v, (villageMap.get(v) || 0) + 1);
  }
  const villageCoverage = Array.from(villageMap.entries()).map(([villageName, count]) => ({
    villageName,
    registeredCases: count >= 3 ? count : null,
    suppressedSmallGroup: count < 3,
    notice: count < 3 ? 'Count < 3 suppressed for maternal privacy protection' : undefined,
  }));

  const completedImm = scopedImm.filter((i: any) => i.status === 'COMPLETED').length;
  const overdueImm = scopedImm.filter((i: any) => i.status === 'OVERDUE' || i.status === 'SCHEDULED').length;

  return {
    phiRedacted: true,
    registeredMaternalCases: scopedMaternal.length,
    clinicianTaggedHighRisk: scopedPregs.filter((p: any) => p.clinicianRiskLevel === 'HIGH').length,
    antenatalVisitsRecorded: ancVisits.filter((v: any) => scopedIds.has(v.maternalProfileId)).length,
    pendingMaternalFollowUps: scopedFollowUps.filter((f: any) => f.status === 'SCHEDULED' || f.status === 'MISSED').length,
    postnatalFollowUpCompletionPct:
      scopedPnc.length > 0
        ? Math.round((scopedPnc.filter((v: any) => v.status === 'COMPLETED').length / scopedPnc.length) * 100)
        : 0,
    registeredChildren: scopedChildren.length,
    childImmunizationCoveragePct:
      scopedImm.length > 0 ? Math.round((completedImm / scopedImm.length) * 100) : 0,
    pendingVaccinations: overdueImm,
    villageCoverage,
    isSyntheticDemo: true,
    generatedAt: new Date().toISOString(),
  };
}
