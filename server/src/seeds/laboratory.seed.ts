import { compactDateStr, dateOffsetStr, SeedContext, seedCollection, syncCounterFloor } from './seedUtils.js';

const LAB_CITIES = [
  { city: 'Hyderabad', state: 'Telangana' },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  { city: 'Vijayawada', state: 'Andhra Pradesh' },
  { city: 'Tirupati', state: 'Andhra Pradesh' },
  { city: 'Guntur', state: 'Andhra Pradesh' },
  { city: 'Bengaluru', state: 'Karnataka' },
  { city: 'Gurugram', state: 'Haryana' },
  { city: 'Mumbai', state: 'Maharashtra' },
];

const TEST_CATALOG_BASE = [
  { name: 'Complete Blood Count (CBC)', category: 'Complete Blood Count', price: 350, sampleType: 'EDTA Whole Blood', param: 'Hemoglobin', value: '14.2', unit: 'g/dL', range: '13.0 - 17.0', flag: 'NORMAL' },
  { name: 'Fasting Blood Glucose', category: 'Blood Glucose', price: 150, sampleType: 'Fluoride Plasma', param: 'Fasting Plasma Glucose', value: '136', unit: 'mg/dL', range: '70 - 99', flag: 'HIGH' },
  { name: 'HbA1c (Glycated Hemoglobin)', category: 'HbA1c', price: 480, sampleType: 'EDTA Whole Blood', param: 'HbA1c', value: '7.1', unit: '%', range: '4.0 - 5.6', flag: 'HIGH' },
  { name: 'Comprehensive Lipid Profile', category: 'Lipid Profile', price: 650, sampleType: 'Serum', param: 'LDL Cholesterol', value: '118', unit: 'mg/dL', range: '< 100', flag: 'HIGH' },
  { name: 'Liver Function Test (LFT)', category: 'Liver Function Test', price: 550, sampleType: 'Serum', param: 'ALT (SGPT)', value: '32', unit: 'U/L', range: '7 - 56', flag: 'NORMAL' },
  { name: 'Kidney Function Test (KFT / RFT)', category: 'Kidney Function Test', price: 520, sampleType: 'Serum', param: 'Serum Creatinine', value: '0.9', unit: 'mg/dL', range: '0.7 - 1.3', flag: 'NORMAL' },
  { name: 'Thyroid Function Test (TSH, T3, T4)', category: 'Thyroid Function Test', price: 600, sampleType: 'Serum', param: 'TSH', value: '3.2', unit: 'mIU/L', range: '0.4 - 4.2', flag: 'NORMAL' },
  { name: 'Complete Urinalysis', category: 'Urinalysis', price: 180, sampleType: 'Urine Midstream', param: 'Urine Glucose', value: 'Negative', unit: 'Qual', range: 'Negative', flag: 'NORMAL' },
  { name: 'Serum Electrolyte Panel (Na, K, Cl)', category: 'Electrolyte Panel', price: 420, sampleType: 'Serum', param: 'Serum Potassium', value: '4.2', unit: 'mmol/L', range: '3.5 - 5.1', flag: 'NORMAL' },
  { name: 'Vitamin D (25-Hydroxy)', category: 'Vitamin D', price: 950, sampleType: 'Serum', param: '25-OH Vitamin D', value: '24', unit: 'ng/mL', range: '30 - 100', flag: 'LOW' },
  { name: 'Vitamin B12 Cyanocobalamin', category: 'Vitamin B12', price: 780, sampleType: 'Serum', param: 'Vitamin B12', value: '310', unit: 'pg/mL', range: '200 - 900', flag: 'NORMAL' },
];

export async function seedLaboratoryEcosystem(ctx: SeedContext): Promise<void> {
  // 1. Seed 10 fictional diagnostic laboratories
  const labPayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.counts.labs; i++) {
    const num = i + 1;
    const loc = LAB_CITIES[i % LAB_CITIES.length];
    labPayloads.push({
      id: `seed-lab-${String(num).padStart(3, '0')}`,
      name: i === 0 ? 'Vijaya Central NABL Demo Diagnostics' : `${loc.city} Diagnostics & Pathology Demo #${num}`,
      licenseNumber: i === 0 ? 'NABL-MC-4910-TS' : `NABL-DEMO-${2021 + (i % 4)}-${num}`,
      address: `Plot ${12 + num}, Medical Diagnostics Lane, ${loc.city}`,
      city: loc.city,
      state: loc.state,
      phone: `+91 40 2990 ${String(2000 + num)}`,
      operatingHours: '06:30 AM - 08:30 PM',
      nablAccredited: true,
      homeCollection: true,
      rating: Number((4.6 + (i % 4) * 0.1).toFixed(1)),
      lat: 17.42 + (i % 5) * 0.05,
      lng: 78.44 + (i % 5) * 0.05,
      isSyntheticDemo: true,
    });
  }
  ctx.labs = await seedCollection(ctx, 'Laboratories', 'diagnosticLaboratory', labPayloads);
  const primaryLab = ctx.labs[0];

  const labAdminUser = ctx.coreUsers['laboratory@bharathealth.in'];
  const labTechUser = ctx.coreUsers['tech@bharathealth.in'];
  const labStaffLinks: Record<string, any>[] = [];
  if (labAdminUser) {
    labStaffLinks.push({ id: 'seed-labstaff-admin', userId: labAdminUser.id, laboratoryId: primaryLab.id, designation: 'Chief Pathologist (Demo)', isSyntheticDemo: true });
  }
  if (labTechUser) {
    labStaffLinks.push({ id: 'seed-labstaff-tech', userId: labTechUser.id, laboratoryId: primaryLab.id, designation: 'Senior Lab Technician (Demo)', isSyntheticDemo: true });
  }
  if (labStaffLinks.length > 0) {
    await seedCollection(ctx, 'Lab Staff', 'laboratoryStaff', labStaffLinks);
  }

  // 2. Seed 40 diagnostic test catalog entries
  const testPayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.counts.diagnosticTests; i++) {
    const base = TEST_CATALOG_BASE[i % TEST_CATALOG_BASE.length];
    const variant = Math.floor(i / TEST_CATALOG_BASE.length);
    const lab = ctx.labs[i % ctx.labs.length];
    testPayloads.push({
      id: `seed-test-${String(i + 1).padStart(3, '0')}`,
      laboratoryId: i < TEST_CATALOG_BASE.length ? primaryLab.id : lab.id,
      testName: variant === 0 ? base.name : `${base.name} — Panel ${variant + 1}`,
      category: base.category,
      sampleType: base.sampleType,
      priceINR: base.price + variant * 50,
      turnaroundTime: variant === 0 ? '4-6 Hours' : 'Same Day',
      description: `Synthetic diagnostic test catalog fixture (${base.category}).`,
      isSyntheticDemo: true,
    });
  }
  ctx.diagnosticTests = await seedCollection(ctx, 'Diagnostic Tests', 'diagnosticTest', testPayloads);

  // 3. Seed 100 diagnostic requests (`BHC-REQ-...`) across workflow stages
  const reqPayloads: Record<string, any>[] = [];
  const samplePayloads: Record<string, any>[] = [];
  const reportPayloads: Record<string, any>[] = [];
  const resultEntries: Record<string, any>[] = [];
  const versionPayloads: Record<string, any>[] = [];

  for (let i = 0; i < ctx.counts.diagnosticRequests; i++) {
    const num = i + 1;
    const pat = ctx.patients[i % ctx.patients.length];
    const doc = ctx.doctors[i % ctx.doctors.length];
    const test = ctx.diagnosticTests[i % ctx.diagnosticTests.length];
    const baseTpl = TEST_CATALOG_BASE[i % TEST_CATALOG_BASE.length];
    const lab = ctx.labs[i % ctx.labs.length];
    const con = ctx.consultations[i % Math.max(1, ctx.consultations.length)] || null;
    const schedDate = dateOffsetStr(-1 - (i % 20));
    const compact = compactDateStr(schedDate);
    const hasReport = i < ctx.counts.diagnosticReports;
    const hasSample = i < ctx.counts.samples;

    let sampleStatus = 'ORDERED';
    if (hasReport) sampleStatus = 'REPORT_READY';
    else if (hasSample) sampleStatus = i % 2 === 0 ? 'PROCESSING' : 'COLLECTED';

    const reqNumber = `BHC-REQ-${compact}-${String(num).padStart(6, '0')}`;
    const smpNumber = hasSample ? `BHC-SMP-${compact}-${String(num).padStart(6, '0')}` : null;
    const bookingId = `seed-lreq-${String(num).padStart(3, '0')}`;

    reqPayloads.push({
      id: bookingId,
      bookingRef: reqNumber,
      patientId: pat.id,
      laboratoryId: lab.id,
      testId: test.id,
      doctorId: doc.id,
      consultationId: con?.id || null,
      collectionType: i % 3 === 0 ? 'Home Collection' : 'Lab Visit',
      scheduledDate: schedDate,
      scheduledTime: '08:30 AM',
      sampleStatus,
      sampleId: smpNumber,
      sampleBarcode: smpNumber,
      technicianName: labTechUser?.fullName || 'Demo Lab Technician',
      totalAmount: test.priceINR,
      paymentStatus: hasReport ? 'Paid' : 'Pending',
      isSyntheticDemo: true,
    });

    if (hasSample && smpNumber) {
      const sampleId = `seed-smp-${String(num).padStart(3, '0')}`;
      samplePayloads.push({
        id: sampleId,
        bookingId,
        sampleNumber: smpNumber,
        sampleType: test.sampleType || 'Serum',
        collectedBy: labTechUser?.fullName || 'Demo Lab Technician',
        collectedAt: new Date(`${schedDate}T09:00:00.000Z`),
        status: hasReport ? 'PROCESSED' : sampleStatus,
        isSyntheticDemo: true,
      });
    }

    if (hasReport) {
      const reportId = `seed-rep-${String(num).padStart(3, '0')}`;
      const reportNumber = `BHC-LAB-${compact}-${String(num).padStart(6, '0')}`;
      const hasCorrection = num <= 5;
      reportPayloads.push({
        id: reportId,
        reportNumber,
        bookingId,
        labRequestId: bookingId,
        sampleId: smpNumber,
        patientId: pat.id,
        laboratoryId: lab.id,
        doctorId: doc.id,
        hospitalId: doc.hospitalId,
        consultationId: con?.id || null,
        testName: test.testName,
        sampleType: test.sampleType || 'Serum',
        reportDate: schedDate,
        summaryNotes: `Synthetic demo result for ${test.testName}. Please correlate clinically.`,
        fileUrl: `/api/lab/reports/structured/${reportId}`,
        fileName: `${reportNumber}.pdf`,
        mimeType: 'application/pdf',
        status: 'PUBLISHED',
        recordVersion: hasCorrection ? 2 : 1,
        verificationToken: `BHC-VRF-SEED-LAB-${String(num).padStart(5, '0')}`,
        verifiedBy: labAdminUser?.fullName || 'Dr. Padma Rao (Demo Pathologist)',
        publishedAt: new Date(`${schedDate}T16:30:00.000Z`),
        isSyntheticDemo: true,
      });

      resultEntries.push({
        id: `seed-repres-${String(num).padStart(3, '0')}`,
        reportId,
        parameterName: baseTpl.param,
        observedValue: baseTpl.value,
        unit: baseTpl.unit,
        referenceRange: baseTpl.range,
        flag: baseTpl.flag,
        isSyntheticDemo: true,
      });

      versionPayloads.push({
        id: `seed-repver-${String(num).padStart(3, '0')}-v1`,
        reportId,
        versionNumber: 1,
        correctionReason: 'Initial verified publication',
        editedBy: labAdminUser?.fullName || 'Demo Pathologist',
        snapshotJson: JSON.stringify({ summary: 'Initial verified laboratory values', value: baseTpl.value }),
        isSyntheticDemo: true,
      });
    }
  }

  ctx.testBookings = await seedCollection(ctx, 'Diagnostic Requests', 'testBooking', reqPayloads);
  ctx.samples = await seedCollection(ctx, 'Lab Samples', 'sample', samplePayloads);
  ctx.diagnosticReports = await seedCollection(ctx, 'Diagnostic Reports', 'diagnosticReport', reportPayloads);
  await seedCollection(ctx, 'Report Results', 'reportResultEntry', resultEntries);
  await seedCollection(ctx, 'Report Versions', 'reportVersion', versionPayloads);

  await syncCounterFloor('LAB_REQUEST', compactDateStr(dateOffsetStr(0)), 150);
  await syncCounterFloor('SAMPLE', compactDateStr(dateOffsetStr(0)), 150);
  await syncCounterFloor('DIAGNOSTIC_REPORT', compactDateStr(dateOffsetStr(0)), 150);
}
