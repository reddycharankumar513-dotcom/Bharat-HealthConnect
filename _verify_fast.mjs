
const BASE = 'https://bharat-healthconnect.vercel.app/api';

function pct(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] * 100) / 100;
}

async function req(path, opts = {}) {
  const t0 = performance.now();
  const r = await fetch(`${BASE}${path}`, { ...opts, signal: AbortSignal.timeout(20000) });
  const text = await r.text();
  const ms = Math.round((performance.now() - t0) * 100) / 100;
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, ok: r.ok, ms, headers: Object.fromEntries(r.headers.entries()), json, text: text.slice(0, 180) };
}

async function login(email) {
  const r = await req('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: email, password: 'Demo@1234' })
  });
  if (!r.ok || !r.json?.token) throw new Error(`Login failed for ${email}: ${r.status} ${r.text}`);
  return r.json;
}

async function main() {
  const [pat, doc, pharm, lab, adm] = await Promise.all([
    login('patient@bharathealth.in'),
    login('doctor@bharathealth.in'),
    login('pharmacy@bharathealth.in'),
    login('laboratory@bharathealth.in'),
    login('admin@bharathealth.in'),
  ]);
  console.log('LOGINS_OK');

  const [docsRes, testsRes, invBefore] = await Promise.all([
    req('/v1/appointments/doctors'),
    req('/v1/labs/tests'),
    req('/v1/pharmacy/inventory'),
  ]);
  const firstDoc = docsRes.json?.doctors?.[0];
  const firstTest = testsRes.json?.tests?.[0];
  const doloBefore = invBefore.json?.medicines?.find(m => m.name.includes('Dolo'))?.inventories?.[0]?.totalQuantity;

  // R1 Workflow
  const slotDate = '2027-08-22';
  const slotTime = '11:30 AM';
  const book = await req('/v1/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` },
    body: JSON.stringify({ doctorId: firstDoc.id, hospitalId: firstDoc.hospitalId, date: slotDate, timeSlot: slotTime, symptoms: 'Live Vercel Firebase R1 E2E' })
  });
  const dup = await req('/v1/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` },
    body: JSON.stringify({ doctorId: firstDoc.id, hospitalId: firstDoc.hospitalId, date: slotDate, timeSlot: slotTime, symptoms: 'Dup check' })
  });
  console.log('R1_BOOK:', book.status, 'DUP:', dup.status);

  let rxId, labBookingId;
  if (book.json?.appointment?.id) {
    const consult = await req('/v1/consultations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doc.token}` },
      body: JSON.stringify({
        appointmentId: book.json.appointment.id,
        diagnosis: 'Live Verified Viral Fever',
        clinicalNotes: 'Prescribed Dolo 650 & ordered lab test.',
        prescriptions: [{ medicineName: 'Dolo 650', dosage: '650 mg', frequency: 'SOS', duration: '3 Days' }],
        labTestIds: firstTest ? [firstTest.id] : []
      })
    });
    rxId = consult.json?.prescription?.id;
    labBookingId = consult.json?.labBookings?.[0]?.id;
    console.log('R1_CONSULT:', consult.status, { rxId, labBookingId });

    if (rxId) {
      const disp1 = await req(`/v1/pharmacy/prescriptions/${rxId}/dispense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pharm.token}` },
        body: JSON.stringify({ quantityPerItem: 1 })
      });
      const disp2 = await req(`/v1/pharmacy/prescriptions/${rxId}/dispense`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pharm.token}` },
        body: JSON.stringify({ quantityPerItem: 1 })
      });
      const invAfter = await req('/v1/pharmacy/inventory');
      const doloAfter = invAfter.json?.medicines?.find(m => m.name.includes('Dolo'))?.inventories?.[0]?.totalQuantity;
      console.log('R1_PHARM:', { disp1: disp1.status, disp2Blocked: disp2.status, doloBefore, doloAfter, delta: (doloBefore ?? 0) - (doloAfter ?? 0) });
    }

    if (labBookingId) {
      const labPub = await req(`/v1/labs/bookings/${labBookingId}/results`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lab.token}` },
        body: JSON.stringify({
          entries: [{ parameterName: 'Hemoglobin', observedValue: '13.9', unit: 'g/dL', referenceRange: '13.0 - 17.0', flag: 'NORMAL' }],
          pathologistName: 'Dr. Live Verifier MD',
          summaryNotes: 'Live Firebase Lab Verification'
        })
      });
      console.log('R1_LAB:', labPub.status);
    }

    const phr = await req(`/v1/patients/${pat.user.id}/records`, { headers: { Authorization: `Bearer ${pat.token}` } });
    console.log('R1_PHR_PERSIST:', phr.status, {
      rxPersisted: phr.json?.records?.prescriptionRecords?.some(p => p.id === rxId && p.status === 'DISPENSED'),
      labPersisted: phr.json?.records?.diagnosticReports?.some(r => r.bookingId === labBookingId)
    });

    await req(`/v1/appointments/${book.json.appointment.id}/cancel`, { method: 'PATCH', headers: { Authorization: `Bearer ${pat.token}` } });
  }

  // R3 HAPI FHIR LIVE EXCHANGE
  const phrSelf = await req('/records/phr', { headers: { Authorization: `Bearer ${pat.token}` } });
  const pid = phrSelf.json?.phr?.id;
  const fExp = await req(`/v1/fhir/patient/${pid}?types=Condition`, { headers: { Authorization: `Bearer ${pat.token}` } });
  const fVal = await req('/v1/fhir/hapi/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` },
    body: JSON.stringify({ fhirBundle: fExp.json?.fhirBundle })
  });
  const fExch = await req('/v1/fhir/hapi/exchange', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` },
    body: JSON.stringify({ fhirBundle: fExp.json?.fhirBundle })
  });
  let fRet = null;
  if (fExch.json?.remoteId) {
    fRet = await req(`/v1/fhir/hapi/retrieve/Bundle/${fExch.json.remoteId}`, { headers: { Authorization: `Bearer ${pat.token}` } });
  }
  const fImp = await req('/v1/fhir/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` },
    body: JSON.stringify({ fhirBundle: fExp.json?.fhirBundle })
  });
  console.log('R3_HAPI_LIVE:', {
    valSource: fVal.json?.validationSource,
    valid: fVal.json?.valid,
    exchMode: fExch.json?.exchangeMode,
    remoteId: fExch.json?.remoteId,
    retStatus: fRet?.status,
    retType: fRet?.json?.resource?.resourceType,
    impStatus: fImp.status,
    impCount: fImp.json?.importedCount,
    skipDupCount: fImp.json?.skippedDuplicatesCount
  });

  // R4 SECURITY & AUDIT
  const pat403 = await req('/admin/audit-logs', { headers: { Authorization: `Bearer ${pat.token}` } });
  const consList = await req('/records/consent', { headers: { Authorization: `Bearer ${pat.token}` } });
  const dc = consList.json?.consents?.find(c => c.doctorId === doc.user.id && c.status === 'ACTIVE');
  let revoked403 = null, restored200 = null;
  if (dc) {
    await req(`/records/consent/${dc.id}/revoke`, { method: 'PATCH', headers: { Authorization: `Bearer ${pat.token}` } });
    revoked403 = (await req(`/v1/patients/${pat.user.id}/records`, { headers: { Authorization: `Bearer ${doc.token}` } })).status;
    await req('/records/consent', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` }, body: JSON.stringify({ doctorUserId: doc.user.id, scope: 'ALL_RECORDS' }) });
    restored200 = (await req(`/v1/patients/${pat.user.id}/records`, { headers: { Authorization: `Bearer ${doc.token}` } })).status;
  }
  const admLogs = await req('/admin/audit-logs?limit=10', { headers: { Authorization: `Bearer ${adm.token}` } });
  console.log('R4_SECURITY_LIVE:', {
    pat403: pat403.status,
    revoked403,
    restored200,
    rateLimitLimit: pat403.headers['x-ratelimit-limit'],
    rateLimitRemaining: pat403.headers['x-ratelimit-remaining'],
    auditCount: admLogs.json?.logs?.length
  });

  // DEPLOYED BENCHMARK (5 calls per endpoint to observe warm vs cold honestly)
  const eps = [
    ['Health Check', '/health', {}],
    ['Hospital Discovery', '/hospital/discover-nearby?lat=17.4241&lng=78.4125&type=ALL', {}],
    ['Doctors (/v1)', '/v1/appointments/doctors', {}],
    ['Pharmacy Inv (/v1)', '/v1/pharmacy/inventory', {}],
    ['Lab Tests (/v1)', '/v1/labs/tests', {}],
    ['Appointments (/v1)', '/v1/appointments', { Authorization: `Bearer ${pat.token}` }],
    ['Patient PHR (/v1)', `/v1/patients/${pat.user.id}/records`, { Authorization: `Bearer ${pat.token}` }],
    ['AI Agents', '/ai/agents', { Authorization: `Bearer ${pat.token}` }],
  ];
  const perf = [];
  for (const [name, ep, hdrs] of eps) {
    const times = [];
    let errs = 0;
    for (let i = 0; i < 5; i++) {
      const r = await req(ep, { headers: hdrs });
      times.push(r.ms);
      if (!r.ok) errs++;
    }
    const avg = Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 100) / 100;
    perf.push({ name, samples: 5, firstMs: times[0], avgMs: avg, medianMs: pct(times, 50), p95Ms: pct(times, 95), maxMs: Math.max(...times), errorRatePct: Math.round((errs / 5) * 100) });
  }
  console.log('LIVE_PERF:', JSON.stringify(perf));
}
main().catch(e => { console.error(e); process.exit(1); });
