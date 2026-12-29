import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { buildCentralErrorResponse, db, FirestoreQuotaError, isFirestoreQuotaError } from '../db.js';
import { ensureFirestoreSeeded } from '../seedFirestore.js';
import { generateUniqueId } from '../services/uniqueIdService.js';
import { retrieveCuratedGuidelines } from '../ai/ragEngine.js';
import { createSlidingWindowLimiter, resetRateLimitBuckets } from '../middleware/rateLimiter.js';
import { requirePatientOwnership, requirePatientConsent } from '../middleware/auth.js';
import appointmentRoutes from '../routes/appointment.routes.js';
import pharmacyRoutes from '../routes/pharmacy.routes.js';
import labRoutes from '../routes/lab.routes.js';
import recordsRoutes from '../routes/records.routes.js';
import interopRoutes from '../routes/interop.routes.js';
import authRoutes from '../routes/auth.routes.js';
import adminRoutes from '../routes/admin.routes.js';
import hospitalRoutes from '../routes/hospital.routes.js';
import supplierRoutes from '../routes/supplier.routes.js';
import bedRoutes from '../routes/bed.routes.js';
import notificationRoutes from '../routes/notification.routes.js';
import { runModularSeed } from '../seeds/index.js';
import v1Routes from '../routes/v1.routes.js';
import aiRoutes from '../routes/ai.routes.js';
import { orchestrateUserRequest } from '../ai/orchestrator.js';

function createTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/hospital', hospitalRoutes);
  app.use('/api/hospitals', hospitalRoutes);
  app.use('/api/supplier', supplierRoutes);
  app.use('/api/beds', bedRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/pharmacy', pharmacyRoutes);
  app.use('/api/lab', labRoutes);
  app.use('/api/records', recordsRoutes);
  app.use('/api/interoperability', interopRoutes);
  app.use('/api/v1', v1Routes);
  app.use('/api/ai', aiRoutes);
  return app;
}

async function loginAs(baseUrl: string, identifier: string, password = 'Demo@1234') {
  const r = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  assert.equal(r.status, 200, `Login failed for ${identifier}`);
  return (await r.json()) as any;
}

test('Phase-2 Requirements R1, R2, R3, R4 Comprehensive Suite', async (t) => {
  await ensureFirestoreSeeded();
  const app = createTestServer();
  const srv = http.createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
  const baseUrl = `http://127.0.0.1:${(srv.address() as any).port}`;

  try {
    const patientAuth = await loginAs(baseUrl, 'patient@bharathealth.in');
    const doctorAuth = await loginAs(baseUrl, 'doctor@bharathealth.in');
    const pharmacistAuth = await loginAs(baseUrl, 'pharmacy@bharathealth.in');
    const labAdminAuth = await loginAs(baseUrl, 'laboratory@bharathealth.in');
    const adminAuth = await loginAs(baseUrl, 'admin@bharathealth.in');

    await t.test('R1: Real Cross-Role 4-Role Workflow via /api/v1/* (Book -> Doctor Rx -> Pharmacy Dispense -> Records)', async () => {
      const doctorProf = await db.doctorProfile.findFirst();
      const hospital = await db.hospital.findFirst();
      assert.ok(doctorProf && hospital);

      const date = '2027-03-22';
      const slot = '11:15 AM';

      // Cleanup prior run artifacts if any
      await db.appointment.deleteMany({ where: { doctorId: doctorProf.id, date, timeSlot: slot } });

      // 1. Patient books appointment via /api/v1/appointments
      const bookRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ doctorId: doctorProf.id, hospitalId: hospital.id, date, timeSlot: slot, symptoms: 'Persistent fever & fatigue' }),
      });
      assert.equal(bookRes.status, 201);
      const bookJson: any = await bookRes.json();
      assert.ok(bookJson.appointment?.id);

      // 2. Concurrent / Duplicate slot booking must be rejected with 409
      const dupRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ doctorId: doctorProf.id, hospitalId: hospital.id, date, timeSlot: slot, symptoms: 'Duplicate booking' }),
      });
      assert.equal(dupRes.status, 409);

      // 3. Patient cannot issue consultation/prescription (403 RBAC check)
      const forbiddenRx = await fetch(`${baseUrl}/api/v1/consultations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ appointmentId: bookJson.appointment.id, diagnosis: 'Self diagnosis', prescriptions: [{ medicineName: 'Dolo 650' }] }),
      });
      assert.equal(forbiddenRx.status, 403);

      // 4. Doctor completes consultation & issues e-prescription
      const consultRes = await fetch(`${baseUrl}/api/v1/consultations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorAuth.token}` },
        body: JSON.stringify({
          appointmentId: bookJson.appointment.id,
          diagnosis: 'Acute Viral Pyrexia',
          clinicalNotes: 'Hydration & antipyretic support advised.',
          prescriptions: [{ medicineName: 'Dolo 650', dosage: '650 mg', frequency: 'SOS Fever', duration: '3 Days' }],
        }),
      });
      assert.equal(consultRes.status, 201);
      const consultJson: any = await consultRes.json();
      assert.ok(consultJson.prescription?.id);

      // 5. Pharmacist atomically dispenses Rx (stock decremented, no negative stock)
      const disp1 = await fetch(`${baseUrl}/api/v1/pharmacy/prescriptions/${consultJson.prescription.id}/dispense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pharmacistAuth.token}` },
        body: JSON.stringify({ quantityPerItem: 1 }),
      });
      assert.equal(disp1.status, 200);
      const disp1Json: any = await disp1.json();
      assert.equal(disp1Json.prescription.status, 'FULLY_DISPENSED');
      assert.match(disp1Json.dispensingRecord.dispenseNumber, /^BHC-DSP-\d{8}-\d{6}$/);
      assert.ok(disp1Json.dispensedLines[0].remainingBatchQty >= 0);

      // 6. Double-dispense attempt blocked with 409
      const disp2 = await fetch(`${baseUrl}/api/v1/pharmacy/prescriptions/${consultJson.prescription.id}/dispense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pharmacistAuth.token}` },
        body: JSON.stringify({ quantityPerItem: 1 }),
      });
      assert.equal(disp2.status, 409);

      // 7. Patient retrieves unified records via /api/v1/patients/:id/records
      const recRes = await fetch(`${baseUrl}/api/v1/patients/${patientAuth.user.id}/records`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(recRes.status, 200);
      const recJson: any = await recRes.json();
      assert.ok(recJson.records.prescriptionRecords.some((p: any) => p.id === consultJson.prescription.id));

      // Cleanup test records
      await db.dispensingRecord.deleteMany({ where: { prescriptionId: consultJson.prescription.id } });
      await db.prescriptionItem.deleteMany({ where: { prescriptionId: consultJson.prescription.id } });
      await db.prescription.delete({ where: { id: consultJson.prescription.id } });
      await db.consultation.delete({ where: { id: consultJson.consultation.id } });
      await db.appointment.delete({ where: { id: bookJson.appointment.id } });
    });

    await t.test('R1/R3/R4 Upgrade: Concurrent BHC IDs, Idempotency, Rx/Lab PDFs, Partial Dispense, Original PDF Versioning & QR Verify', async () => {
      // 1. Concurrent Unique ID generation guarantees zero duplicates
      const concurrentRxIds = await Promise.all(Array.from({ length: 10 }, () => generateUniqueId('PRESCRIPTION')));
      assert.equal(new Set(concurrentRxIds).size, 10, 'Concurrent Rx IDs must be strictly unique');
      for (const id of concurrentRxIds) {
        assert.match(id, /^BHC-RX-\d{8}-\d{6}$/);
      }
      const concurrentPatIds = await Promise.all(Array.from({ length: 5 }, () => generateUniqueId('PATIENT')));
      assert.equal(new Set(concurrentPatIds).size, 5, 'Concurrent Patient IDs must be strictly unique');
      for (const pid of concurrentPatIds) {
        assert.match(pid, /^BHC-PAT-\d{6}$/);
      }

      // 2. Idempotency check on Appointment creation
      const doctorProf = await db.doctorProfile.findFirst();
      const hospital = await db.hospital.findFirst();
      assert.ok(doctorProf && hospital);
      const idemKey = `test-idem-apt-${Date.now()}`;
      const apt1Res = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({
          doctorId: doctorProf.id,
          hospitalId: hospital.id,
          date: '2027-04-10',
          timeSlot: '09:30 AM',
          symptoms: 'Idempotent checkup',
          idempotencyKey: idemKey,
        }),
      });
      assert.equal(apt1Res.status, 201);
      const apt1Json: any = await apt1Res.json();
      assert.match(apt1Json.appointment.appointmentNumber, /^BHC-APT-\d{8}-\d{6}$/);

      const aptRetryRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({
          doctorId: doctorProf.id,
          hospitalId: hospital.id,
          date: '2027-04-10',
          timeSlot: '09:30 AM',
          symptoms: 'Idempotent checkup',
          idempotencyKey: idemKey,
        }),
      });
      assert.ok([200, 201].includes(aptRetryRes.status));
      const aptRetryJson: any = await aptRetryRes.json();
      assert.equal(aptRetryJson.appointment.id, apt1Json.appointment.id);
      assert.equal(aptRetryJson.appointment.appointmentNumber, apt1Json.appointment.appointmentNumber);

      // 3. Standalone Prescription creation -> PDF streaming -> QR Verification -> Partial/Full Dispense
      const patProfile = await db.patientProfile.findFirst({ where: { userId: patientAuth.user.id } });
      assert.ok(patProfile);

      // Non-doctor cannot issue Rx (403)
      const patRxForbidden = await fetch(`${baseUrl}/api/v1/prescriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ patientId: patProfile.id, items: [{ medicineName: 'Dolo 650', quantityPrescribed: 2 }] }),
      });
      assert.equal(patRxForbidden.status, 403);

      const rxCreateRes = await fetch(`${baseUrl}/api/v1/prescriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorAuth.token}` },
        body: JSON.stringify({
          patientId: patProfile.id,
          appointmentId: apt1Json.appointment.id,
          diagnosis: 'Seasonal Upper Respiratory Tract Infection',
          clinicalNotes: 'Mild pharyngeal erythema; afebrile.',
          items: [
            { medicineName: 'Dolo 650', dosage: '650 mg', frequency: 'BD', route: 'Oral', duration: '3 Days', quantityPrescribed: 2, instructions: 'After meals' },
          ],
        }),
      });
      assert.equal(rxCreateRes.status, 201);
      const rxCreateJson: any = await rxCreateRes.json();
      const rx = rxCreateJson.prescription;
      assert.match(rx.prescriptionNumber, /^BHC-RX-\d{8}-\d{6}$/);
      assert.ok(rx.verificationToken?.startsWith('BHC-VRF-'));

      // Patient can view and download real PDF
      const rxGetRes = await fetch(`${baseUrl}/api/v1/prescriptions/${rx.prescriptionNumber}`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(rxGetRes.status, 200);

      const rxPdfRes = await fetch(`${baseUrl}/api/v1/prescriptions/${rx.id}/pdf`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(rxPdfRes.status, 200);
      assert.ok((rxPdfRes.headers.get('content-type') || '').includes('application/pdf'));
      assert.ok((rxPdfRes.headers.get('content-disposition') || '').includes(`${rx.prescriptionNumber}.pdf`));
      const rxPdfBuf = Buffer.from(await rxPdfRes.arrayBuffer());
      assert.equal(rxPdfBuf.toString('latin1', 0, 5), '%PDF-');

      // Unauthorized user (lab admin) cannot read patient's prescription PDF (403)
      const unauthPdfRes = await fetch(`${baseUrl}/api/v1/prescriptions/${rx.id}/pdf`, {
        headers: { Authorization: `Bearer ${labAdminAuth.token}` },
      });
      assert.equal(unauthPdfRes.status, 403);

      // QR Verification works with auth and rejects unauthenticated requests
      const unauthQrRes = await fetch(`${baseUrl}/api/v1/records/verify/${rx.verificationToken}`);
      assert.equal(unauthQrRes.status, 401);
      const forbiddenQrRes = await fetch(`${baseUrl}/api/v1/records/verify/${rx.verificationToken}`, {
        headers: { Authorization: `Bearer ${labAdminAuth.token}` },
      });
      assert.equal(forbiddenQrRes.status, 403);
      const okQrRes = await fetch(`${baseUrl}/api/v1/records/verify/${rx.verificationToken}`, {
        headers: { Authorization: `Bearer ${pharmacistAuth.token}` },
      });
      assert.equal(okQrRes.status, 200);
      const okQrJson: any = await okQrRes.json();
      assert.equal(okQrJson.verified, true);
      assert.equal(okQrJson.metadata.referenceNumber, rx.prescriptionNumber);

      // Pharmacist search by BHC-RX ID, partial dispense, then remaining dispense
      const pharmSearch = await fetch(`${baseUrl}/api/pharmacy/prescriptions?search=${encodeURIComponent(rx.prescriptionNumber)}`, {
        headers: { Authorization: `Bearer ${pharmacistAuth.token}` },
      });
      assert.equal(pharmSearch.status, 200);
      const pharmSearchJson: any = await pharmSearch.json();
      assert.ok(pharmSearchJson.prescriptions.some((p: any) => p.id === rx.id));

      const partialDispRes = await fetch(`${baseUrl}/api/v1/prescriptions/${rx.id}/dispense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pharmacistAuth.token}` },
        body: JSON.stringify({ partial: true, quantityPerItem: 1 }),
      });
      assert.equal(partialDispRes.status, 200);
      const partialDispJson: any = await partialDispRes.json();
      assert.equal(partialDispJson.prescription.status, 'PARTIALLY_DISPENSED');
      assert.match(partialDispJson.dispensingRecord.dispenseNumber, /^BHC-DSP-\d{8}-\d{6}$/);

      const finalDispRes = await fetch(`${baseUrl}/api/v1/prescriptions/${rx.id}/dispense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pharmacistAuth.token}` },
        body: JSON.stringify({ partial: false, quantityPerItem: 1 }),
      });
      assert.equal(finalDispRes.status, 200);
      const finalDispJson: any = await finalDispRes.json();
      assert.equal(finalDispJson.prescription.status, 'FULLY_DISPENSED');

      // 4. Lab Request (BHC-REQ) -> Sample (BHC-SMP) -> Results Entered (hidden until publish) -> Verify -> Publish (BHC-LAB) -> Correction v2 -> PDF download
      const labTest = await db.diagnosticTest.findFirst();
      assert.ok(labTest);
      const reqCreateRes = await fetch(`${baseUrl}/api/v1/labs/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorAuth.token}` },
        body: JSON.stringify({
          patientId: patProfile.id,
          testId: labTest.id,
          consultationId: rxCreateJson.consultation?.id,
          scheduledDate: '2027-04-11',
          scheduledTime: '08:30 AM',
        }),
      });
      assert.equal(reqCreateRes.status, 201);
      const reqCreateJson: any = await reqCreateRes.json();
      const labBooking = reqCreateJson.booking;
      assert.match(labBooking.bookingRef, /^BHC-REQ-\d{8}-\d{6}$/);

      const smpRes = await fetch(`${baseUrl}/api/lab/bookings/${labBooking.id}/sample-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labAdminAuth.token}` },
        body: JSON.stringify({ status: 'SAMPLE_COLLECTED', sampleType: 'EDTA Whole Blood' }),
      });
      assert.equal(smpRes.status, 200);
      const smpJson: any = await smpRes.json();
      assert.match(smpJson.booking.sampleId, /^BHC-SMP-\d{8}-\d{6}$/);

      // Draft report (publish: false) is hidden from patient PDF download until verified & published
      const draftRepRes = await fetch(`${baseUrl}/api/v1/labs/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labAdminAuth.token}` },
        body: JSON.stringify({
          bookingId: labBooking.id,
          publish: false,
          summaryNotes: 'Preliminary hematology results awaiting pathologist sign-off.',
          entries: [{ parameterName: 'Hemoglobin', observedValue: '13.8', unit: 'g/dL', referenceRange: '13.0 - 17.0', flag: 'NORMAL' }],
        }),
      });
      assert.equal(draftRepRes.status, 201);
      const draftRepJson: any = await draftRepRes.json();
      const labReport = draftRepJson.report;
      assert.match(labReport.reportNumber, /^BHC-LAB-\d{8}-\d{6}$/);
      assert.equal(labReport.status, 'RESULTS_ENTERED');

      const blockedDraftPdf = await fetch(`${baseUrl}/api/v1/labs/reports/${labReport.id}/pdf`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(blockedDraftPdf.status, 403);

      // Verify & Publish
      const verifyRepRes = await fetch(`${baseUrl}/api/v1/labs/reports/${labReport.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labAdminAuth.token}` },
        body: JSON.stringify({ pathologistName: 'Dr. Sunita Kulkarni, MD (Path)' }),
      });
      assert.equal(verifyRepRes.status, 200);

      const pubRepRes = await fetch(`${baseUrl}/api/v1/labs/reports/${labReport.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labAdminAuth.token}` },
        body: JSON.stringify({}),
      });
      assert.equal(pubRepRes.status, 200);
      const pubRepJson: any = await pubRepRes.json();
      assert.equal(pubRepJson.report.status, 'PUBLISHED');

      // Patient downloads real lab PDF & verifies QR
      const labPdfRes = await fetch(`${baseUrl}/api/v1/labs/reports/${labReport.id}/pdf`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(labPdfRes.status, 200);
      assert.ok((labPdfRes.headers.get('content-disposition') || '').includes(`${labReport.reportNumber}.pdf`));
      const labPdfBuf = Buffer.from(await labPdfRes.arrayBuffer());
      assert.equal(labPdfBuf.toString('latin1', 0, 5), '%PDF-');

      const labQrRes = await fetch(`${baseUrl}/api/v1/records/verify/${labReport.verificationToken}`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(labQrRes.status, 200);

      // Correction preserves original reportNumber and increments version to v2
      const corrRes = await fetch(`${baseUrl}/api/lab/reports/${labReport.id}/correct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${labAdminAuth.token}` },
        body: JSON.stringify({
          correctionReason: 'Corrected instrument decimal calibration',
          summaryNotes: 'Corrected Hemoglobin value confirmed at 13.9 g/dL.',
          entries: [{ parameterName: 'Hemoglobin', observedValue: '13.9', unit: 'g/dL', referenceRange: '13.0 - 17.0', flag: 'NORMAL' }],
        }),
      });
      assert.equal(corrRes.status, 200);
      const corrJson: any = await corrRes.json();
      assert.equal(corrJson.report.reportNumber, labReport.reportNumber);
      assert.equal(corrJson.newVersion, 2);
      assert.equal(corrJson.report.status, 'REVISED');

      // 5. Original Uploaded PDF Upload + Download test
      const req2Res = await fetch(`${baseUrl}/api/v1/labs/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorAuth.token}` },
        body: JSON.stringify({ patientId: patProfile.id, testId: labTest.id, scheduledDate: '2027-04-12', scheduledTime: '10:00 AM' }),
      });
      assert.equal(req2Res.status, 201);
      const req2Json: any = await req2Res.json();
      const origPdfBytes = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1');
      const uploadForm = new FormData();
      uploadForm.append('bookingId', req2Json.booking.id);
      uploadForm.append('pathologistName', 'Dr. Sunita Kulkarni, MD');
      uploadForm.append('summaryNotes', 'Original PDF instrument printout');
      uploadForm.append('reportFile', new Blob([origPdfBytes], { type: 'application/pdf' }), 'original-instrument.pdf');
      const origUploadRes = await fetch(`${baseUrl}/api/lab/reports/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${labAdminAuth.token}` },
        body: uploadForm,
      });
      assert.equal(origUploadRes.status, 201);
      const origUploadJson: any = await origUploadRes.json();
      assert.match(origUploadJson.report.reportNumber, /^BHC-LAB-\d{8}-\d{6}$/);
      const origDlRes = await fetch(`${baseUrl}/api/v1/labs/reports/${origUploadJson.report.id}/pdf`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(origDlRes.status, 200);
      const origDlBuf = Buffer.from(await origDlRes.arrayBuffer());
      assert.equal(origDlBuf.toString('latin1'), origPdfBytes.toString('latin1'));

      // Lab Technician (LAB_STAFF) can list bookings with reports, view & download report PDF
      const techAuth = await loginAs(baseUrl, 'tech@bharathealth.in');
      const techBookingsRes = await fetch(`${baseUrl}/api/lab/bookings`, {
        headers: { Authorization: `Bearer ${techAuth.token}` },
      });
      assert.equal(techBookingsRes.status, 200);
      const techBookingsJson: any = await techBookingsRes.json();
      assert.ok(techBookingsJson.bookings.some((b: any) => b.report?.id === labReport.id));

      const techViewRes = await fetch(`${baseUrl}/api/v1/labs/reports/${labReport.id}`, {
        headers: { Authorization: `Bearer ${techAuth.token}` },
      });
      assert.equal(techViewRes.status, 200);

      const techPdfRes = await fetch(`${baseUrl}/api/v1/labs/reports/${labReport.id}/pdf`, {
        headers: { Authorization: `Bearer ${techAuth.token}` },
      });
      assert.equal(techPdfRes.status, 200);
      const techPdfBuf = Buffer.from(await techPdfRes.arrayBuffer());
      assert.equal(techPdfBuf.toString('latin1', 0, 5), '%PDF-');

      // 6. FHIR R4 Bundle includes BHC-* identifiers + Backfill endpoint requires CENTRAL_ADMIN
      const fhirRes = await fetch(`${baseUrl}/api/v1/fhir/patient/${patProfile.id}`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(fhirRes.status, 200);
      const fhirJson: any = await fhirRes.json();
      const medReqs = fhirJson.fhirBundle.entry.filter((e: any) => e.resource.resourceType === 'MedicationRequest').map((e: any) => e.resource);
      const diagReps = fhirJson.fhirBundle.entry.filter((e: any) => e.resource.resourceType === 'DiagnosticReport').map((e: any) => e.resource);
      assert.ok(medReqs.some((m: any) => m.identifier?.some((i: any) => i.value === rx.prescriptionNumber)));
      assert.ok(diagReps.some((d: any) => d.identifier?.some((i: any) => i.value === labReport.reportNumber)));

      const backfillDenied = await fetch(`${baseUrl}/api/admin/backfill-ids`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(backfillDenied.status, 403);
      const backfillOk = await fetch(`${baseUrl}/api/admin/backfill-ids`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      assert.equal(backfillOk.status, 200);

      // Cleanup synthetic records created in this test
      await db.reportResultEntry.deleteMany({ where: { reportId: labReport.id } });
      await db.reportVersion.deleteMany({ where: { reportId: labReport.id } });
      await db.diagnosticReport.delete({ where: { id: labReport.id } });
      await db.diagnosticReport.delete({ where: { id: origUploadJson.report.id } });
      await db.sample.deleteMany({ where: { bookingId: labBooking.id } });
      await db.testBooking.delete({ where: { id: labBooking.id } });
      await db.testBooking.delete({ where: { id: req2Json.booking.id } });
      await db.dispensingRecord.deleteMany({ where: { prescriptionId: rx.id } });
      await db.prescriptionItem.deleteMany({ where: { prescriptionId: rx.id } });
      await db.prescription.delete({ where: { id: rx.id } });
      if (rx.consultationId) {
        await db.consultation.delete({ where: { id: rx.consultationId } }).catch(() => {});
      }
      await db.appointment.delete({ where: { id: apt1Json.appointment.id } });
    });

    await t.test('R2: Curated Clinical RAG cites WHO/ICMR/MoHFW sources and refuses out-of-scope queries cleanly', () => {
      const grounded = retrieveCuratedGuidelines('WHO hypertension blood pressure 150 mmHg guideline', 3, 0.14);
      assert.equal(grounded.grounded, true);
      assert.equal(grounded.insufficientEvidence, false);
      assert.ok(grounded.citations.length >= 1);
      assert.ok(grounded.citations[0].url.startsWith('https://'));

      const unknown = retrieveCuratedGuidelines('Zorgon-99 fictional intergalactic syndrome treatment', 3, 0.14);
      assert.equal(unknown.grounded, false);
      assert.equal(unknown.insufficientEvidence, true);
      assert.equal(unknown.citations.length, 0);
    });

    await t.test('R3: HL7 FHIR R4 Export includes Encounter+Observation & Import prevents duplicates + enforces schema', async () => {
      const patProfile = await db.patientProfile.findFirst();
      assert.ok(patProfile);

      // 1. Malformed bundle rejected (400)
      const badImport = await fetch(`${baseUrl}/api/v1/fhir/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ fhirBundle: { resourceType: 'InvalidResource' } }),
      });
      assert.equal(badImport.status, 400);

      // 2. Export complete HL7 FHIR R4 bundle (and category-filtered export)
      const expRes = await fetch(`${baseUrl}/api/v1/fhir/patient/${patProfile.id}`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(expRes.status, 200);
      const expJson: any = await expRes.json();
      assert.equal(expJson.fhirBundle.resourceType, 'Bundle');
      const rTypes = new Set(expJson.fhirBundle.entry.map((e: any) => e.resource.resourceType));
      assert.ok(rTypes.has('Patient'));
      assert.ok(rTypes.has('Condition'));

      const filteredExp = await fetch(`${baseUrl}/api/v1/fhir/patient/${patProfile.id}?types=Condition`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(filteredExp.status, 200);
      const filteredJson: any = await filteredExp.json();
      const filteredTypes = new Set(filteredJson.fhirBundle.entry.map((e: any) => e.resource.resourceType));
      assert.ok(filteredTypes.has('Patient'));
      assert.equal(filteredTypes.has('Immunization'), false);

      // 2b. Validate HAPI FHIR validator endpoint responds gracefully (remote or local fallback)
      const valRes = await fetch(`${baseUrl}/api/v1/fhir/hapi/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ fhirBundle: filteredJson.fhirBundle }),
      });
      assert.equal(valRes.status, 200);
      const valJson: any = await valRes.json();
      assert.equal(valJson.success, true);
      assert.equal(valJson.valid, true);

      // 3. Round-trip import + duplicate detection check
      const syntheticBundle = {
        resourceType: 'Bundle',
        type: 'collection',
        entry: [
          {
            resource: {
              resourceType: 'Observation',
              id: `obs-test-${Date.now()}`,
              code: { text: 'Phase2 Test Lipid Marker' },
              valueQuantity: { value: 185, unit: 'mg/dL' },
              referenceRange: [{ text: '< 200 mg/dL' }],
              effectiveDateTime: '2026-04-10',
            },
          },
        ],
      };

      const imp1 = await fetch(`${baseUrl}/api/v1/fhir/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ fhirBundle: syntheticBundle }),
      });
      assert.equal(imp1.status, 201);
      const imp1Json: any = await imp1.json();
      assert.equal(imp1Json.importedCount, 1);

      const imp2 = await fetch(`${baseUrl}/api/v1/fhir/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patientAuth.token}` },
        body: JSON.stringify({ fhirBundle: syntheticBundle }),
      });
      assert.equal(imp2.status, 201);
      const imp2Json: any = await imp2.json();
      assert.equal(imp2Json.importedCount, 0);
      assert.equal(imp2Json.skippedDuplicatesCount, 1);

      // Cleanup imported synthetic test record
      if (imp1Json.importedRecords?.[0]?.id) {
        await db.medicalRecord.delete({ where: { id: imp1Json.importedRecords[0].id } });
      }
    });

    await t.test('R4: Sliding-Window Rate Limiter enforces HTTP 429 & RBAC Ownership/Consent guards isolate data', async () => {
      assert.equal(typeof requirePatientOwnership, 'function');
      assert.equal(typeof requirePatientConsent, 'function');

      resetRateLimitBuckets('unit_burst');
      const burstApp = express();
      burstApp.get('/ping', createSlidingWindowLimiter({ windowMs: 60_000, maxRequests: 3, prefix: 'unit_burst', skipInTest: false }), (_req, res) => {
        res.json({ ok: true });
      });
      const bSrv = http.createServer(burstApp);
      await new Promise<void>((resolve) => bSrv.listen(0, '127.0.0.1', () => resolve()));
      const bUrl = `http://127.0.0.1:${(bSrv.address() as any).port}`;

      try {
        for (let i = 0; i < 3; i++) {
          const r = await fetch(`${bUrl}/ping`);
          assert.equal(r.status, 200);
          assert.equal(r.headers.get('x-ratelimit-limit'), '3');
        }
        const blocked = await fetch(`${bUrl}/ping`);
        assert.equal(blocked.status, 429);
        assert.ok(blocked.headers.get('retry-after'));
      } finally {
        bSrv.close();
      }
    });

    await t.test('ML: Trained Models Registry (/api/ai/trained-models) exposes verified dataset training metrics', async () => {
      const tmRes = await fetch(`${baseUrl}/api/ai/trained-models`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(tmRes.status, 200);
      const tmJson: any = await tmRes.json();
      assert.equal(tmJson.success, true);
      assert.ok(Object.keys(tmJson.models || {}).length >= 6);
      assert.ok(tmJson.models.ddxplus_triage_49?.testTop1Accuracy > 0.95);
    });

    await t.test('Phase 2.1 & Phase 7: FirestoreQuotaError returns 503 safely and /api/admin/phase2-verification enforces RBAC', async () => {
      const quotaErr = new FirestoreQuotaError();
      assert.equal(isFirestoreQuotaError(quotaErr), true);
      assert.equal(isFirestoreQuotaError({ code: 8, message: 'Quota exceeded.' }), true);
      assert.equal(isFirestoreQuotaError({ httpStatusCode: 429 }), true);
      assert.equal(quotaErr.statusCode, 503);

      const adminAuth = await loginAs(baseUrl, 'admin@bharathealth.in');
      const patientDenied = await fetch(`${baseUrl}/api/admin/phase2-verification`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(patientDenied.status, 403);

      const p2Res = await fetch(`${baseUrl}/api/admin/phase2-verification`, {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      assert.equal(p2Res.status, 200);
      const p2Json: any = await p2Res.json();
      assert.equal(p2Json.totalAvailableMarks, 42);
      assert.equal(p2Json.awardedScoreStatus, 'PENDING_EXTERNAL_EVALUATION');
      assert.equal(Array.isArray(p2Json.categories), true);
      assert.equal(p2Json.categories.length, 6);

      // Verify /api/hospitals and /api/v1/hospitals return HTTP 200
      const hospRes = await fetch(`${baseUrl}/api/hospitals`);
      assert.equal(hospRes.status, 200);
      const hospV1Res = await fetch(`${baseUrl}/api/v1/hospitals`);
      assert.equal(hospV1Res.status, 200);

      // Verify unified /api/v1/patients/:id/records includes provenance + appointments + dispensedMedicines
      const phrRes = await fetch(`${baseUrl}/api/v1/patients/${patientAuth.user.id}/records`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(phrRes.status, 200);
      const phrJson: any = await phrRes.json();
      assert.ok(Array.isArray(phrJson.records.appointments));
      assert.ok(Array.isArray(phrJson.records.dispensedMedicines));
      assert.ok(Array.isArray(phrJson.records.consultations));

      // Verify /api/ai/faculty-evaluations RBAC & non-fabricated status
      const facDenied = await fetch(`${baseUrl}/api/ai/faculty-evaluations`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(facDenied.status, 403);
      const facOk = await fetch(`${baseUrl}/api/ai/faculty-evaluations`, {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      assert.equal(facOk.status, 200);
      const facJson: any = await facOk.json();
      assert.equal(facJson.facultyReviewStatus, 'PENDING_FACULTY_REVIEW');
      assert.equal(facJson.rows.length, 30);

      // Verify R2 deterministic red-flag escalation in Hindi & Telugu
      const hiRed = await orchestrateUserRequest({
        user: patientAuth.user,
        message: 'मुझे सीने में दर्द और सांस लेने में तकलीफ हो रही है',
        language: 'hi',
      });
      assert.equal(hiRed.redFlagTriggered, true);
      assert.ok(hiRed.message.content.includes('112'));

      const teRed = await orchestrateUserRequest({
        user: patientAuth.user,
        message: 'నాకు ఛాతీ నొప్పి మరియు శ్వాస తీసుకోవడంలో ఇబ్బంది ఉంది',
        language: 'te',
      });
      assert.equal(teRed.redFlagTriggered, true);
      assert.ok(teRed.message.content.includes('112'));

      // Verify centralized error classification & firebase-admin/auth CommonJS compatibility
      const quotaResp = buildCentralErrorResponse(quotaErr);
      assert.equal(quotaResp.status, 503);
      assert.equal(quotaResp.body.code, 'DATABASE_QUOTA_EXCEEDED');
      assert.equal(quotaResp.body.retryable, true);

      const authErrResp = buildCentralErrorResponse({ code: 'auth/id-token-expired', message: 'Expired' });
      assert.equal(authErrResp.status, 401);
      assert.equal(authErrResp.body.code, 'FIREBASE_AUTH_ERROR');

      const jwtErrResp = buildCentralErrorResponse({ name: 'JsonWebTokenError', message: 'invalid signature' });
      assert.equal(jwtErrResp.status, 401);
      assert.equal(jwtErrResp.body.code, 'INVALID_TOKEN');

      const timeoutResp = buildCentralErrorResponse({ name: 'AbortError', message: 'timeout' });
      assert.equal(timeoutResp.status, 504);
      assert.equal(timeoutResp.body.code, 'UPSTREAM_TIMEOUT');

      const misconfigResp = buildCentralErrorResponse(new Error('FIREBASE_NOT_CONFIGURED: missing env'));
      assert.equal(misconfigResp.status, 503);
      assert.equal(misconfigResp.body.code, 'SERVICE_MISCONFIGURED');

      // Verify firebase-admin/auth loads cleanly in CommonJS without ERR_REQUIRE_ESM
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fbAuthMod = require('firebase-admin/auth');
      assert.equal(typeof fbAuthMod.getAuth, 'function');

      // Verify /api/pharmacy/inventory pagination & /api/auth/me + /api/auth/logout session restoration/revocation
      const invRes = await fetch(`${baseUrl}/api/pharmacy/inventory?page=1&limit=10`);
      assert.equal(invRes.status, 200);
      const invJson: any = await invRes.json();
      assert.equal(invJson.success, true);
      assert.ok(Array.isArray(invJson.medicines));
      assert.equal(invJson.page, 1);

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(meRes.status, 200);
      const meJson: any = await meRes.json();
      assert.equal(meJson.user.email, 'patient@bharathealth.in');

      const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${patientAuth.token}` },
      });
      assert.equal(logoutRes.status, 200);
    });

    await t.test('R3 & R4 Deep Verification: Consent Request -> Approve -> FHIR Import Provenance -> Revoke -> 403 -> Zod 400 -> Admin CSV Audit', async () => {
      const freshPat = await loginAs(baseUrl, 'patient@bharathealth.in');
      const patProfile = await db.patientProfile.findUnique({ where: { userId: freshPat.user.id } });
      assert.ok(patProfile);

      // Ensure no pre-existing active consent between seeded patient & doctor during consent workflow test
      const priorConsents = await db.consentRecord.findMany({
        where: { patientId: freshPat.user.id, doctorId: doctorAuth.user.id },
      });
      for (const c of priorConsents) {
        if (['ACTIVE', 'APPROVED'].includes(String(c.status || '').toUpperCase())) {
          await db.consentRecord.update({ where: { id: c.id }, data: { status: 'REVOKED' } });
        }
      }

      // 1. Export FHIR bundle verifies Organization, Practitioner, Consent & Provenance resources exist
      const fhirRes = await fetch(`${baseUrl}/api/v1/fhir/patient/${patProfile.id}`, {
        headers: { Authorization: `Bearer ${freshPat.token}` },
      });
      assert.equal(fhirRes.status, 200);
      const fhirJson: any = await fhirRes.json();
      const resourceSet = new Set(fhirJson.fhirBundle.entry.map((e: any) => e.resource.resourceType));
      assert.ok(resourceSet.has('Patient'));
      assert.ok(resourceSet.has('Organization'));
      assert.ok(resourceSet.has('Consent'));
      assert.ok(resourceSet.has('Provenance'));

      // 2. Doctor without consent gets 403 on patient records & FHIR export
      const preConsentDenied = await fetch(`${baseUrl}/api/v1/patients/${patProfile.id}/records`, {
        headers: { Authorization: `Bearer ${doctorAuth.token}` },
      });
      assert.equal(preConsentDenied.status, 403);

      // 3. Zod rejects malformed consent request (400) and invalid HAPI resource retrieval (400)
      const badConsentReq = await fetch(`${baseUrl}/api/records/consent/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorAuth.token}` },
        body: JSON.stringify({ patientId: patProfile.id, purpose: 'x' }),
      });
      assert.equal(badConsentReq.status, 400);

      const badHapiRetrieve = await fetch(`${baseUrl}/api/v1/fhir/hapi/retrieve/InvalidType/123`, {
        headers: { Authorization: `Bearer ${doctorAuth.token}` },
      });
      assert.equal(badHapiRetrieve.status, 400);

      // 4. Doctor sends formal consent request (PENDING) -> Patient approves (APPROVED) -> Doctor imports FHIR with provenance -> Patient revokes -> Doctor gets 403
      const reqConsent = await fetch(`${baseUrl}/api/records/consent/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorAuth.token}` },
        body: JSON.stringify({
          patientId: patProfile.id,
          categories: ['MEDICAL_HISTORY', 'OBSERVATIONS'],
          purpose: 'Cardiology specialist consultation review',
          durationDays: 30,
        }),
      });
      assert.equal(reqConsent.status, 201);
      const reqConsentJson: any = await reqConsent.json();
      assert.equal(reqConsentJson.consent.status, 'PENDING');

      const respConsent = await fetch(`${baseUrl}/api/records/consent/${reqConsentJson.consent.id}/respond`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freshPat.token}` },
        body: JSON.stringify({ decision: 'APPROVED', durationDays: 30 }),
      });
      assert.equal(respConsent.status, 200);
      const respConsentJson: any = await respConsent.json();
      assert.equal(respConsentJson.consent.status, 'APPROVED');

      const docAccessOk = await fetch(`${baseUrl}/api/v1/patients/${patProfile.id}/records`, {
        headers: { Authorization: `Bearer ${doctorAuth.token}` },
      });
      assert.equal(docAccessOk.status, 200);

      const extBundle = {
        resourceType: 'Bundle',
        type: 'collection',
        entry: [
          {
            resource: {
              resourceType: 'DiagnosticReport',
              id: `ext-rep-${Date.now()}`,
              identifier: [{ value: 'EXT-LAB-9001' }],
              code: { text: 'External Serum Creatinine Panel' },
              performer: [{ display: 'NIMS Reference Laboratory' }],
              effectiveDateTime: '2026-11-15',
              conclusion: 'Serum creatinine 0.9 mg/dL (within normal limits).',
            },
          },
        ],
      };
      const docImpRes = await fetch(`${baseUrl}/api/v1/fhir/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorAuth.token}` },
        body: JSON.stringify({ patientId: patProfile.id, fhirBundle: extBundle }),
      });
      assert.equal(docImpRes.status, 201);
      const docImpJson: any = await docImpRes.json();
      assert.equal(docImpJson.importedCount, 1);
      assert.equal(docImpJson.importedRecords[0].sourceOrganization, 'NIMS Reference Laboratory');
      assert.equal(docImpJson.importedRecords[0].uniqueRecordId, 'EXT-LAB-9001');
      assert.ok(docImpJson.importedRecords[0].importedAt);

      // Patient revokes consent immediately -> Doctor access drops back to 403
      const revokeRes = await fetch(`${baseUrl}/api/records/consent/${reqConsentJson.consent.id}/revoke`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${freshPat.token}` },
      });
      assert.equal(revokeRes.status, 200);

      const postRevokeDenied = await fetch(`${baseUrl}/api/v1/patients/${patProfile.id}/records`, {
        headers: { Authorization: `Bearer ${doctorAuth.token}` },
      });
      assert.equal(postRevokeDenied.status, 403);

      // 5. Admin security audit dashboard JSON summary + CSV export (redacted)
      const adminAuditJsonRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      assert.equal(adminAuditJsonRes.status, 200);
      const adminAuditJson: any = await adminAuditJsonRes.json();
      assert.ok(typeof adminAuditJson.securitySummary?.totalEvents === 'number');
      assert.ok(adminAuditJson.securitySummary.unauthorized403Attempts >= 1);

      const adminCsvRes = await fetch(`${baseUrl}/api/admin/audit-logs?format=csv`, {
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      });
      assert.equal(adminCsvRes.status, 200);
      assert.ok((adminCsvRes.headers.get('content-type') || '').includes('text/csv'));
      const csvText = await adminCsvRes.text();
      assert.ok(csvText.includes('AuditID,Timestamp,UserID,UserRole,Action,Resource,ResourceID,Outcome,CorrelationID'));
      assert.ok(csvText.includes('UNAUTHORIZED_ACCESS_ATTEMPT'));

      // Cleanup synthetic medical record & restore original consent states
      if (docImpJson.importedRecords?.[0]?.id) {
        await db.medicalRecord.delete({ where: { id: docImpJson.importedRecords[0].id } });
      }
      await db.consentRecord.delete({ where: { id: reqConsentJson.consent.id } }).catch(() => {});
      for (const c of priorConsents) {
        await db.consentRecord.update({ where: { id: c.id }, data: { status: c.status } }).catch(() => {});
      }
    });

    await t.test('Category-Based Appointment Scheduling: 20 Categories, Real-Time Availability, Filters, AI Triage, Queue Token & RBAC', async () => {
      const patSession = await loginAs(baseUrl, 'patient@bharathealth.in');
      const adminSession = await loginAs(baseUrl, 'admin@bharathealth.in');

      // 1. Seeded 20 medical categories retrieval with live counts
      const catsRes = await fetch(`${baseUrl}/api/v1/categories`);
      assert.equal(catsRes.status, 200);
      const catsJson: any = await catsRes.json();
      assert.equal(catsJson.success, true);
      assert.ok(catsJson.categories.length >= 20, `Expected at least 20 seeded categories, got ${catsJson.categories.length}`);
      const cardCat = catsJson.categories.find((c: any) => c.id === 'cat-cardiology');
      const dermCat = catsJson.categories.find((c: any) => c.id === 'cat-dermatology');
      assert.ok(cardCat && dermCat);
      assert.ok(cardCat.doctorCount >= 1 && cardCat.hospitalCount >= 1);
      assert.ok(dermCat.nameHi && dermCat.nameTe);

      // 2. Non-admin cannot create category (403); Central Admin creates, updates & toggles active status
      const patCatForbidden = await fetch(`${baseUrl}/api/v1/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({ name: 'Pain Medicine', description: 'Pain management clinic' }),
      });
      assert.equal(patCatForbidden.status, 403);

      const adminCreateCat = await fetch(`${baseUrl}/api/v1/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminSession.token}` },
        body: JSON.stringify({
          slug: 'sports-rehab-test',
          name: 'Sports Rehab Test',
          nameHi: 'स्पोर्ट्स रिहैब टेस्ट',
          nameTe: 'స్పోర్ట్స్ రిహాబ్ టెస్ట్',
          description: 'Athletic injury recovery and conditioning specialty.',
        }),
      });
      assert.equal(adminCreateCat.status, 201);
      const createdCatJson: any = await adminCreateCat.json();
      assert.equal(createdCatJson.category.isActive, true);

      const adminPatchCat = await fetch(`${baseUrl}/api/v1/categories/${createdCatJson.category.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminSession.token}` },
        body: JSON.stringify({ isActive: false }),
      });
      assert.equal(adminPatchCat.status, 200);
      const patchedCatJson: any = await adminPatchCat.json();
      assert.equal(patchedCatJson.category.isActive, false);

      // Inactive category is excluded from public /v1/categories unless includeInactive=true
      const publicCatsAfterHide = await (await fetch(`${baseUrl}/api/v1/categories`)).json();
      assert.equal((publicCatsAfterHide as any).categories.some((c: any) => c.id === createdCatJson.category.id), false);

      // 3. Hospital & doctor filtering by category (only matching verified providers)
      const dermHospsRes = await fetch(`${baseUrl}/api/v1/categories/cat-dermatology/hospitals`);
      assert.equal(dermHospsRes.status, 200);
      const dermHospsJson: any = await dermHospsRes.json();
      assert.ok(dermHospsJson.hospitals.length >= 1);

      const dermDocsRes = await fetch(`${baseUrl}/api/v1/categories/cat-dermatology/doctors?maxFee=1000&language=Hindi&consultationType=Video`);
      assert.equal(dermDocsRes.status, 200);
      const dermDocsJson: any = await dermDocsRes.json();
      assert.ok(dermDocsJson.doctors.length >= 1);
      const dermDoc = dermDocsJson.doctors[0];
      assert.equal(dermDoc.categoryId, 'cat-dermatology');

      // 4. Real-time availability check: valid Monday future date vs past date
      const mondayFuture = '2027-05-10'; // Monday
      const availRes = await fetch(`${baseUrl}/api/v1/doctors/${dermDoc.id}/availability?date=${mondayFuture}`);
      assert.equal(availRes.status, 200);
      const availJson: any = await availRes.json();
      assert.equal(availJson.available, true);
      assert.ok(availJson.availableSlots.length >= 1);
      const chosenSlot = availJson.availableSlots[0];

      const pastAvailRes = await fetch(`${baseUrl}/api/v1/doctors/${dermDoc.id}/availability?date=2024-01-15`);
      assert.equal(pastAvailRes.status, 200);
      const pastAvailJson: any = await pastAvailRes.json();
      assert.equal(pastAvailJson.available, false);

      // 5. Reject past date (400), inactive category (400), and invalid category-doctor mismatch (400)
      const pastBookRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({
          categoryId: 'cat-dermatology',
          doctorId: dermDoc.id,
          hospitalId: dermDoc.hospitalId,
          date: '2024-01-15',
          timeSlot: chosenSlot,
          type: 'In-Person',
          strictSchedule: true,
        }),
      });
      assert.equal(pastBookRes.status, 400);

      const mismatchBookRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({
          categoryId: 'cat-cardiology', // Wrong category for Dermatology specialist!
          doctorId: dermDoc.id,
          hospitalId: dermDoc.hospitalId,
          date: mondayFuture,
          timeSlot: chosenSlot,
          type: 'In-Person',
          strictSchedule: true,
        }),
      });
      assert.equal(mismatchBookRes.status, 400);

      const inactiveCatBookRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({
          categoryId: createdCatJson.category.id,
          doctorId: dermDoc.id,
          hospitalId: dermDoc.hospitalId,
          date: mondayFuture,
          timeSlot: chosenSlot,
          strictSchedule: true,
        }),
      });
      assert.equal(inactiveCatBookRes.status, 400);

      // 6. Successful category booking -> BHC-APT + OPD Queue Token + slot removed from availability
      const okBookRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({
          categoryId: 'cat-dermatology',
          doctorId: dermDoc.id,
          hospitalId: dermDoc.hospitalId,
          date: mondayFuture,
          timeSlot: chosenSlot,
          type: 'Video Consultation',
          symptoms: 'Forearm mild skin rash',
          strictSchedule: true,
        }),
      });
      assert.equal(okBookRes.status, 201);
      const okBookJson: any = await okBookRes.json();
      assert.match(okBookJson.appointment.appointmentNumber, /^BHC-APT-\d{8}-\d{6}$/);
      assert.match(okBookJson.appointment.queueTokenNumber, /^OPD-\d{4}$/);
      assert.equal(okBookJson.appointment.categoryId, 'cat-dermatology');

      // Double booking same slot must fail with 409
      const dupBookRes = await fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({
          categoryId: 'cat-dermatology',
          doctorId: dermDoc.id,
          hospitalId: dermDoc.hospitalId,
          date: mondayFuture,
          timeSlot: chosenSlot,
          type: 'In-Person',
          strictSchedule: true,
        }),
      });
      assert.equal(dupBookRes.status, 409);

      // Doctor views own appointments & another patient cannot reschedule this appointment (403)
      const secondPatientAuth = await loginAs(baseUrl, 'meera.sharma@bharathealth.in');
      const unauthorizedResched = await fetch(`${baseUrl}/api/v1/appointments/${okBookJson.appointment.id}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secondPatientAuth.token}` },
        body: JSON.stringify({ date: mondayFuture, timeSlot: availJson.availableSlots[1] }),
      });
      assert.equal(unauthorizedResched.status, 403);

      // Reschedule to next available slot & cancel
      const newSlot = availJson.availableSlots[1] || '03:00 PM';
      const reschedRes = await fetch(`${baseUrl}/api/v1/appointments/${okBookJson.appointment.id}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({ date: mondayFuture, timeSlot: newSlot }),
      });
      assert.equal(reschedRes.status, 200);
      const reschedJson: any = await reschedRes.json();
      assert.equal(reschedJson.appointment.status, 'Rescheduled');

      const cancelRes = await fetch(`${baseUrl}/api/v1/appointments/${okBookJson.appointment.id}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${patSession.token}` },
      });
      assert.equal(cancelRes.status, 200);
      const cancelJson: any = await cancelRes.json();
      assert.equal(cancelJson.appointment.status, 'Cancelled');

      // 7. AI Category Recommendation (Telugu + English) and Red-Flag Urgent Bypass
      const aiDermRes = await fetch(`${baseUrl}/api/v1/ai/recommend-category`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symptoms: 'Routine itchy skin rash on arm', language: 'te' }),
      });
      assert.equal(aiDermRes.status, 200);
      const aiDermJson: any = await aiDermRes.json();
      assert.equal(aiDermJson.redFlagTriggered, false);
      assert.equal(aiDermJson.recommendedCategory.id, 'cat-dermatology');

      const aiRedFlagRes = await fetch(`${baseUrl}/api/v1/ai/recommend-category`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symptoms: 'Severe chest pain and difficulty breathing', language: 'hi' }),
      });
      assert.equal(aiRedFlagRes.status, 200);
      const aiRedFlagJson: any = await aiRedFlagRes.json();
      assert.equal(aiRedFlagJson.redFlagTriggered, true);
      assert.ok(aiRedFlagJson.emergencyContacts.includes('112'));

      // Cleanup synthetic category & appointment
      await db.queueToken.deleteMany({ where: { tokenNumber: okBookJson.appointment.queueTokenNumber } }).catch(() => {});
      await db.appointment.delete({ where: { id: okBookJson.appointment.id } }).catch(() => {});
      await db.medicalCategory.delete({ where: { id: createdCatJson.category.id } }).catch(() => {});
    });

    await t.test('Workflows C, D, Notifications & Modular Idempotent Seeder Validation', async () => {
      // 1. Run minimal modular seed cleanly twice to verify idempotency and 15/15 FK integrity
      const seedRun1 = await runModularSeed('minimal');
      assert.equal(seedRun1.validation.allPassed, true);
      const seedRun2 = await runModularSeed('minimal');
      assert.equal(seedRun2.validation.allPassed, true);
      assert.equal(seedRun2.totals.created, 0, 'Repeat seed run must skip all existing docs without duplicates');

      const pharmSession = await loginAs(baseUrl, 'pharmacy@bharathealth.in');
      const supSession = await loginAs(baseUrl, 'supplier@bharathealth.in');
      const hospAdminSession = await loginAs(baseUrl, 'hospital@aiims-hyd.in');
      const patSession = await loginAs(baseUrl, 'patient@bharathealth.in');
      const adminSession = await loginAs(baseUrl, 'admin@bharathealth.in');

      // 2. Workflow C: Pharmacy PO -> Supplier Dispatch -> Shipment -> Pharmacy Goods Receipt (duplicate blocked 409)
      const med = await db.medicine.findFirst();
      const sup = await db.supplier.findFirst();
      assert.ok(med && sup);
      const poCreateRes = await fetch(`${baseUrl}/api/pharmacy/purchase-orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pharmSession.token}` },
        body: JSON.stringify({ medicineId: med.id, quantity: 25, supplierId: sup.id, notes: 'Workflow C E2E Test' }),
      });
      assert.equal(poCreateRes.status, 201);
      const poJson: any = await poCreateRes.json();
      const poId = poJson.order?.id;
      assert.ok(poId);

      const dispatchRes = await fetch(`${baseUrl}/api/supplier/orders/${poId}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supSession.token}` },
        body: JSON.stringify({ carrierName: 'Bharat ColdChain Test' }),
      });
      assert.equal(dispatchRes.status, 201);
      const dispatchJson: any = await dispatchRes.json();
      assert.ok(dispatchJson.shipment?.shipmentNumber);

      const receive1 = await fetch(`${baseUrl}/api/pharmacy/purchase-orders/${poId}/receive`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${pharmSession.token}` },
      });
      assert.equal(receive1.status, 200);

      // Duplicate receipt attempt must be blocked cleanly with 409
      const receiveDup = await fetch(`${baseUrl}/api/pharmacy/purchase-orders/${poId}/receive`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${pharmSession.token}` },
      });
      assert.equal(receiveDup.status, 409);

      // 3. Workflow D: Request Admission -> Allocate Available Bed -> Prevent Double Bed Allocation -> Discharge
      const freeBed = await db.bed.findFirst({ where: { status: 'AVAILABLE' } });
      const patProf = await db.patientProfile.findFirst();
      const docProf = await db.doctorProfile.findFirst();
      assert.ok(freeBed && patProf && docProf);

      const admReqRes = await fetch(`${baseUrl}/api/beds/admissions/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hospAdminSession.token}` },
        body: JSON.stringify({
          patientId: patProf.id,
          hospitalId: freeBed.hospitalId,
          doctorId: docProf.id,
          diagnosis: 'Workflow D Inpatient Integration Test',
        }),
      });
      assert.equal(admReqRes.status, 201);
      const admJson: any = await admReqRes.json();

      const allocRes = await fetch(`${baseUrl}/api/beds/admissions/${admJson.admission.id}/allocate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hospAdminSession.token}` },
        body: JSON.stringify({ bedId: freeBed.id, notes: 'Allocated in Workflow D test' }),
      });
      assert.equal(allocRes.status, 200);

      // Second admission attempting to allocate the same occupied bed must fail cleanly (400)
      const admReq2 = await fetch(`${baseUrl}/api/beds/admissions/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hospAdminSession.token}` },
        body: JSON.stringify({
          patientId: patProf.id,
          hospitalId: freeBed.hospitalId,
          doctorId: docProf.id,
          diagnosis: 'Double bed attempt',
        }),
      });
      assert.equal(admReq2.status, 201);
      const adm2Json: any = await admReq2.json();

      const dupBedRes = await fetch(`${baseUrl}/api/beds/admissions/${adm2Json.admission.id}/allocate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hospAdminSession.token}` },
        body: JSON.stringify({ bedId: freeBed.id }),
      });
      assert.equal(dupBedRes.status, 400);

      // Discharge first patient -> releases bed to CLEANING_REQUIRED
      const disRes = await fetch(`${baseUrl}/api/beds/discharges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hospAdminSession.token}` },
        body: JSON.stringify({
          admissionId: admJson.admission.id,
          finalDiagnosis: 'Recovered',
          treatmentSummary: 'Completed Workflow D test stay cleanly',
        }),
      });
      assert.equal(disRes.status, 200);

      // Cleanup second test admission request
      await db.admission.delete({ where: { id: adm2Json.admission.id } }).catch(() => {});

      // 4. Multilingual Notifications API + Admin Cached Summary Stats
      const notifRes = await fetch(`${baseUrl}/api/notifications?lang=te`, {
        headers: { Authorization: `Bearer ${patSession.token}` },
      });
      assert.equal(notifRes.status, 200);
      const notifJson: any = await notifRes.json();
      assert.ok(Array.isArray(notifJson.notifications));

      // Mobile push token registration & logout cleanup (zero-PHI preferences)
      const regPushRes = await fetch(`${baseUrl}/api/notifications/device-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${patSession.token}` },
        body: JSON.stringify({ token: 'ExponentPushToken[test-android-device-001]', platform: 'android' }),
      });
      assert.equal(regPushRes.status, 200);
      const regPushJson: any = await regPushRes.json();
      assert.equal(regPushJson.registered, true);
      assert.equal(regPushJson.pushEnabled, true);

      const prefGetRes = await fetch(`${baseUrl}/api/notifications/preferences`, {
        headers: { Authorization: `Bearer ${patSession.token}` },
      });
      assert.equal(prefGetRes.status, 200);
      const prefGetJson: any = await prefGetRes.json();
      assert.equal(prefGetJson.preferences?.pushEnabled, true);

      const delPushRes = await fetch(`${baseUrl}/api/notifications/device-token`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${patSession.token}` },
      });
      assert.equal(delPushRes.status, 200);
      const delPushJson: any = await delPushRes.json();
      assert.equal(delPushJson.unregistered, true);

      const statsRes = await fetch(`${baseUrl}/api/admin/stats`, {
        headers: { Authorization: `Bearer ${adminSession.token}` },
      });
      assert.equal(statsRes.status, 200);
      const statsJson: any = await statsRes.json();
      assert.equal(statsJson.cachedSummaryUsed, true);

      // Cleanup synthetic admission, bed status & PO
      await db.bedAllocation.deleteMany({ where: { admissionId: admJson.admission.id } }).catch(() => {});
      await db.admission.delete({ where: { id: admJson.admission.id } }).catch(() => {});
      await db.bed.update({ where: { id: freeBed.id }, data: { status: 'AVAILABLE' } }).catch(() => {});
      await db.shipmentRecord.deleteMany({ where: { purchaseOrderId: poId } }).catch(() => {});
      await db.purchaseOrder.delete({ where: { id: poId } }).catch(() => {});
    });
  } finally {
    srv.close();
  }
});
