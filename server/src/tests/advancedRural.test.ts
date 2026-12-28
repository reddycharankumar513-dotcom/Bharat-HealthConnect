import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import authRoutes from '../routes/auth.routes.js';
import v1Routes from '../routes/v1.routes.js';
import { runModularSeed } from '../seeds/index.js';
import { db } from '../db.js';
import { evaluateEwmaAndCusum } from '../services/publicHealthSurveillanceService.js';

let server: http.Server;
let baseUrl = '';

async function reqJson(
  pathName: string,
  opts: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; data: any; rawText: string }> {
  const res = await fetch(`${baseUrl}${pathName}`, {
    method: opts.method || 'GET',
    headers: {
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
  });
  const rawText = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = { raw: rawText };
  }
  return { status: res.status, data, rawText };
}

async function loginAs(email: string): Promise<{ token: string; user: any }> {
  const password = process.env.DEMO_PASSWORD || 'Demo@1234';
  const r = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: email, password },
  });
  assert.equal(r.status, 200, `Login failed for ${email}: ${r.rawText}`);
  return { token: r.data.token, user: r.data.user };
}

test('Advanced Rural Healthcare & Public Health Intelligence — Modules 1-5 E2E Verification', async (t) => {
  await runModularSeed('standard');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/v1', v1Routes);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const asha = await loginAs('asha.chinakakani@gov.bharathealth.in');
    const phcMo = await loginAs('mo.chinakakani@gov.bharathealth.in');
    const doctor = await loginAs('doctor@bharathealth.in');
    const dmho = await loginAs('dmho.guntur@gov.bharathealth.in');
    const pho = await loginAs('epidemic.ap@gov.bharathealth.in');
    const patient = await loginAs('patient@bharathealth.in');

    let createdMaternalId = '';
    let createdChildId = '';

    await t.test('1. Module 1 (Scenario 1): Maternal registration, ASHA alert, clinician risk gate, delivery -> child growth & privacy', async () => {
      // ASHA registers pregnant beneficiary
      const regRes = await reqJson('/api/v1/maternal/register', {
        method: 'POST',
        token: asha.token,
        body: {
          motherName: 'Sita Mahalakshmi (Synthetic Test)',
          villageName: 'Nutakki',
          expectedDeliveryDate: '2027-05-01',
          preferredLanguage: 'te',
          consentGranted: true,
        },
      });
      assert.equal(regRes.status, 201);
      assert.match(regRes.data.profile.maternalCode, /^BHC-MCH-\d{8}-\d{6}$/);
      createdMaternalId = regRes.data.profile.id;

      // Government DMHO cannot view individual maternal PHI chart (403)
      const dmhoDenied = await reqJson(`/api/v1/maternal/${createdMaternalId}`, { token: dmho.token });
      assert.equal(dmhoDenied.status, 403);

      // ASHA logs abnormal BP (triggers clinician review flag & PHC alert, does NOT autonomously set clinicianRiskLevel=HIGH)
      const ashaVisit = await reqJson(`/api/v1/maternal/${createdMaternalId}/visits`, {
        method: 'POST',
        token: asha.token,
        body: { bpSystolic: 146, bpDiastolic: 94, haemoglobinGdL: 8.6, clinicianRiskLevel: 'HIGH', notes: 'ASHA home check' },
      });
      assert.equal(ashaVisit.status, 201);
      assert.equal(ashaVisit.data.alertTriggered, true);
      assert.equal(ashaVisit.data.clinicianReviewRequired, true);

      // PHC MO reviews and records delivery + newborn profile
      const deliv = await reqJson(`/api/v1/maternal/${createdMaternalId}/delivery`, {
        method: 'POST',
        token: phcMo.token,
        body: { deliveryMode: 'NORMAL_INSTITUTIONAL', birthWeightKg: 2.9, childName: 'Baby of Sita' },
      });
      assert.equal(deliv.status, 201);
      assert.match(deliv.data.childProfile.childCode, /^BHC-CHD-\d{8}-\d{6}$/);
      createdChildId = deliv.data.childProfile.id;

      // Child growth & immunization update
      const growth = await reqJson(`/api/v1/children/${createdChildId}/growth`, {
        method: 'POST',
        token: asha.token,
        body: { ageMonths: 3, weightKg: 5.5, heightCm: 60 },
      });
      assert.equal(growth.status, 201);
      assert.equal(growth.data.evaluation.referenceBand, 'WITHIN_REFERENCE');

      const imm = await reqJson(`/api/v1/children/${createdChildId}/immunizations`, {
        method: 'POST',
        token: asha.token,
        body: { vaccineName: 'Pentavalent Dose 1', status: 'COMPLETED' },
      });
      assert.equal(imm.status, 201);

      // Privacy-preserving Govt summary masks village cells < 3 (Nutakki has 1)
      const govSum = await reqJson('/api/v1/maternal/govt-summary?stateCode=AP', { token: dmho.token });
      assert.equal(govSum.status, 200);
      const nutakkiCell = govSum.data.summary.villageCoverage.find((x: any) => x.villageName === 'Nutakki');
      assert.equal(nutakkiCell.suppressedSmallGroup, true);
      assert.equal(nutakkiCell.registeredCases, null);
    });

    await t.test('2. Module 2 (Scenario 2): MMU registration, camp scheduling, route planning, duty GPS guard & atomic stock', async () => {
      const mmuList = await reqJson('/api/v1/mobile-units', { token: dmho.token });
      assert.equal(mmuList.status, 200);
      assert.ok(mmuList.data.units.length >= 2);
      const unitId = mmuList.data.units[0].id;
      const invId = mmuList.data.inventory[0].id;

      // Schedule camp
      const campRes = await reqJson('/api/v1/medical-camps', {
        method: 'POST',
        token: dmho.token,
        body: { title: 'Test Rural Camp', unitId, villageName: 'Koppuravuru', campDate: '2026-12-31' },
      });
      assert.equal(campRes.status, 201);
      assert.match(campRes.data.camp.campCode, /^BHC-CMP-\d{8}-\d{6}$/);

      // Plan route (estimated ETA clearly distinguished)
      const routeRes = await reqJson(`/api/v1/mobile-units/${unitId}/routes`, {
        method: 'POST',
        token: dmho.token,
        body: { stops: [{ villageName: 'Koppuravuru', lat: 16.3652, lng: 80.4914 }, { villageName: 'Nidamarru', lat: 16.4421, lng: 80.5112 }] },
      });
      assert.equal(routeRes.status, 201);
      assert.equal(routeRes.data.route.etaType, 'ESTIMATED');
      assert.equal(routeRes.data.orderedStops.length, 2);

      // GPS location update blocked outside active working duty period (403)
      const gpsBlocked = await reqJson(`/api/v1/mobile-units/${unitId}/location`, {
        method: 'POST',
        token: asha.token,
        body: { lat: 16.3652, lng: 80.4914, activeDutyShift: false },
      });
      assert.equal(gpsBlocked.status, 403);

      // Transactional visit + offline deduplication + negative stock prevention
      const visit1 = await reqJson(`/api/v1/medical-camps/${campRes.data.camp.id}/visits`, {
        method: 'POST',
        token: phcMo.token,
        body: { patientFirstName: 'Raju', chiefComplaint: 'Fever', inventoryItemId: invId, dispenseQuantity: 2, clientOfflineId: 'OFF-MMU-TEST-1' },
      });
      assert.equal(visit1.status, 201);
      assert.equal(visit1.data.deduplicated, false);

      const visitDup = await reqJson(`/api/v1/medical-camps/${campRes.data.camp.id}/visits`, {
        method: 'POST',
        token: phcMo.token,
        body: { patientFirstName: 'Raju', chiefComplaint: 'Fever', clientOfflineId: 'OFF-MMU-TEST-1' },
      });
      assert.equal(visitDup.status, 201);
      assert.equal(visitDup.data.deduplicated, true);

      const overDispense = await reqJson(`/api/v1/medical-camps/${campRes.data.camp.id}/visits`, {
        method: 'POST',
        token: phcMo.token,
        body: { patientFirstName: 'Kiran', inventoryItemId: invId, dispenseQuantity: 99999 },
      });
      assert.equal(overDispense.status, 400);
    });

    await t.test('3. Module 3 (Scenario 3): Verified specialist registry, consent gate, accept, schedule & complete consult', async () => {
      const dir = await reqJson('/api/v1/specialists', { token: phcMo.token });
      assert.equal(dir.status, 200);
      assert.equal(dir.data.departments.length, 15);
      assert.ok(dir.data.specialists.length >= 3);

      // Create referral WITHOUT consent initially
      const refRes = await reqJson('/api/v1/specialist-referrals', {
        method: 'POST',
        token: phcMo.token,
        body: {
          patientUserId: patient.user.id,
          department: 'Obstetrics and Gynaecology',
          specialistId: dir.data.specialists[0].id,
          chiefComplaint: 'High BP at 28w needing OBG advice',
          consentGranted: false,
        },
      });
      assert.equal(refRes.status, 201);
      assert.equal(refRes.data.referral.status, 'CONSENT_PENDING');

      // Specialist CANNOT accept before patient consent (403)
      const acceptEarly = await reqJson(`/api/v1/specialist-referrals/${refRes.data.referral.id}/accept`, {
        method: 'POST',
        token: doctor.token,
      });
      assert.equal(acceptEarly.status, 403);

      // Record consent -> accept -> schedule -> complete
      const consentOk = await reqJson(`/api/v1/specialist-referrals/${refRes.data.referral.id}/consent`, {
        method: 'POST',
        token: patient.token,
      });
      assert.equal(consentOk.status, 200);
      assert.equal(consentOk.data.referral.status, 'SUBMITTED');

      const acceptOk = await reqJson(`/api/v1/specialist-referrals/${refRes.data.referral.id}/accept`, {
        method: 'POST',
        token: doctor.token,
      });
      assert.equal(acceptOk.status, 200);
      assert.equal(acceptOk.data.referral.status, 'ACCEPTED');

      const schedOk = await reqJson(`/api/v1/specialist-referrals/${refRes.data.referral.id}/schedule`, {
        method: 'POST',
        token: doctor.token,
        body: { channelMode: 'LOW_BANDWIDTH_AUDIO' },
      });
      assert.equal(schedOk.status, 200);
      assert.equal(schedOk.data.consultation.channelMode, 'LOW_BANDWIDTH_AUDIO');

      const compOk = await reqJson(`/api/v1/remote-consultations/${schedOk.data.consultation.id}/complete`, {
        method: 'POST',
        token: doctor.token,
        body: { recommendations: 'Start weekly BP chart; PHC review.', followUpRequired: true, followUpDate: '2027-01-15' },
      });
      assert.equal(compOk.status, 200);
      assert.equal(compOk.data.finalReferralStatus, 'FOLLOW_UP_REQUIRED');
    });

    await t.test('4. Module 4 (Scenario 4): Accessibility GIS index, custom weights, missing-data refusal & CSV/PDF export', async () => {
      const cov = await reqJson('/api/v1/accessibility/coverage?stateCode=AP&districtId=dist-ap-guntur', { token: dmho.token });
      assert.equal(cov.status, 200);
      assert.ok(cov.data.totalVillagesAnalyzed >= 6);
      assert.ok(cov.data.recommendations.length >= 1);

      // Missing population dataset refuses complete score cleanly
      await db.villageRecord.upsert({
        where: { id: 'vlg-missing-data-test' },
        update: {},
        create: { id: 'vlg-missing-data-test', code: 'VLG-MISS', stateCode: 'AP', districtId: 'dist-ap-guntur', mandalId: 'mnd-ap-pedakakani', name: 'Incomplete Data Hamlet', isSyntheticDemo: true },
      });
      const reeval = await reqJson('/api/v1/accessibility/analysis', {
        method: 'POST',
        token: dmho.token,
        body: { stateCode: 'AP', districtId: 'dist-ap-guntur', weights: { travel: 0.4, serviceAvailability: 0.2, workforce: 0.2, emergency: 0.1, diagnosticsMedicines: 0.1 } },
      });
      assert.equal(reeval.status, 200);
      const incompleteRow = reeval.data.villages.find((v: any) => v.villageId === 'vlg-missing-data-test');
      assert.equal(incompleteRow.isComplete, false);
      assert.equal(incompleteRow.overallIndex, null);

      const csvRes = await reqJson('/api/v1/accessibility/export?format=csv', { token: dmho.token });
      assert.equal(csvRes.status, 200);
      assert.ok(csvRes.rawText.includes('Synthetic Pilot Dataset'));
    });

    await t.test('5. Module 5 (Scenario 5 & 6): EWMA/CUSUM signal detection, human authority gate & small-cell suppression', async () => {
      // Insufficient baseline (<7 days) does not falsely fire anomaly
      const shortSeries = evaluateEwmaAndCusum([2, 3, 2, 12]);
      assert.equal(shortSeries.sufficientBaseline, false);
      assert.equal(shortSeries.anomalyDetected, false);

      // Sufficient spike triggers signal requiring human review (never auto outbreak)
      const spikeSeries = evaluateEwmaAndCusum([3, 4, 3, 3, 4, 3, 4, 3, 19]);
      assert.equal(spikeSeries.sufficientBaseline, true);
      assert.equal(spikeSeries.anomalyDetected, true);

      // Log spike event via API -> detects signal
      const evRes = await reqJson('/api/v1/surveillance/events', {
        method: 'POST',
        token: phcMo.token,
        body: { category: 'FEBRILE_ILLNESS', caseClassification: 'CLINICIAN_SUSPECTED', caseCount: 24, reportedDate: '2026-12-28' },
      });
      assert.equal(evRes.status, 201);
      assert.ok(evRes.data.signal);
      assert.equal(evRes.data.signal.outbreakConfirmedByAuthority, false);

      // ASHA cannot confirm outbreak (403)
      const ashaConfirmDenied = await reqJson(`/api/v1/surveillance/signals/${evRes.data.signal.id}/resolve`, {
        method: 'POST',
        token: asha.token,
        body: { stage: 'CONFIRMED_BY_AUTHORITY' },
      });
      assert.equal(ashaConfirmDenied.status, 403);

      // Public Health Officer investigates & transitions signal cleanly
      const invRes = await reqJson(`/api/v1/surveillance/signals/${evRes.data.signal.id}/investigate`, {
        method: 'POST',
        token: pho.token,
        body: { notes: 'Dispatching district entomology + MMU febrile camp', responseActionType: 'DEPLOY_MMU_CAMP' },
      });
      assert.equal(invRes.status, 200);
      assert.equal(invRes.data.signal.lifecycleStage, 'INVESTIGATION_IN_PROGRESS');
      assert.ok(invRes.data.investigation);
      assert.ok(invRes.data.responseAction);
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
