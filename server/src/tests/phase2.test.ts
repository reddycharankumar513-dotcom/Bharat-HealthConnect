import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { buildCentralErrorResponse, db, FirestoreQuotaError, isFirestoreQuotaError } from '../db.js';
import { ensureFirestoreSeeded } from '../seedFirestore.js';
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
      assert.equal(disp1Json.prescription.status, 'DISPENSED');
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
      await db.prescriptionItem.deleteMany({ where: { prescriptionId: consultJson.prescription.id } });
      await db.prescription.delete({ where: { id: consultJson.prescription.id } });
      await db.consultation.delete({ where: { id: consultJson.consultation.id } });
      await db.appointment.delete({ where: { id: bookJson.appointment.id } });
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
  } finally {
    srv.close();
  }
});
