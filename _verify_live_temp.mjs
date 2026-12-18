
const BASE = 'https://bharat-healthconnect.vercel.app/api';

function pct(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] * 100) / 100;
}

async function req(path, opts = {}) {
  const t0 = performance.now();
  const r = await fetch(`${BASE}${path}`, { ...opts, signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  const ms = Math.round((performance.now() - t0) * 100) / 100;
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, ok: r.ok, ms, headers: Object.fromEntries(r.headers.entries()), json, text: text.slice(0, 200) };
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
  const h = await req('/health');
  console.log('1_HEALTH:', h.status, h.ms + 'ms', h.json?.firebase?.mode);

  const [pat, doc, pharm, lab, adm] = await Promise.all([
    login('patient@bharathealth.in'),
    login('doctor@bharathealth.in'),
    login('pharmacy@bharathealth.in'),
    login('laboratory@bharathealth.in'),
    login('admin@bharathealth.in'),
  ]);
  console.log('2_LOGINS: 5 roles signed in on Vercel');

  const [docsRes, testsRes, invBefore] = await Promise.all([
    req('/v1/appointments/doctors'),
    req('/v1/labs/tests'),
    req('/v1/pharmacy/inventory'),
  ]);
  console.log('3_V1_CATALOGS:', docsRes.status, testsRes.status, invBefore.status);

  const firstDoc = docsRes.json?.doctors?.[0];
  const firstTest = testsRes.json?.tests?.[0];
  const doloBefore = invBefore.json?.medicines?.find(m => m.name.includes('Dolo'))?.inventories?.[0]?.totalQuantity;

  const slotDate = '2027-07-19';
  const slotTime = '02:45 PM';
  const book = await req('/v1/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` },
    body: JSON.stringify({ doctorId: firstDoc.id, hospitalId: firstDoc.hospitalId, date: slotDate, timeSlot: slotTime, symptoms: 'Live Vercel Firebase R1 verification' })
  });
  console.log('4_R1_BOOK:', book.status, book.json?.message || book.text);

  const dup = await req('/v1/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pat.token}` },
    body: JSON.stringify({ doctorId: firstDoc.id, hospitalId: firstDoc.hospitalId, date: slotDate, timeSlot: slotTime, symptoms: 'Dup check' })
  });
  console.log('5_R1_DOUBLE_BOOK:', dup.status, dup.json?.message);

  let rxId, labBookingId;
  if (book.json?.appointment?.id) {
    const consult = await req('/v1/consultations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doc.token}` },
      body: JSON.stringify({
        appointmentId: book.json.appointment.id,
        diagnosis: 'Live Verified Viral Pyrexia',
        clinicalNotes: 'Prescribed antipyretic & ordered CBC panel.',
        prescriptions: [{ medicineName: 'Dolo 650', dosage: '650 mg', frequency: 'SOS', duration: '3 Days' }],
        labTestIds: firstTest ? [firstTest.id] : []
      })
    });
    rxId = consult.json?.prescription?.id;
    labBookingId = consult.json?.labBookings?.[0]?.id;
    console.log('6_R1_CONSULT:', consult.status, { rxId, labBookingId });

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
      console.log('7_R1_PHARMACY:', { disp1: disp1.status, disp2Blocked: disp2.status, doloBefore, doloAfter });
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
      console.log('8_R1_LAB:', labPub.status, labPub.json?.message);
    }

    const phr = await req(`/v1/patients/${pat.user.id}/records`, { headers: { Authorization: `Bearer ${pat.token}` } });
    console.log('9_R1_PHR_PERSIST:', phr.status, {
      rxPersisted: phr.json?.records?.prescriptionRecords?.some(p => p.id === rxId && p.status === 'DISPENSED'),
      labPersisted: phr.json?.records?.diagnosticReports?.some(r => r.bookingId === labBookingId)
    });

    await req(`/v1/appointments/${book.json.appointment.id}/cancel`, { method: 'PATCH', headers: { Authorization: `Bearer ${pat.token}` } });
  }

  // R3 HAPI FHIR LIVE TEST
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
  console.log('10_R3_HAPI:', {
    validateSrc: fVal.json?.validationSource,
    valid: fVal.json?.valid,
    exchMode: fExch.json?.exchangeMode,
    remoteId: fExch.json?.remoteId,
    retrieveStatus: fRet?.status,
    retrievedType: fRet?.json?.resource?.resourceType,
    importStatus: fImp.status,
    importedCount: fImp.json?.importedCount,
    skippedDuplicatesCount: fImp.json?.skippedDuplicatesCount
  });

  // R4 CONSENT & 403 & AUDIT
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
  console.log('11_R4_SECURITY:', {
    patientAdmin403: pat403.status,
    revokedConsentDoctor403: revoked403,
    restoredConsentDoctor200: restored200,
    rateLimitHeader: pat403.headers['x-ratelimit-limit'],
    auditLogsCount: admLogs.json?.logs?.length
  });

  // DEPLOYED PERFORMANCE (8 requests per endpoint)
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
    for (let i = 0; i < 8; i++) {
      const r = await req(ep, { headers: hdrs });
      times.push(r.ms);
      if (!r.ok) errs++;
    }
    const avg = Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 100) / 100;
    perf.push({ name, path: '/api' + ep, samples: 8, avgMs: avg, medianMs: pct(times, 50), p95Ms: pct(times, 95), maxMs: Math.max(...times), errorRatePct: Math.round((errs / 8) * 100) });
  }
  console.log('12_DEPLOYED_PERF:', JSON.stringify(perf));
}

main().catch(e => { console.error('ERR_MAIN:', e); process.exit(1); });
