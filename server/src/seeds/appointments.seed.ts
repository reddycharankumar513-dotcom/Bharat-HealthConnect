import { compactDateStr, dateOffsetStr, SeedContext, seedCollection, syncCounterFloor } from './seedUtils.js';

const PRESCRIPTION_MED_TEMPLATES = [
  { name: 'Paracetamol 650mg Tablet', dosage: '650 mg', freq: '1-0-1 (SOS Fever)', duration: '3 Days', route: 'Oral', instructions: 'After food (Synthetic Demo Fixture)' },
  { name: 'Metformin 500mg SR Tablet', dosage: '500 mg', freq: '1-0-1 (With Meals)', duration: '30 Days', route: 'Oral', instructions: 'Monitor fasting blood glucose (Synthetic Demo Fixture)' },
  { name: 'Telmisartan 40mg Tablet', dosage: '40 mg', freq: '1-0-0 (Morning)', duration: '30 Days', route: 'Oral', instructions: 'Daily BP review advised (Synthetic Demo Fixture)' },
  { name: 'Atorvastatin 10mg Tablet', dosage: '10 mg', freq: '0-0-1 (Bedtime)', duration: '30 Days', route: 'Oral', instructions: 'Lipid control follow-up (Synthetic Demo Fixture)' },
  { name: 'Pantoprazole 40mg Tablet', dosage: '40 mg', freq: '1-0-0 (Before Breakfast)', duration: '14 Days', route: 'Oral', instructions: 'Take 30 mins prior to meal (Synthetic Demo Fixture)' },
  { name: 'Cetirizine 10mg Tablet', dosage: '10 mg', freq: '0-0-1 (Night)', duration: '5 Days', route: 'Oral', instructions: 'May cause mild drowsiness (Synthetic Demo Fixture)' },
  { name: 'Amoxicillin Clavulanate 625mg', dosage: '625 mg', freq: '1-0-1', duration: '5 Days', route: 'Oral', instructions: 'Complete prescribed duration (Synthetic Demo Fixture)' },
  { name: 'Levothyroxine 50mcg Tablet', dosage: '50 mcg', freq: '1-0-0 (Empty Stomach)', duration: '30 Days', route: 'Oral', instructions: 'Repeat TSH after 6 weeks (Synthetic Demo Fixture)' },
];

const JOURNEYS = [
  { complaint: 'General viral fever & body aches (Demo)', diagnosis: 'Acute Viral Syndrome — Demo', categoryMatch: 'General Medicine' },
  { complaint: 'Routine diabetes mellitus HbA1c review (Demo)', diagnosis: 'Type-2 Diabetes Follow-Up — Demo', categoryMatch: 'Endocrinology' },
  { complaint: 'Hypertension BP & medication checkup (Demo)', diagnosis: 'Essential Hypertension Stage 1 — Demo', categoryMatch: 'Cardiology' },
  { complaint: 'Right knee joint stiffness on stairs (Demo)', diagnosis: 'Mild Knee Osteoarthritis — Demo', categoryMatch: 'Orthopedics' },
  { complaint: 'Pediatric seasonal cough & immunization review (Demo)', diagnosis: 'Mild Pediatric URTI — Demo', categoryMatch: 'Pediatrics' },
  { complaint: 'Forearm mild itching rash (Demo)', diagnosis: 'Contact Dermatitis — Demo', categoryMatch: 'Dermatology' },
  { complaint: 'Acidity & post-meal bloating (Demo)', diagnosis: 'Gastritis / GERD — Demo', categoryMatch: 'Gastroenterology' },
  { complaint: 'Migraine headache & photophobia (Demo)', diagnosis: 'Episodic Migraine — Demo', categoryMatch: 'Neurology' },
];

const SLOTS = ['09:00 AM', '10:00 AM', '11:30 AM', '02:30 PM', '04:00 PM'];

export async function seedAppointmentsConsultationsAndRx(ctx: SeedContext): Promise<void> {
  const totalAppointments = ctx.counts.appointments;
  const totalConsultations = Math.min(totalAppointments, ctx.counts.consultations);
  const totalPrescriptions = Math.min(totalConsultations, ctx.counts.prescriptions);

  const apptItems: Record<string, any>[] = [];
  const usedKeys = new Set<string>();

  for (let i = 0; i < totalAppointments; i++) {
    const num = i + 1;
    const pat = ctx.patients[i % ctx.patients.length];
    const doc = ctx.doctors[i % ctx.doctors.length];
    const journey = JOURNEYS[i % JOURNEYS.length];
    const isCompleted = i < totalConsultations;
    const dayOffset = isCompleted ? -1 - (i % 25) : 1 + (i % 24);
    let dateStr = dateOffsetStr(dayOffset);
    let slot = SLOTS[i % SLOTS.length];

    // Ensure unique (doctorId, date, timeSlot) across synthetic appointments
    let guard = 0;
    while (usedKeys.has(`${doc.id}|${dateStr}|${slot}`) && guard < 40) {
      guard++;
      slot = SLOTS[(i + guard) % SLOTS.length];
      if (guard % SLOTS.length === 0) {
        dateStr = dateOffsetStr(dayOffset + Math.floor(guard / SLOTS.length) * (isCompleted ? -1 : 1));
      }
    }
    usedKeys.add(`${doc.id}|${dateStr}|${slot}`);

    let status = 'Completed';
    if (!isCompleted) {
      const mod = i % 5;
      status = mod === 0 ? 'Scheduled' : mod === 1 ? 'Confirmed' : mod === 2 ? 'Rescheduled' : mod === 3 ? 'Checked In' : 'Cancelled';
    }

    const compact = compactDateStr(dateStr);
    apptItems.push({
      id: `seed-apt-${String(num).padStart(3, '0')}`,
      appointmentNumber: `BHC-APT-${compact}-${String(num).padStart(6, '0')}`,
      queueTokenNumber: `OPD-${String(num).padStart(4, '0')}`,
      patientId: pat.id,
      doctorId: doc.id,
      hospitalId: doc.hospitalId,
      categoryId: doc.categoryId || null,
      departmentId: doc.departmentId || null,
      date: dateStr,
      timeSlot: slot,
      status,
      type: i % 4 === 1 ? 'Video Consultation' : i % 5 === 4 ? 'Follow-up' : 'In-Person',
      fee: doc.consultationFee || 500,
      paymentStatus: status === 'Cancelled' ? 'Refunded' : isCompleted ? 'Paid' : 'Pending',
      symptoms: journey.complaint,
      consultationNotes: isCompleted ? `Clinical evaluation completed. Plan: ${journey.diagnosis}. (Synthetic Demo)` : null,
      isSyntheticDemo: true,
    });
  }

  ctx.appointments = await seedCollection(ctx, 'Appointments', 'appointment', apptItems);

  // Completed consultations
  const completedApts = ctx.appointments.slice(0, totalConsultations);
  const consultPayloads: Record<string, any>[] = completedApts.map((apt, idx) => {
    const num = idx + 1;
    const journey = JOURNEYS[idx % JOURNEYS.length];
    return {
      id: `seed-con-${String(num).padStart(3, '0')}`,
      consultationNumber: `BHC-CON-${compactDateStr(apt.date)}-${String(num).padStart(6, '0')}`,
      appointmentId: apt.id,
      patientId: apt.patientId,
      doctorId: apt.doctorId,
      hospitalId: apt.hospitalId,
      chiefComplaint: apt.symptoms || journey.complaint,
      diagnosis: journey.diagnosis,
      clinicalNotes: `Non-clinical demonstration record: Vitals stable (BP 124/80, HR 76, SpO2 98%). ${journey.diagnosis}.`,
      vitalsJson: JSON.stringify({ bp: '124/80', hr: 76, spo2: 98, tempF: 98.4 }),
      followUpDate: dateOffsetStr(14 + (idx % 10)),
      isSyntheticDemo: true,
    };
  });

  ctx.consultations = await seedCollection(ctx, 'Consultations', 'consultation', consultPayloads);

  // Electronic prescriptions + prescription items
  const docUserMap = new Map(ctx.doctorUsers.map((u) => [u.id, u]));
  const docById = new Map(ctx.doctors.map((d) => [d.id, d]));

  const rxPayloads: Record<string, any>[] = [];
  const rxTarget = ctx.consultations.slice(0, totalPrescriptions);
  for (let idx = 0; idx < rxTarget.length; idx++) {
    const con = rxTarget[idx];
    const num = idx + 1;
    const apt = completedApts[idx];
    const doc = docById.get(con.doctorId);
    const docUser = doc ? docUserMap.get(doc.userId) : null;
    const statusChoice = idx < Math.floor(totalPrescriptions * 0.55) ? 'FULLY_DISPENSED' : idx < Math.floor(totalPrescriptions * 0.7) ? 'PARTIALLY_DISPENSED' : 'ISSUED';
    const compact = compactDateStr(apt?.date || '2026-12-10');

    rxPayloads.push({
      id: `seed-rx-${String(num).padStart(3, '0')}`,
      prescriptionNumber: `BHC-RX-${compact}-${String(num).padStart(6, '0')}`,
      consultationId: con.id,
      appointmentId: con.appointmentId,
      patientId: con.patientId,
      doctorId: con.doctorId,
      hospitalId: con.hospitalId,
      diagnosis: `${con.diagnosis} (Non-Clinical Demo Fixture)`,
      instructions: 'Synthetic demonstration prescription for functional testing only — not medical advice.',
      status: statusChoice,
      recordVersion: 1,
      verificationToken: `BHC-VRF-SEED-RX-${String(num).padStart(5, '0')}`,
      issuedBy: docUser?.fullName || 'Demo Physician',
      issuedAt: new Date(`${apt?.date || '2026-12-10'}T11:00:00.000Z`),
      expiresAt: new Date(`${dateOffsetStr(30)}T23:59:59.000Z`),
      isSyntheticDemo: true,
    });
  }

  ctx.prescriptions = await seedCollection(ctx, 'Prescriptions', 'prescription', rxPayloads);

  const rxItemPayloads: Record<string, any>[] = [];
  for (let idx = 0; idx < ctx.prescriptions.length; idx++) {
    const rx = ctx.prescriptions[idx];
    const medTpl1 = PRESCRIPTION_MED_TEMPLATES[idx % PRESCRIPTION_MED_TEMPLATES.length];
    const medTpl2 = PRESCRIPTION_MED_TEMPLATES[(idx + 3) % PRESCRIPTION_MED_TEMPLATES.length];
    const dispensedFull = rx.status === 'FULLY_DISPENSED';
    const dispensedPartial = rx.status === 'PARTIALLY_DISPENSED';

    rxItemPayloads.push(
      {
        id: `seed-rxi-${String(idx + 1).padStart(3, '0')}-a`,
        prescriptionId: rx.id,
        medicineName: medTpl1.name,
        dosage: medTpl1.dosage,
        frequency: medTpl1.freq,
        route: medTpl1.route,
        duration: medTpl1.duration,
        quantityPrescribed: 10,
        quantityDispensed: dispensedFull ? 10 : dispensedPartial ? 5 : 0,
        instructions: medTpl1.instructions,
        isSyntheticDemo: true,
      },
      {
        id: `seed-rxi-${String(idx + 1).padStart(3, '0')}-b`,
        prescriptionId: rx.id,
        medicineName: medTpl2.name,
        dosage: medTpl2.dosage,
        frequency: medTpl2.freq,
        route: medTpl2.route,
        duration: medTpl2.duration,
        quantityPrescribed: 5,
        quantityDispensed: dispensedFull ? 5 : 0,
        instructions: medTpl2.instructions,
        isSyntheticDemo: true,
      }
    );
  }
  await seedCollection(ctx, 'Prescription Items', 'prescriptionItem', rxItemPayloads);

  await syncCounterFloor('APPOINTMENT', compactDateStr(dateOffsetStr(0)), 250);
  await syncCounterFloor('CONSULTATION', compactDateStr(dateOffsetStr(0)), 200);
  await syncCounterFloor('PRESCRIPTION', compactDateStr(dateOffsetStr(0)), 200);
}
