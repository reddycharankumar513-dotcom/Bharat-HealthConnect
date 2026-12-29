import { db } from '../db.js';
import { AuthUser } from '../middleware/auth.js';
import { haversineKm } from './emergencyDispatch.js';
import { createOrDeduplicateAlert, emitOperationalEvent, recordGovAudit } from './governmentEventService.js';
import { generateNextUniqueIdInTx } from './uniqueIdService.js';

export async function registerMobileUnit(user: AuthUser, body: Record<string, any>) {
  const unit = await db.$transaction(async (tx) => {
    const unitCode = await generateNextUniqueIdInTx(tx, 'MOBILE_UNIT');
    return tx.mobileMedicalUnit.create({
      data: {
        unitCode,
        name: String(body.name || 'AP Pilot Mobile Medical Unit (Synthetic Demo)'),
        registrationNumber: String(body.registrationNumber || 'SIM-AP-MMU-0001'),
        operatingOrganization: String(body.operatingOrganization || 'Andhra Pradesh Health & Family Welfare Sandbox (Demo)'),
        stateCode: String(body.stateCode || user.scopeState || 'AP').toUpperCase(),
        districtId: String(body.districtId || user.scopeDistrict || 'dist-ap-guntur'),
        mandalId: String(body.mandalId || 'mnd-ap-pedakakani'),
        driverName: String(body.driverName || 'Srinivasa Rao (Demo Driver)'),
        driverPhone: String(body.driverPhone || '+91 98765 44100'),
        servicesJson: JSON.stringify(Array.isArray(body.services) ? body.services : ['GENERAL_OPD', 'MATERNAL_ANC', 'DIAGNOSTICS', 'IMMUNIZATION']),
        equipmentJson: JSON.stringify(Array.isArray(body.equipment) ? body.equipment : ['Portable ECG', 'Hb Meter', 'Vaccine Carrier']),
        maintenanceStatus: 'OK',
        operationalStatus: String(body.operationalStatus || 'AVAILABLE'),
        currentLat: body.currentLat != null ? Number(body.currentLat) : 16.3067,
        currentLng: body.currentLng != null ? Number(body.currentLng) : 80.4365,
        workingHoursWindow: String(body.workingHoursWindow || '08:30-17:30'),
        trackingActive: false,
        isSyntheticDemo: true,
      },
    });
  });

  await emitOperationalEvent({
    sourceModule: 'MOBILE_MEDICAL_UNIT',
    eventType: 'MMU_REGISTERED',
    severity: 'INFO',
    stateCode: unit.stateCode,
    districtId: unit.districtId,
    mandalId: unit.mandalId,
    entityType: 'MobileMedicalUnit',
    entityId: unit.id,
    actorUserId: user.id,
  });
  await recordGovAudit({
    userId: user.id,
    userRole: user.role,
    action: 'MMU_REGISTER',
    resource: 'MobileMedicalUnit',
    resourceId: unit.id,
    stateCode: unit.stateCode,
    districtId: unit.districtId,
    outcome: 'SUCCESS',
  });
  return unit;
}

export async function scheduleVillageMedicalCamp(user: AuthUser, body: Record<string, any>) {
  const camp = await db.$transaction(async (tx) => {
    const campCode = await generateNextUniqueIdInTx(tx, 'MEDICAL_CAMP');
    return tx.medicalCamp.create({
      data: {
        campCode,
        title: String(body.title || 'Village Outreach Medical Camp'),
        unitId: String(body.unitId),
        stateCode: String(body.stateCode || 'AP').toUpperCase(),
        districtId: String(body.districtId || 'dist-ap-guntur'),
        mandalId: String(body.mandalId || 'mnd-ap-pedakakani'),
        villageId: body.villageId || null,
        villageName: String(body.villageName || 'Koppuravuru'),
        latitude: Number(body.latitude || 16.3652),
        longitude: Number(body.longitude || 80.4914),
        campDate: String(body.campDate || new Date(Date.now() + 86400_000).toISOString().split('T')[0]),
        startTime: String(body.startTime || '09:30'),
        endTime: String(body.endTime || '15:30'),
        servicesJson: JSON.stringify(Array.isArray(body.services) ? body.services : ['GENERAL_OPD', 'MATERNAL_ANC', 'BLOOD_SUGAR_HB', 'IMMUNIZATION']),
        assignedTeamJson: JSON.stringify(Array.isArray(body.team) ? body.team : []),
        expectedSlots: Number(body.expectedSlots || 60),
        registeredCount: 0,
        completedCount: 0,
        notificationChannelsJson: JSON.stringify({
          inApp: 'DELIVERED',
          sms: process.env.SMS_GATEWAY_URL ? 'QUEUED' : 'NOT_CONFIGURED',
          fcm: (process.env.FIREBASE_VAPID_KEY || process.env.PUSH_VAPID_PUBLIC_KEY) ? 'AVAILABLE' : 'NOT_CONFIGURED',
          languages: ['en', 'hi', 'te'],
        }),
        status: 'SCHEDULED',
        createdByUserId: user.id,
        isSyntheticDemo: true,
      },
    });
  });

  await createOrDeduplicateAlert({
    category: 'MOBILE_CAMP_SCHEDULED',
    severity: 'LOW',
    title: `Mobile Clinic Camp Scheduled: ${camp.villageName}`,
    message: `Camp ${camp.campCode} scheduled for ${camp.campDate} (${camp.startTime}-${camp.endTime}). Multilingual citizen notice queued.`,
    sourceModule: 'MOBILE_MEDICAL_UNIT',
    stateCode: camp.stateCode,
    districtId: camp.districtId,
    mandalId: camp.mandalId,
    dedupKey: `CAMP:${camp.id}`,
  });

  await emitOperationalEvent({
    sourceModule: 'MOBILE_MEDICAL_UNIT',
    eventType: 'CAMP_SCHEDULED',
    severity: 'INFO',
    stateCode: camp.stateCode,
    districtId: camp.districtId,
    mandalId: camp.mandalId,
    entityType: 'MedicalCamp',
    entityId: camp.id,
    actorUserId: user.id,
  });

  return camp;
}

export async function planMobileUnitRoute(
  user: AuthUser,
  unitId: string,
  stops: Array<{ villageName: string; lat: number; lng: number; campId?: string }>
) {
  const unit = await db.mobileMedicalUnit.findUnique({ where: { id: unitId } });
  if (!unit) throw Object.assign(new Error('Mobile medical unit not found.'), { statusCode: 404 });

  // Greedy nearest-neighbor multi-stop heuristic from unit base coordinates
  const remaining = [...stops];
  const orderedStops: Array<any> = [];
  let curLat = Number(unit.currentLat || 16.3067);
  let curLng = Number(unit.currentLng || 80.4365);
  let totalStraightKm = 0;
  let totalEstimatedRoadKm = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(curLat, curLng, Number(remaining[i].lat), Number(remaining[i].lng));
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    const roadKm = Math.round(bestDist * 1.28 * 100) / 100;
    const estMinutes = Math.max(8, Math.round((roadKm / 28) * 60));
    totalStraightKm += bestDist;
    totalEstimatedRoadKm += roadKm;
    orderedStops.push({
      stopOrder: orderedStops.length + 1,
      villageName: chosen.villageName,
      lat: Number(chosen.lat),
      lng: Number(chosen.lng),
      campId: chosen.campId || null,
      straightLineKmFromPrev: Math.round(bestDist * 100) / 100,
      estimatedRoadKmFromPrev: roadKm,
      estimatedTravelMinutes: estMinutes,
      etaType: 'ESTIMATED',
      confirmedArrivalAt: null,
    });
    curLat = Number(chosen.lat);
    curLng = Number(chosen.lng);
  }

  const route = await db.mobileClinicRoute.create({
    data: {
      unitId: unit.id,
      routeDate: new Date().toISOString().split('T')[0],
      stopsJson: JSON.stringify(orderedStops),
      totalStraightKm: Math.round(totalStraightKm * 100) / 100,
      totalEstimatedRoadKm: Math.round(totalEstimatedRoadKm * 100) / 100,
      estimatedDurationMinutes: orderedStops.reduce((s, x) => s + x.estimatedTravelMinutes, 0),
      routingEngine: process.env.GOOGLE_MAPS_SERVER_API_KEY ? 'GOOGLE_MAPS_ASSISTED' : 'HAVERSINE_ROAD_FACTOR_1.28',
      etaType: 'ESTIMATED',
      status: 'PLANNED',
      createdByUserId: user.id,
      isSyntheticDemo: true,
    },
  });

  await emitOperationalEvent({
    sourceModule: 'MOBILE_MEDICAL_UNIT',
    eventType: 'MMU_ROUTE_PLANNED',
    severity: 'INFO',
    stateCode: unit.stateCode,
    districtId: unit.districtId,
    mandalId: unit.mandalId,
    entityType: 'MobileClinicRoute',
    entityId: route.id,
    actorUserId: user.id,
  });

  return { route, orderedStops };
}

export async function recordCampVisitAndDispense(
  user: AuthUser,
  campId: string,
  body: Record<string, any>
) {
  const camp = await db.medicalCamp.findUnique({ where: { id: campId } });
  if (!camp) throw Object.assign(new Error('Medical camp not found.'), { statusCode: 404 });

  const clientOfflineId = body.clientOfflineId ? String(body.clientOfflineId) : null;
  if (clientOfflineId) {
    const existing = await db.mobileClinicVisit.findMany({ where: { clientOfflineId }, take: 1 });
    if (existing[0]) {
      return { visit: existing[0], deduplicated: true, inventoryAlert: false };
    }
  }

  let inventoryAlert = false;
  const result = await db.$transaction(async (tx) => {
    const existingCount = await tx.mobileClinicVisit.count({ where: { campId: camp.id } });
    const queueToken = `MMU-${camp.campCode.slice(-4)}-${String(existingCount + 1).padStart(3, '0')}`;

    const dispenseItemId = body.inventoryItemId ? String(body.inventoryItemId) : null;
    const dispenseQty = Math.max(0, Number(body.dispenseQuantity || 0));

    if (dispenseItemId && dispenseQty > 0) {
      const stockRow = await tx.mobileClinicInventory.findUnique({ where: { id: dispenseItemId } });
      if (!stockRow) throw Object.assign(new Error('Mobile clinic medicine batch not found.'), { statusCode: 404 });
      if (stockRow.expiryDate && new Date(stockRow.expiryDate).getTime() < Date.now()) {
        throw Object.assign(new Error('Cannot dispense expired medicine batch in mobile clinic.'), { statusCode: 400 });
      }
      const nextQty = Number(stockRow.quantity) - dispenseQty;
      if (nextQty < 0) {
        throw Object.assign(new Error(`Insufficient mobile clinic stock (${stockRow.quantity} available, ${dispenseQty} requested).`), { statusCode: 400 });
      }
      await tx.mobileClinicInventory.update({
        where: { id: stockRow.id },
        data: {
          quantity: nextQty,
          status: nextQty <= Number(stockRow.reorderLevel || 15) ? 'LOW_STOCK' : 'AVAILABLE',
        },
      });
      if (nextQty <= Number(stockRow.reorderLevel || 15)) inventoryAlert = true;
    }

    const visit = await tx.mobileClinicVisit.create({
      data: {
        campId: camp.id,
        unitId: camp.unitId,
        queueToken,
        patientFirstName: String(body.patientFirstName || 'Rural Citizen (Demo)'),
        ageYears: Number(body.ageYears || 32),
        chiefComplaint: String(body.chiefComplaint || 'Routine checkup'),
        vitalsJson: JSON.stringify(body.vitals || {}),
        clinicalNotes: String(body.clinicalNotes || ''),
        prescriptionIssued: Boolean(body.prescriptionIssued),
        diagnosticSampleCollected: Boolean(body.diagnosticSampleCollected),
        referralCreated: Boolean(body.referralCreated),
        clientOfflineId,
        syncStatus: 'SYNCED',
        recordedByUserId: user.id,
        status: 'COMPLETED',
        isSyntheticDemo: true,
      },
    });

    await tx.medicalCamp.update({
      where: { id: camp.id },
      data: {
        registeredCount: Number(camp.registeredCount || 0) + 1,
        completedCount: Number(camp.completedCount || 0) + 1,
      },
    });

    return visit;
  });

  if (inventoryAlert) {
    await createOrDeduplicateAlert({
      category: 'MMU_MEDICINE_SHORTAGE',
      severity: 'HIGH',
      title: `Mobile Unit Low Medicine Stock (${camp.villageName} Camp)`,
      message: `Camp ${camp.campCode} triggered low-stock threshold during dispensing.`,
      sourceModule: 'MOBILE_MEDICAL_UNIT',
      stateCode: camp.stateCode,
      districtId: camp.districtId,
      mandalId: camp.mandalId,
      dedupKey: `MMU-LOW:${camp.unitId}:${new Date().toISOString().split('T')[0]}`,
    });
  }

  await emitOperationalEvent({
    sourceModule: 'MOBILE_MEDICAL_UNIT',
    eventType: 'MMU_VISIT_COMPLETED',
    severity: 'INFO',
    stateCode: camp.stateCode,
    districtId: camp.districtId,
    mandalId: camp.mandalId,
    entityType: 'MobileClinicVisit',
    entityId: result.id,
    actorUserId: user.id,
  });

  return { visit: result, deduplicated: false, inventoryAlert };
}

export async function getMobileUnitsGovSummary(scope: { stateCode?: string; districtId?: string }) {
  const [units, camps, visits, inventory] = await Promise.all([
    db.mobileMedicalUnit.findMany({ take: 100 }),
    db.medicalCamp.findMany({ take: 200 }),
    db.mobileClinicVisit.findMany({ take: 400 }),
    db.mobileClinicInventory.findMany({ take: 300 }),
  ]);

  const fScope = (x: any) =>
    (!scope.stateCode || x.stateCode === scope.stateCode) &&
    (!scope.districtId || x.districtId === scope.districtId);

  const scopedUnits = units.filter(fScope);
  const scopedCamps = camps.filter(fScope);
  const campIds = new Set(scopedCamps.map((c: any) => c.id));
  const scopedVisits = visits.filter((v: any) => campIds.has(v.campId));
  const unitIds = new Set(scopedUnits.map((u: any) => u.id));
  const scopedInv = inventory.filter((i: any) => unitIds.has(i.unitId));

  const incompleteReportingCamps = scopedCamps.filter(
    (c: any) => c.status === 'COMPLETED' && Number(c.completedCount || 0) === 0
  ).length;

  return {
    activeUnitsCount: scopedUnits.filter((u: any) => u.operationalStatus === 'AVAILABLE' || u.operationalStatus === 'ON_CAMP').length,
    totalUnitsCount: scopedUnits.length,
    scheduledCampsCount: scopedCamps.filter((c: any) => c.status === 'SCHEDULED').length,
    completedCampsCount: scopedCamps.filter((c: any) => c.status === 'COMPLETED').length,
    villagesServedCount: new Set(scopedCamps.map((c: any) => c.villageName)).size,
    patientsServedCount: scopedVisits.length,
    referralsGeneratedCount: scopedVisits.filter((v: any) => v.referralCreated).length,
    lowStockBatchesCount: scopedInv.filter((i: any) => i.status === 'LOW_STOCK').length,
    incompleteReportingCamps,
    reportingNotice: incompleteReportingCamps > 0 ? `${incompleteReportingCamps} camp(s) have incomplete visit logs.` : 'All closed camps reported visit counts.',
    isSyntheticDemo: true,
    generatedAt: new Date().toISOString(),
  };
}
