import { SeedContext, seedCollection } from './seedUtils.js';

export async function seedAdvancedRuralEcosystem(ctx: SeedContext): Promise<void> {
  const nowIso = new Date().toISOString();
  const patientUserId = ctx.coreUsers['patient@bharathealth.in']?.id || 'seed-user-patient';
  const ashaUserId = ctx.coreUsers['asha.chinakakani@gov.bharathealth.in']?.id || 'seed-user-asha-chinakakani';
  const anmUserId = ctx.coreUsers['anm.mangalagiri@gov.bharathealth.in']?.id || 'seed-user-anm-undavalli';
  const phcMoId = ctx.coreUsers['mo.chinakakani@gov.bharathealth.in']?.id || 'seed-user-phc-chinakakani';
  const doctorId = ctx.coreUsers['doctor@bharathealth.in']?.id || 'seed-user-doctor';

  // 1. Geographical & Population Datasets (Synthetic Pilot Metadata — District Guntur: 5+ Villages)
  const geoRegions = [
    { id: 'reg-vlg-chinakakani', regionCode: 'VLG-CKN', level: 'VILLAGE', name: 'Chinakakani', stateCode: 'AP', districtId: 'dist-ap-guntur', mandalId: 'mnd-ap-mangalagiri', latitude: 16.4045, longitude: 80.5462, verificationStatus: 'SYNTHETIC_PILOT_DATASET', datasetSource: 'Synthetic Census Pilot Extract', isSyntheticDemo: true },
    { id: 'reg-vlg-nidamarru', regionCode: 'VLG-NDM', level: 'VILLAGE', name: 'Nidamarru', stateCode: 'AP', districtId: 'dist-ap-guntur', mandalId: 'mnd-ap-mangalagiri', latitude: 16.4421, longitude: 80.5112, verificationStatus: 'SYNTHETIC_PILOT_DATASET', datasetSource: 'Synthetic Census Pilot Extract', isSyntheticDemo: true },
    { id: 'reg-vlg-nutakki', regionCode: 'VLG-NTK', level: 'VILLAGE', name: 'Nutakki', stateCode: 'AP', districtId: 'dist-ap-guntur', mandalId: 'mnd-ap-mangalagiri', latitude: 16.4255, longitude: 80.6054, verificationStatus: 'SYNTHETIC_PILOT_DATASET', datasetSource: 'Synthetic Census Pilot Extract', isSyntheticDemo: true },
    { id: 'reg-vlg-undavalli', regionCode: 'VLG-UND', level: 'VILLAGE', name: 'Undavalli', stateCode: 'AP', districtId: 'dist-ap-guntur', mandalId: 'mnd-ap-tadepalle', latitude: 16.4892, longitude: 80.5818, verificationStatus: 'SYNTHETIC_PILOT_DATASET', datasetSource: 'Synthetic Census Pilot Extract', isSyntheticDemo: true },
    { id: 'reg-vlg-koppuravuru', regionCode: 'VLG-KPR', level: 'VILLAGE', name: 'Koppuravuru (Underserved)', stateCode: 'AP', districtId: 'dist-ap-guntur', mandalId: 'mnd-ap-pedakakani', latitude: 16.3652, longitude: 80.4914, verificationStatus: 'SYNTHETIC_PILOT_DATASET', datasetSource: 'Synthetic Census Pilot Extract', isSyntheticDemo: true },
    { id: 'reg-vlg-angalakuduru', regionCode: 'VLG-AGK', level: 'VILLAGE', name: 'Angalakuduru', stateCode: 'AP', districtId: 'dist-ap-guntur', mandalId: 'mnd-ap-tenali', latitude: 16.2564, longitude: 80.6251, verificationStatus: 'SYNTHETIC_PILOT_DATASET', datasetSource: 'Synthetic Census Pilot Extract', isSyntheticDemo: true },
  ];
  await seedCollection(ctx, 'Geographical Regions', 'geographicalRegion', geoRegions);

  const popDatasets = [
    { id: 'pop-vlg-chinakakani', villageId: 'vlg-chinakakani', regionCode: 'VLG-CKN', estimatedPopulation: 8450, womenReproductiveAge: 2150, underFiveChildren: 780, datasetSource: 'Synthetic District Baseline v1', datasetDate: '2026-12-01', license: 'CC-BY-4.0 (Synthetic Fixture)', isSyntheticDemo: true },
    { id: 'pop-vlg-nidamarru', villageId: 'vlg-nidamarru', regionCode: 'VLG-NDM', estimatedPopulation: 6920, womenReproductiveAge: 1710, underFiveChildren: 610, datasetSource: 'Synthetic District Baseline v1', datasetDate: '2026-12-01', license: 'CC-BY-4.0 (Synthetic Fixture)', isSyntheticDemo: true },
    { id: 'pop-vlg-nutakki', villageId: 'vlg-nutakki', regionCode: 'VLG-NTK', estimatedPopulation: 7140, womenReproductiveAge: 1820, underFiveChildren: 640, datasetSource: 'Synthetic District Baseline v1', datasetDate: '2026-12-01', license: 'CC-BY-4.0 (Synthetic Fixture)', isSyntheticDemo: true },
    { id: 'pop-vlg-undavalli', villageId: 'vlg-undavalli', regionCode: 'VLG-UND', estimatedPopulation: 9380, womenReproductiveAge: 2390, underFiveChildren: 890, datasetSource: 'Synthetic District Baseline v1', datasetDate: '2026-12-01', license: 'CC-BY-4.0 (Synthetic Fixture)', isSyntheticDemo: true },
    { id: 'pop-vlg-koppuravuru', villageId: 'vlg-koppuravuru', regionCode: 'VLG-KPR', estimatedPopulation: 5840, womenReproductiveAge: 1490, underFiveChildren: 520, datasetSource: 'Synthetic District Baseline v1', datasetDate: '2026-12-01', license: 'CC-BY-4.0 (Synthetic Fixture)', isSyntheticDemo: true },
    { id: 'pop-vlg-angalakuduru', villageId: 'vlg-angalakuduru', regionCode: 'VLG-AGK', estimatedPopulation: 6110, womenReproductiveAge: 1580, underFiveChildren: 560, datasetSource: 'Synthetic District Baseline v1', datasetDate: '2026-12-01', license: 'CC-BY-4.0 (Synthetic Fixture)', isSyntheticDemo: true },
  ];
  await seedCollection(ctx, 'Population Datasets', 'populationDataset', popDatasets);

  // 2. Module 1: Maternal & Child Healthcare Pilot Dataset
  const maternalProfiles = [
    {
      id: 'mch-demo-01',
      maternalCode: 'BHC-MCH-20261201-000001',
      patientUserId,
      motherName: 'Lakshmi Prasanna (Synthetic Demo)',
      ageYears: 26,
      preferredLanguage: 'te',
      emergencyContact: '+91 98765 11101',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      villageName: 'Chinakakani',
      phcId: 'fac-phc-chinakakani',
      assignedAshaUserId: ashaUserId,
      assignedAnmUserId: anmUserId,
      assignedDoctorId: phcMoId,
      previousPregnancySummary: 'G2P1L1 — Previous normal delivery at PHC Chinakakani',
      consentGranted: true,
      consentRecordedAt: nowIso,
      riskStatus: 'HIGH_RISK_CLINICIAN_TAGGED',
      status: 'ACTIVE',
      isSyntheticDemo: true,
    },
    {
      id: 'mch-demo-02',
      maternalCode: 'BHC-MCH-20261201-000002',
      patientUserId: 'seed-user-patient-02',
      motherName: 'Anusha Kumari (Synthetic Demo)',
      ageYears: 24,
      preferredLanguage: 'te',
      emergencyContact: '+91 98765 11102',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      villageName: 'Chinakakani',
      phcId: 'fac-phc-chinakakani',
      assignedAshaUserId: ashaUserId,
      assignedAnmUserId: anmUserId,
      assignedDoctorId: phcMoId,
      previousPregnancySummary: 'G1P0 — Routine antenatal care',
      consentGranted: true,
      consentRecordedAt: nowIso,
      riskStatus: 'ROUTINE',
      status: 'ACTIVE',
      isSyntheticDemo: true,
    },
    {
      id: 'mch-demo-03',
      maternalCode: 'BHC-MCH-20261201-000003',
      patientUserId: 'seed-user-patient-03',
      motherName: 'Padma Sri (Synthetic Demo)',
      ageYears: 28,
      preferredLanguage: 'hi',
      emergencyContact: '+91 98765 11103',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      villageName: 'Chinakakani',
      phcId: 'fac-phc-chinakakani',
      assignedAshaUserId: ashaUserId,
      assignedAnmUserId: anmUserId,
      assignedDoctorId: phcMoId,
      previousPregnancySummary: 'G1P0 — Delivered recently, PNC active',
      consentGranted: true,
      consentRecordedAt: nowIso,
      riskStatus: 'ROUTINE',
      status: 'ACTIVE',
      isSyntheticDemo: true,
    },
    {
      id: 'mch-demo-04',
      maternalCode: 'BHC-MCH-20261201-000004',
      patientUserId: 'seed-user-patient-04',
      motherName: 'Swathi Reddy (Synthetic Demo)',
      ageYears: 25,
      preferredLanguage: 'te',
      emergencyContact: '+91 98765 11104',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-pedakakani',
      villageName: 'Koppuravuru',
      phcId: 'fac-phc-pedakakani',
      assignedAshaUserId: ashaUserId,
      assignedAnmUserId: anmUserId,
      assignedDoctorId: phcMoId,
      previousPregnancySummary: 'G1P0 — Rural ANC outreach case',
      consentGranted: true,
      consentRecordedAt: nowIso,
      riskStatus: 'ROUTINE',
      status: 'ACTIVE',
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Maternal Profiles', 'maternalProfile', maternalProfiles);

  const pregnancies = [
    {
      id: 'preg-demo-01',
      maternalProfileId: 'mch-demo-01',
      maternalCode: 'BHC-MCH-20261201-000001',
      lmpDate: '2026-05-12',
      expectedDeliveryDate: '2027-02-16',
      eddConfirmedByClinician: true,
      gravida: 2,
      para: 1,
      clinicianRiskLevel: 'HIGH',
      riskClassificationBy: phcMoId,
      riskNotes: 'Mild gestational hypertension + Hb 8.8 g/dL reviewed by PHC Medical Officer; OBG specialist review arranged.',
      status: 'ONGOING',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      phcId: 'fac-phc-chinakakani',
      isSyntheticDemo: true,
    },
    {
      id: 'preg-demo-02',
      maternalProfileId: 'mch-demo-02',
      maternalCode: 'BHC-MCH-20261201-000002',
      lmpDate: '2026-06-20',
      expectedDeliveryDate: '2027-03-27',
      eddConfirmedByClinician: true,
      gravida: 1,
      para: 0,
      clinicianRiskLevel: 'LOW',
      status: 'ONGOING',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      phcId: 'fac-phc-chinakakani',
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Pregnancy Records', 'pregnancyRecord', pregnancies);

  const ancVisits = [
    {
      id: 'anc-demo-01',
      maternalProfileId: 'mch-demo-01',
      visitNumber: 3,
      visitDate: '2026-12-20',
      recordedByUserId: phcMoId,
      recordedByRole: 'PHC_MEDICAL_OFFICER',
      bpSystolic: 142,
      bpDiastolic: 92,
      weightKg: 61.4,
      haemoglobinGdL: 8.8,
      ultrasoundSummary: '28w singleton live foetus, normal AFI (Synthetic Demo)',
      nutritionCounsellingGiven: true,
      ttImmunizationStatus: 'TT-2 Completed',
      medicineRemindersJson: JSON.stringify(['IFA 100mg OD (Clinician prescribed)', 'Calcium 500mg BD']),
      abnormalMeasurementFlag: true,
      clinicianReviewed: true,
      notes: 'Scheduled CHC OBG tele-consultation & weekly BP check by ASHA.',
      status: 'COMPLETED',
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Antenatal Visits', 'antenatalVisit', ancVisits);

  const childProfiles = [
    {
      id: 'chd-demo-01',
      childCode: 'BHC-CHD-20261201-000001',
      maternalProfileId: 'mch-demo-03',
      guardianUserId: patientUserId,
      childName: 'Baby Aarav (Synthetic Demo)',
      dateOfBirth: '2026-09-14',
      gender: 'M',
      birthWeightKg: 3.1,
      phcId: 'fac-phc-chinakakani',
      assignedAshaUserId: ashaUserId,
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      villageName: 'Chinakakani',
      guardianConsentGranted: true,
      status: 'ACTIVE',
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Child Profiles', 'childProfile', childProfiles);

  const childImmunizations = [
    {
      id: 'imm-demo-01',
      childProfileId: 'chd-demo-01',
      vaccineName: 'Pentavalent + OPV + Rota',
      doseNumber: '10 Weeks Dose 2',
      dueDate: '2026-11-23',
      administeredDate: '2026-11-24',
      administeredByUserId: anmUserId,
      phcId: 'fac-phc-chinakakani',
      status: 'COMPLETED',
      isSyntheticDemo: true,
    },
    {
      id: 'imm-demo-02',
      childProfileId: 'chd-demo-01',
      vaccineName: 'Pentavalent + OPV + fIPV',
      doseNumber: '14 Weeks Dose 3',
      dueDate: '2026-12-26',
      administeredDate: null,
      phcId: 'fac-phc-chinakakani',
      status: 'OVERDUE',
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Child Immunizations', 'immunizationRecord', childImmunizations);

  // 3. Module 2: Mobile Medical Units (2 Pilot MMUs + Teams + Camp + Inventory)
  const mmus = [
    {
      id: 'mmu-ap-gnt-01',
      unitCode: 'BHC-MMU-20261201-000001',
      name: 'Guntur Rural MMU-1 — Pedakakani Cluster (Synthetic Demo)',
      registrationNumber: 'SIM-AP-MMU-0701',
      operatingOrganization: 'Andhra Pradesh Rural Health Outreach Pilot (Demo)',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-pedakakani',
      driverName: 'K. Venkatesh (Demo Driver)',
      driverPhone: '+91 98765 55001',
      servicesJson: JSON.stringify(['GENERAL_OPD', 'MATERNAL_ANC', 'BLOOD_SUGAR_HB', 'IMMUNIZATION']),
      equipmentJson: JSON.stringify(['Portable ECG', 'Point-of-care Hb & Glucose', 'Cold Chain Vaccine Box']),
      maintenanceStatus: 'OK',
      operationalStatus: 'AVAILABLE',
      currentLat: 16.3652,
      currentLng: 80.4914,
      workingHoursWindow: '08:30-17:00',
      trackingActive: false,
      isSyntheticDemo: true,
    },
    {
      id: 'mmu-ap-gnt-02',
      unitCode: 'BHC-MMU-20261201-000002',
      name: 'Guntur Rural MMU-2 — Mangalagiri-Tenali Cluster (Synthetic Demo)',
      registrationNumber: 'SIM-AP-MMU-0702',
      operatingOrganization: 'Andhra Pradesh Rural Health Outreach Pilot (Demo)',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      driverName: 'M. Ramesh (Demo Driver)',
      driverPhone: '+91 98765 55002',
      servicesJson: JSON.stringify(['GENERAL_OPD', 'CHILD_GROWTH', 'DIAGNOSTICS']),
      equipmentJson: JSON.stringify(['Digital Weighing & Infantometer', 'BP Apparatus', 'Sample Cooler']),
      maintenanceStatus: 'OK',
      operationalStatus: 'ON_CAMP',
      currentLat: 16.4421,
      currentLng: 80.5112,
      workingHoursWindow: '08:30-17:00',
      trackingActive: true,
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Mobile Medical Units', 'mobileMedicalUnit', mmus);

  const mmuInventory = [
    { id: 'mmu-inv-01', unitId: 'mmu-ap-gnt-01', medicineName: 'Paracetamol 500mg Tablets', batchNumber: 'MMU-PCM-2604', expiryDate: '2027-08-30', quantity: 240, reorderLevel: 40, status: 'AVAILABLE', isSyntheticDemo: true },
    { id: 'mmu-inv-02', unitId: 'mmu-ap-gnt-01', medicineName: 'Iron + Folic Acid (IFA) Tablets', batchNumber: 'MMU-IFA-2609', expiryDate: '2027-10-15', quantity: 180, reorderLevel: 30, status: 'AVAILABLE', isSyntheticDemo: true },
    { id: 'mmu-inv-03', unitId: 'mmu-ap-gnt-02', medicineName: 'ORS Oral Rehydration Sachets', batchNumber: 'MMU-ORS-2611', expiryDate: '2027-11-20', quantity: 22, reorderLevel: 25, status: 'LOW_STOCK', isSyntheticDemo: true },
  ];
  await seedCollection(ctx, 'MMU Medicine Inventory', 'mobileClinicInventory', mmuInventory);

  const camps = [
    {
      id: 'camp-demo-koppuravuru-01',
      campCode: 'BHC-CMP-20261201-000001',
      title: 'Koppuravuru Underserved Village Health & ANC Camp (Demo)',
      unitId: 'mmu-ap-gnt-01',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-pedakakani',
      villageId: 'vlg-koppuravuru',
      villageName: 'Koppuravuru',
      latitude: 16.3652,
      longitude: 80.4914,
      campDate: '2026-12-30',
      startTime: '09:30',
      endTime: '15:30',
      servicesJson: JSON.stringify(['GENERAL_OPD', 'MATERNAL_ANC', 'IMMUNIZATION', 'LAB_SCREENING']),
      expectedSlots: 80,
      registeredCount: 12,
      completedCount: 8,
      notificationChannelsJson: JSON.stringify({ inApp: 'DELIVERED', sms: 'NOT_CONFIGURED', fcm: 'NOT_CONFIGURED', languages: ['en', 'hi', 'te'] }),
      status: 'SCHEDULED',
      createdByUserId: phcMoId,
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Village Medical Camps', 'medicalCamp', camps);

  // 4. Module 3: Verified Specialist Profiles & Seed Referral
  const specialists = [
    {
      id: 'spl-obg-guntur-01',
      doctorCode: 'HPR-DEMO-AP-OBG-01',
      userId: doctorId,
      name: 'Dr. Madhavi Latha, MD (OBG) — District Hospital Guntur (Demo)',
      qualifications: 'MBBS, MD (Obstetrics & Gynaecology)',
      specialty: 'Obstetrics and Gynaecology',
      institutionId: 'fac-dh-guntur',
      institutionName: 'Government General Hospital, Guntur (Pilot Demo)',
      languagesJson: JSON.stringify(['Telugu', 'English', 'Hindi']),
      availabilitySummary: 'Mon–Sat 10:00–13:00 (Telemedicine & Urgent PHC Referrals)',
      verificationStatus: 'VERIFIED_SYNTHETIC_DEMO',
      acceptingReferrals: true,
      isSyntheticDemo: true,
    },
    {
      id: 'spl-card-guntur-01',
      doctorCode: 'HPR-DEMO-AP-CRD-02',
      userId: doctorId,
      name: 'Dr. Srinivas Murthy, DM (Cardiology) — CHC Tenali Hub (Demo)',
      qualifications: 'MBBS, MD, DM (Cardiology)',
      specialty: 'Cardiology',
      institutionId: 'fac-chc-tenali',
      institutionName: 'CHC Tenali Specialist Wing (Pilot Demo)',
      languagesJson: JSON.stringify(['Telugu', 'English']),
      availabilitySummary: 'Tue/Thu/Sat 11:00–16:00',
      verificationStatus: 'VERIFIED_SYNTHETIC_DEMO',
      acceptingReferrals: true,
      isSyntheticDemo: true,
    },
    {
      id: 'spl-paed-guntur-01',
      doctorCode: 'HPR-DEMO-AP-PED-03',
      userId: doctorId,
      name: 'Dr. Karthikeya Varma, MD (Paediatrics) — GGH Guntur (Demo)',
      qualifications: 'MBBS, MD (Paediatrics)',
      specialty: 'Paediatrics',
      institutionId: 'fac-dh-guntur',
      institutionName: 'Government General Hospital, Guntur (Pilot Demo)',
      languagesJson: JSON.stringify(['Telugu', 'Hindi', 'English']),
      availabilitySummary: 'Mon–Fri 09:30–14:30',
      verificationStatus: 'VERIFIED_SYNTHETIC_DEMO',
      acceptingReferrals: true,
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Specialist Profiles', 'specialistProfile', specialists);

  const referrals = [
    {
      id: 'splref-demo-01',
      referralCode: 'BHC-SPL-20261224-000001',
      patientUserId,
      patientLabel: 'Lakshmi Prasanna (BHC-MCH-20261201-000001)',
      referringDoctorId: phcMoId,
      referringFacilityId: 'fac-phc-chinakakani',
      specialistId: 'spl-obg-guntur-01',
      department: 'Obstetrics and Gynaecology',
      urgency: 'URGENT',
      chiefComplaint: '28w pregnancy with BP 142/92 mmHg & Hb 8.8 g/dL requiring OBG specialist plan.',
      clinicianApprovedNotes: 'Reviewed by PHC Medical Officer; patient consent recorded.',
      sharedRecordIdsJson: JSON.stringify(['anc-demo-01']),
      consentGranted: true,
      consentRecordedAt: nowIso,
      preferredLanguage: 'te',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      status: 'ACCEPTED',
      auditHistoryJson: JSON.stringify([
        { status: 'SUBMITTED', at: nowIso, by: phcMoId, note: 'Referred from PHC Chinakakani' },
        { status: 'ACCEPTED', at: nowIso, by: doctorId, note: 'Accepted by OBG Specialist (Demo)' },
      ]),
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Specialist Referrals', 'specialistReferral', referrals);

  // 5. Module 5: 14-Day Public Health Surveillance Historical Baseline + Recent Spike Signal
  const pheEvents: any[] = [];
  const baseDateMs = Date.now() - 14 * 86400_000;
  for (let i = 0; i < 14; i++) {
    const dt = new Date(baseDateMs + i * 86400_000).toISOString().split('T')[0];
    const isSpikeDay = i >= 12;
    pheEvents.push({
      id: `phe-demo-feb-${String(i + 1).padStart(2, '0')}`,
      eventCode: `BHC-PHE-202612${String(10 + i).padStart(2, '0')}-000001`,
      category: 'FEBRILE_ILLNESS',
      caseClassification: isSpikeDay ? 'CLINICIAN_SUSPECTED' : 'CLINICIAN_CONFIRMED',
      verificationStatus: isSpikeDay ? 'PENDING_LAB_OR_CLINICIAN_CONFIRMATION' : 'CLINICIAN_VERIFIED',
      caseCount: isSpikeDay ? 14 : 3 + (i % 2),
      reportingFacilityId: 'fac-phc-chinakakani',
      stateCode: 'AP',
      districtId: 'dist-ap-guntur',
      mandalId: 'mnd-ap-mangalagiri',
      reportedDate: dt,
      dataSource: 'PHC_CLINICAL_DESK',
      reportingOfficerId: phcMoId,
      investigationStatus: isSpikeDay ? 'UNDER_REVIEW' : 'NONE',
      completenessScorePct: 95,
      isSyntheticDemo: true,
    });
  }
  await seedCollection(ctx, 'Public Health Surveillance Events', 'publicHealthEvent', pheEvents);
}
