import { dateOffsetStr, SeedContext, seedCollection } from './seedUtils.js';

const STAFF_ROLES = [
  { role: 'NURSE', designation: 'Staff Nurse (Demo)' },
  { role: 'HOSPITAL_RECEPTIONIST', designation: 'OPD Receptionist (Demo)' },
  { role: 'LAB_STAFF', designation: 'Laboratory Technician (Demo)' },
  { role: 'PHARMACIST', designation: 'Hospital Pharmacist (Demo)' },
  { role: 'HOSPITAL_ADMIN', designation: 'Unit Administrator (Demo)' },
  { role: 'HOSPITAL_STAFF', designation: 'Emergency & Casualty Coordinator (Demo)' },
  { role: 'HOSPITAL_STAFF', designation: 'Billing & Accounts Desk (Demo)' },
];

export async function seedOperationsEmergencyAndBilling(ctx: SeedContext): Promise<void> {
  // 1. Seed 50 hospital staff members across roles + shift schedules
  const staffHrPayloads: Record<string, any>[] = [];
  const staffLinkPayloads: Record<string, any>[] = [];
  const shiftPayloads: Record<string, any>[] = [];

  for (let i = 0; i < ctx.counts.hospitalStaff; i++) {
    const num = i + 1;
    const hosp = ctx.hospitals[i % ctx.hospitals.length];
    const roleMeta = STAFF_ROLES[i % STAFF_ROLES.length];
    const deptNames = ['General Medicine', 'Cardiology', 'Emergency Medicine', 'Pediatrics', 'Pathology', 'Pharmacy Counter'];
    const dept = deptNames[i % deptNames.length];
    const empCode = `EMP-DEMO-${String(num).padStart(4, '0')}`;
    const staffId = `seed-hr-${String(num).padStart(3, '0')}`;

    staffHrPayloads.push({
      id: staffId,
      hospitalId: hosp.id,
      employeeCode: empCode,
      fullName: `Staff Member ${num} — ${roleMeta.designation.split(' ')[0]} (Demo)`,
      role: roleMeta.role,
      department: dept,
      designation: roleMeta.designation,
      shiftType: i % 3 === 0 ? 'MORNING' : i % 3 === 1 ? 'EVENING' : 'NIGHT',
      baseSalaryINR: 28000 + (i % 6) * 4500,
      status: 'ACTIVE',
      isSyntheticDemo: true,
    });

    const coreUser =
      i === 0
        ? ctx.coreUsers['staff@aiims-hyd.in']
        : i === 1
          ? ctx.coreUsers['receptionist@aiims-hyd.in']
          : i === 2
            ? ctx.coreUsers['nurse@aiims-hyd.in']
            : null;
    if (coreUser) {
      staffLinkPayloads.push({
        id: `seed-hstaff-${num}`,
        userId: coreUser.id,
        hospitalId: hosp.id,
        department: dept,
        designation: roleMeta.designation,
        shift: 'Day',
        isSyntheticDemo: true,
      });
    }

    shiftPayloads.push({
      id: `seed-shift-${String(num).padStart(3, '0')}`,
      hospitalId: hosp.id,
      staffId,
      employeeName: staffHrPayloads[staffHrPayloads.length - 1].fullName,
      department: dept,
      shiftDate: dateOffsetStr(i % 7),
      shiftWindow: i % 3 === 0 ? '08:00 AM - 04:00 PM' : i % 3 === 1 ? '04:00 PM - 12:00 AM' : '12:00 AM - 08:00 AM',
      status: 'ASSIGNED',
      isSyntheticDemo: true,
    });
  }
  ctx.hospitalStaffRecords = await seedCollection(ctx, 'Hospital Staff', 'hRStaffRecord', staffHrPayloads);
  if (staffLinkPayloads.length > 0) {
    await seedCollection(ctx, 'Hospital Staff', 'hospitalStaff', staffLinkPayloads);
  }
  await seedCollection(ctx, 'Staff Shifts', 'staffShift', shiftPayloads);

  // 2. Seed Wards, Rooms, and Beds (AVAILABLE, OCCUPIED, RESERVED, MAINTENANCE)
  const wardPayloads: Record<string, any>[] = [];
  const roomPayloads: Record<string, any>[] = [];
  for (let hIdx = 0; hIdx < ctx.hospitals.length; hIdx++) {
    const hosp = ctx.hospitals[hIdx];
    const wGenId = `seed-ward-${hosp.id}-gen`;
    const wIcuId = `seed-ward-${hosp.id}-icu`;
    wardPayloads.push(
      { id: wGenId, hospitalId: hosp.id, name: 'General Medicine Ward (Demo)', code: 'W-GEN', wardType: 'GENERAL', floor: '1st Floor', capacity: 20, isSyntheticDemo: true },
      { id: wIcuId, hospitalId: hosp.id, name: 'Intensive Care Unit (Demo)', code: 'W-ICU', wardType: 'ICU', floor: '2nd Floor', capacity: 10, isSyntheticDemo: true }
    );
    roomPayloads.push(
      { id: `seed-room-${hosp.id}-101`, hospitalId: hosp.id, wardId: wGenId, roomNumber: '101', roomType: 'GENERAL_BAY', capacity: 10, dailyRate: 1200, isSyntheticDemo: true },
      { id: `seed-room-${hosp.id}-201`, hospitalId: hosp.id, wardId: wIcuId, roomNumber: '201', roomType: 'ICU_BAY', capacity: 5, dailyRate: 4500, isSyntheticDemo: true }
    );
  }
  await seedCollection(ctx, 'Wards', 'ward', wardPayloads);
  await seedCollection(ctx, 'Rooms', 'room', roomPayloads);

  const bedPayloads: Record<string, any>[] = [];
  const activeAdmissionsCount = Math.min(ctx.counts.admissions, Math.floor(ctx.counts.beds * 0.45));
  for (let i = 0; i < ctx.counts.beds; i++) {
    const num = i + 1;
    const hosp = ctx.hospitals[i % ctx.hospitals.length];
    const isIcu = i % 4 === 0;
    const wardId = `seed-ward-${hosp.id}-${isIcu ? 'icu' : 'gen'}`;
    const roomId = `seed-room-${hosp.id}-${isIcu ? '201' : '101'}`;
    const isOccupied = i < activeAdmissionsCount;
    const status = isOccupied ? 'OCCUPIED' : i % 9 === 0 ? 'MAINTENANCE' : i % 7 === 0 ? 'RESERVED' : 'AVAILABLE';

    bedPayloads.push({
      id: `seed-bed-${String(num).padStart(3, '0')}`,
      hospitalId: hosp.id,
      wardId,
      roomId,
      bedNumber: `${isIcu ? 'ICU' : 'GEN'}-${String(num).padStart(3, '0')}`,
      bedType: isIcu ? 'ICU_VENTILATOR' : 'SEMI_ELECTRIC',
      dailyTariff: isIcu ? 4500 : 1200,
      status,
      isSyntheticDemo: true,
    });
  }
  ctx.beds = await seedCollection(ctx, 'Beds', 'bed', bedPayloads);

  // 3. Seed unique non-overlapping Admissions + Discharges
  const admPayloads: Record<string, any>[] = [];
  const dischargePayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.counts.admissions; i++) {
    const num = i + 1;
    const isDischarged = i >= activeAdmissionsCount;
    const bed = ctx.beds[i % ctx.beds.length];
    const pat = ctx.patients[i % ctx.patients.length];
    const doc = ctx.doctors[i % ctx.doctors.length];
    const admId = `seed-adm-${String(num).padStart(3, '0')}`;

    admPayloads.push({
      id: admId,
      admissionNumber: `ADM-2026-${String(num).padStart(4, '0')}`,
      patientId: pat.id,
      hospitalId: bed.hospitalId,
      doctorId: doc.id,
      bedId: bed.id,
      diagnosis: 'Synthetic inpatient observation & care demo fixture',
      reason: 'Synthetic inpatient observation & care demo fixture',
      admissionStatus: isDischarged ? 'DISCHARGED' : 'ADMITTED',
      status: isDischarged ? 'DISCHARGED' : 'ADMITTED',
      admittedAt: new Date(`${dateOffsetStr(-3 - (i % 10))}T09:30:00.000Z`),
      ...(isDischarged ? { dischargedAt: new Date(`${dateOffsetStr(-1)}T16:00:00.000Z`) } : {}),
      isSyntheticDemo: true,
    });

    if (isDischarged) {
      dischargePayloads.push({
        id: `seed-dis-${String(num).padStart(3, '0')}`,
        admissionId: admId,
        patientId: pat.id,
        hospitalId: bed.hospitalId,
        doctorId: doc.id,
        dischargeSummary: 'Synthetic demonstration discharge summary — stable for home follow-up.',
        followUpDate: dateOffsetStr(7),
        isSyntheticDemo: true,
      });
    }
  }
  ctx.admissions = await seedCollection(ctx, 'Admissions', 'admission', admPayloads);
  if (dischargePayloads.length > 0) {
    await seedCollection(ctx, 'Discharges', 'discharge', dischargePayloads);
  }

  // 4. Seed 15 fictional ambulances + 20 simulated emergency requests
  const ambProviders = [
    {
      id: 'seed-ambprov-001',
      name: 'EMRI 108 Demo Fleet Services',
      registrationNumber: 'DEMO-AMB-PROV-001',
      city: 'Hyderabad',
      state: 'Telangana',
      verified: true,
      isSyntheticDemo: true,
    },
    {
      id: 'seed-ambprov-002',
      name: 'Andhra Coastal Emergency Demo Trust',
      registrationNumber: 'DEMO-AMB-PROV-002',
      city: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      verified: true,
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Emergency Fleet', 'ambulanceProvider', ambProviders);

  const ambDriverUsers = ctx.coreUsers['ambulance@bharathealth.in'];
  const driverItems = [
    {
      id: 'seed-ambdrv-001',
      userId: ambDriverUsers?.id || 'seed-user-ambulance',
      providerId: 'seed-ambprov-001',
      fullName: 'Raju Yadav (Demo Driver)',
      phone: '+91 98765 00012',
      licenseNumber: 'DL-TS-DEMO-9012',
      isVerified: true,
      isSyntheticDemo: true,
    },
  ];
  await seedCollection(ctx, 'Emergency Fleet', 'ambulanceDriver', driverItems);

  const ambPayloads: Record<string, any>[] = [];
  const vehicleTypes = ['ALS (Advanced Life Support)', 'BLS (Basic Life Support)', 'Cardiac ICU Ambulance', 'Neonatal Transport'];
  const ambStatuses = ['AVAILABLE', 'AVAILABLE', 'ON_TRIP', 'DISPATCHED', 'MAINTENANCE'];
  for (let i = 0; i < ctx.counts.ambulances; i++) {
    const num = i + 1;
    const hosp = ctx.hospitals[i % ctx.hospitals.length];
    const reg = `AP-39-DEMO-${String(1000 + num)}`;
    ambPayloads.push({
      id: `seed-amb-${String(num).padStart(3, '0')}`,
      providerId: hosp.state === 'Andhra Pradesh' ? 'seed-ambprov-002' : 'seed-ambprov-001',
      hospitalId: hosp.id,
      driverId: 'seed-ambdrv-001',
      vehicleNumber: reg,
      vehicleType: vehicleTypes[i % vehicleTypes.length],
      driverName: `Demo Driver #${num}`,
      driverPhone: `+91 99000 ${String(20000 + num).slice(-5)}`,
      status: ambStatuses[i % ambStatuses.length],
      isOnline: i % 5 !== 4,
      lat: hosp.lat + (i % 4) * 0.015,
      lng: hosp.lng + (i % 4) * 0.015,
      isSimulatedTracking: true,
      isSyntheticDemo: true,
    });
  }
  ctx.ambulances = await seedCollection(ctx, 'Ambulances', 'ambulance', ambPayloads);

  const emerPayloads: Record<string, any>[] = [];
  const emerStates = ['COMPLETED', 'DISPATCHED', 'EN_ROUTE', 'REQUESTED', 'CANCELLED'];
  for (let i = 0; i < ctx.counts.emergencyRequests; i++) {
    const num = i + 1;
    const pat = ctx.patients[i % ctx.patients.length];
    const amb = ctx.ambulances[i % ctx.ambulances.length];
    const hosp = ctx.hospitals[i % ctx.hospitals.length];
    emerPayloads.push({
      id: `seed-emer-${String(num).padStart(3, '0')}`,
      requestRef: `SOS-DEMO-${String(num).padStart(4, '0')}`,
      userId: pat.userId,
      hospitalId: hosp.id,
      assignedAmbulanceId: amb.id,
      patientName: `Synthetic Emergency Case #${num}`,
      emergencyType: i % 3 === 0 ? 'Cardiac Triage Simulation' : i % 3 === 1 ? 'Trauma Stabilization Simulation' : 'Respiratory Support Simulation',
      severity: i % 4 === 0 ? 'CRITICAL' : 'HIGH',
      pickupAddress: `Synthetic Location Sector ${num}, ${hosp.city}`,
      lat: hosp.lat + 0.02,
      lng: hosp.lng + 0.02,
      state: emerStates[i % emerStates.length],
      isSimulatedDispatch: true,
      isSyntheticDemo: true,
    });
  }
  ctx.emergencyRequests = await seedCollection(ctx, 'Emergency Requests', 'emergencyRequest', emerPayloads);

  // 5. Seed 150 billing invoices linked to seeded consultations, tests, Rx & admissions (Zero Payment Gateways / Demonstration Statuses Only)
  const invPayloads: Record<string, any>[] = [];
  const invItemsPayloads: Record<string, any>[] = [];
  const invStatuses = ['PAID_SIMULATED', 'PAID_SIMULATED', 'PENDING', 'CANCELLED', 'REFUNDED_SIMULATED'];

  for (let i = 0; i < ctx.counts.invoices; i++) {
    const num = i + 1;
    const pat = ctx.patients[i % ctx.patients.length];
    const hosp = ctx.hospitals[i % ctx.hospitals.length];
    const doc = ctx.doctors[i % ctx.doctors.length];
    const apt = ctx.appointments[i % Math.max(1, ctx.appointments.length)] || null;

    const mod = i % 4;
    const category = mod === 0 ? 'CONSULTATION' : mod === 1 ? 'DIAGNOSTIC' : mod === 2 ? 'PHARMACY' : 'ADMISSION';
    const subTotal = mod === 0 ? (doc.consultationFee || 500) : mod === 1 ? 650 : mod === 2 ? 380 : 4800;
    const discountAmount = i % 5 === 0 ? Math.round(subTotal * 0.1) : 0;
    const totalAmount = subTotal - discountAmount;
    const status = invStatuses[i % invStatuses.length];
    const paidAmount = status === 'PAID_SIMULATED' ? totalAmount : 0;
    const outstandingBalance = status === 'PENDING' ? totalAmount : 0;
    const invId = `seed-invb-${String(num).padStart(3, '0')}`;

    invPayloads.push({
      id: invId,
      invoiceNumber: `INV-DEMO-2026-${String(num).padStart(5, '0')}`,
      patientId: pat.id,
      hospitalId: hosp.id,
      doctorId: doc.id,
      appointmentId: mod === 0 ? apt?.id || null : null,
      category,
      subTotal,
      discountAmount,
      taxAmount: 0,
      totalAmount,
      insuranceCovered: 0,
      paidAmount,
      outstandingBalance,
      status,
      notes: `Demonstration ${category.toLowerCase()} invoice (${status}) — simulated counter ledger only, no real payment processing.`,
      isSyntheticDemo: true,
    });

    invItemsPayloads.push({
      id: `seed-invi-${String(num).padStart(3, '0')}`,
      invoiceId: invId,
      serviceCategory: category,
      description: `Synthetic ${category} Charge #${num} (Demo)`,
      quantity: 1,
      unitPrice: subTotal,
      totalPrice: subTotal,
      taxRate: 0,
      isSyntheticDemo: true,
    });
  }
  ctx.invoices = await seedCollection(ctx, 'Billing Invoices', 'invoice', invPayloads);
  await seedCollection(ctx, 'Billing Items', 'invoiceItem', invItemsPayloads);
}
