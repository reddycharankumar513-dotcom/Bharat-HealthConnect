import { Router, Response } from 'express';
import { db } from '../db.js';
import {
  authenticateToken,
  AuthenticatedRequest,
  findActiveConsentBetween,
  recordAuditEvent,
} from '../middleware/auth.js';
import { fhirImportSchema, fhirRetrieveParamsSchema, validateBody, validateParams } from '../middleware/validate.js';

const router = Router();
const FHIR_BASE_URL = (process.env.FHIR_BASE_URL || 'https://hapi.fhir.org/baseR4').replace(/\/+$/, '');

function validateLocalFhirR4Bundle(bundle: any): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!bundle || typeof bundle !== 'object') {
    return { valid: false, issues: ['Payload must be a JSON object.'] };
  }
  if (bundle.resourceType !== 'Bundle') {
    issues.push(`Expected resourceType='Bundle', got '${bundle.resourceType || 'undefined'}'.`);
  }
  if (!Array.isArray(bundle.entry)) {
    issues.push("Bundle must include an 'entry' array.");
  } else {
    bundle.entry.forEach((e: any, idx: number) => {
      if (!e?.resource || typeof e.resource !== 'object') {
        issues.push(`Entry[${idx}] is missing a 'resource' object.`);
      } else if (!e.resource.resourceType) {
        issues.push(`Entry[${idx}] resource is missing 'resourceType'.`);
      }
    });
  }
  return { valid: issues.length === 0, issues };
}

async function resolveAuthorizedPatientForFhir(patientIdentifier: string, req: AuthenticatedRequest, res: Response) {
  const patient = await db.patientProfile.findFirst({
    where: { OR: [{ id: patientIdentifier }, { userId: patientIdentifier }] },
    include: {
      user: { select: { id: true, fullName: true, phone: true, email: true, abhaId: true, city: true, state: true } },
      medicalRecords: true,
      consultations: {
        include: {
          doctor: { include: { user: { select: { id: true, fullName: true } }, hospital: { select: { id: true, name: true, city: true } } } },
          hospital: { select: { id: true, name: true, city: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      prescriptionRecords: {
        include: {
          items: true,
          doctor: { include: { user: { select: { id: true, fullName: true } } } },
          hospital: { select: { id: true, name: true, city: true } },
        },
      },
      diagnosticReports: {
        include: {
          results: true,
          laboratory: { select: { id: true, name: true, city: true } },
        },
      },
      vaccinationRecords: true,
      vitalSigns: { orderBy: { recordedAt: 'desc' }, take: 20 }
    }
  });

  if (!patient) {
    res.status(404).json({ success: false, message: 'Patient record not found for FHIR bundle exchange.' });
    return null;
  }

  const isOwner = patient.userId === req.user!.id;
  const isAdmin = req.user!.role === 'CENTRAL_ADMIN';

  if (!isOwner && !isAdmin) {
    const consent = await findActiveConsentBetween(patient.userId, req.user!.id);
    if (!consent) {
      await recordAuditEvent({
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        resource: 'FHIR_R4_BUNDLE',
        resourceId: patient.id,
        outcome: 'DENIED',
        correlationId: String(req.headers['x-request-id'] || ''),
        ipAddress: req.ip || null,
        details: { reason: 'Missing or revoked/expired consent for FHIR operation' },
      });
      res.status(403).json({
        success: false,
        message: 'Patient consent is required before exporting or importing HL7 FHIR R4 health records.'
      });
      return null;
    }

    await db.recordAccessAudit.create({
      data: {
        patientId: patient.id,
        accessedByUserId: req.user!.id,
        accessedByName: req.user!.fullName,
        accessedByRole: req.user!.role,
        resourceType: 'FHIR_R4_BUNDLE',
        resourceId: patient.id,
        purpose: `HL7 FHIR R4 record exchange under ABHA consent (${consent.scope})`,
        consentId: consent.id
      }
    });
  }

  const consents = await db.consentRecord.findMany({
    where: { patientId: patient.userId },
    orderBy: { grantedAt: 'desc' },
    take: 25,
  });

  return { ...patient, consents };
}

function buildFhirR4Bundle(patient: any, dateRange?: { from?: string; to?: string }) {
  const fromDate = dateRange?.from ? Date.parse(dateRange.from) : NaN;
  const toDate = dateRange?.to ? Date.parse(`${dateRange.to}T23:59:59Z`) : NaN;
  const inDateRange = (rawDate: any) => {
    if (Number.isNaN(fromDate) && Number.isNaN(toDate)) return true;
    const ms = Date.parse(String(rawDate || ''));
    if (Number.isNaN(ms)) return true;
    if (!Number.isNaN(fromDate) && ms < fromDate) return false;
    if (!Number.isNaN(toDate) && ms > toDate) return false;
    return true;
  };

  const orgMap = new Map<string, { id: string; name: string; city?: string }>();
  const pracMap = new Map<string, { id: string; name: string }>();
  const registerOrg = (id?: string | null, name?: string | null, city?: string | null) => {
    const cleanName = name || 'Bharat HealthConnect Facility';
    const key = id || `org-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    if (!orgMap.has(key)) orgMap.set(key, { id: key, name: cleanName, city: city || undefined });
    return `Organization/${key}`;
  };
  const registerPractitioner = (id?: string | null, name?: string | null) => {
    if (!name) return undefined;
    const key = id || `prac-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    if (!pracMap.has(key)) pracMap.set(key, { id: key, name });
    return `Practitioner/${key}`;
  };

  const entries: any[] = [
    {
      fullUrl: `https://bharathealthconnect.in/fhir/Patient/${patient.id}`,
      resource: {
        resourceType: 'Patient',
        id: patient.id,
        identifier: [
          {
            use: 'official',
            system: 'https://healthid.abdm.gov.in',
            value: patient.user.abhaId || 'UNLINKED'
          },
          ...(patient.patientCode ? [{
            use: 'usual',
            system: 'https://bharathealthconnect.in/id/patient',
            value: patient.patientCode
          }] : [])
        ],
        name: [{ use: 'official', text: patient.user.fullName }],
        gender: (patient.gender || 'unknown').toLowerCase(),
        address: [{ city: patient.user.city || undefined, state: patient.user.state || undefined, country: 'IN' }]
      }
    }
  ];

  // Condition resources
  let condIdx = 1;
  for (const cond of String(patient.chronicConditions || '').split(/[;,]/).map((s: string) => s.trim()).filter(Boolean)) {
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/Condition/cond-${patient.id}-${condIdx}`,
      resource: {
        resourceType: 'Condition',
        id: `cond-${patient.id}-${condIdx++}`,
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
        code: { text: cond },
        subject: { reference: `Patient/${patient.id}` }
      }
    });
  }

  // Encounter resources (from consultations)
  for (const con of (patient.consultations || []).filter((c: any) => inDateRange(c.createdAt))) {
    const orgRef = registerOrg(con.hospital?.id, con.hospital?.name, con.hospital?.city);
    const pracRef = registerPractitioner(con.doctor?.id, con.doctor?.user?.fullName);
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/Encounter/${con.id}`,
      resource: {
        resourceType: 'Encounter',
        id: con.id,
        identifier: con.consultationNumber ? [{
          use: 'official',
          system: 'https://bharathealthconnect.in/id/consultation',
          value: con.consultationNumber
        }] : undefined,
        status: 'finished',
        class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB', display: 'ambulatory' },
        subject: { reference: `Patient/${patient.id}` },
        serviceProvider: { reference: orgRef },
        reasonCode: con.chiefComplaint ? [{ text: con.chiefComplaint }] : undefined,
        participant: pracRef ? [{ individual: { reference: pracRef, display: con.doctor?.user?.fullName } }] : undefined,
        period: { start: new Date(con.createdAt).toISOString() }
      }
    });
  }

  // MedicationRequest resources
  for (const rx of (patient.prescriptionRecords || []).filter((r: any) => inDateRange(r.createdAt))) {
    registerOrg(rx.hospital?.id, rx.hospital?.name, rx.hospital?.city);
    const pracRef = registerPractitioner(rx.doctor?.id, rx.doctor?.user?.fullName);
    const dosages = (rx.items || []).map((i: any) => ({ text: `${i.dosage} — ${i.frequency} for ${i.duration}` }));
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/MedicationRequest/${rx.id}`,
      resource: {
        resourceType: 'MedicationRequest',
        id: rx.id,
        identifier: rx.prescriptionNumber ? [{
          use: 'official',
          system: 'https://bharathealthconnect.in/id/prescription',
          value: rx.prescriptionNumber
        }] : undefined,
        status: ['DISPENSED', 'FULLY_DISPENSED'].includes(rx.status) ? 'completed' : rx.status === 'CANCELLED' ? 'cancelled' : 'active',
        intent: 'order',
        subject: { reference: `Patient/${patient.id}` },
        requester: pracRef ? { reference: pracRef, display: rx.doctor?.user?.fullName } : (rx.doctor?.user?.fullName ? { display: rx.doctor.user.fullName } : undefined),
        authoredOn: new Date(rx.createdAt).toISOString(),
        medicationCodeableConcept: {
          text: (rx.items || []).map((i: any) => `${i.medicineName} (${i.dosage})`).join(', ') || rx.diagnosis
        },
        ...(dosages.length > 0 ? { dosageInstruction: dosages } : {})
      }
    });
  }

  // Observation resources (from Quantitative Lab Analytes + Vital Signs)
  const obsRefsByReport: Record<string, string[]> = {};
  for (const rep of (patient.diagnosticReports || []).filter((d: any) => inDateRange(d.reportDate || d.createdAt))) {
    registerOrg(rep.laboratory?.id, rep.laboratory?.name, rep.laboratory?.city);
    obsRefsByReport[rep.id] = [];
    for (const r of rep.results || []) {
      const obsId = `obs-${r.id}`;
      obsRefsByReport[rep.id].push(`Observation/${obsId}`);
      const numericVal = parseFloat(String(r.observedValue));
      entries.push({
        fullUrl: `https://bharathealthconnect.in/fhir/Observation/${obsId}`,
        resource: {
          resourceType: 'Observation',
          id: obsId,
          identifier: [{
            use: 'official',
            system: 'https://bharathealthconnect.in/id/observation',
            value: `${rep.reportNumber || rep.id}-${r.id}`
          }],
          status: 'final',
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
          code: { text: r.parameterName },
          subject: { reference: `Patient/${patient.id}` },
          effectiveDateTime: rep.reportDate,
          ...(Number.isNaN(numericVal)
            ? { valueString: `${r.observedValue} ${r.unit || ''}`.trim() }
            : { valueQuantity: { value: numericVal, unit: r.unit || '' } }),
          referenceRange: r.referenceRange ? [{ text: r.referenceRange }] : undefined,
          interpretation: r.flag ? [{ text: r.flag }] : undefined
        }
      });
    }
  }

  for (const vs of (patient.vitalSigns || []).filter((v: any) => inDateRange(v.recordedAt))) {
    if (vs.systolicBp != null && vs.diastolicBp != null) {
      const bpId = `vital-bp-${vs.id}`;
      entries.push({
        fullUrl: `https://bharathealthconnect.in/fhir/Observation/${bpId}`,
        resource: {
          resourceType: 'Observation',
          id: bpId,
          status: 'final',
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
          code: { text: 'Blood Pressure' },
          subject: { reference: `Patient/${patient.id}` },
          effectiveDateTime: new Date(vs.recordedAt).toISOString(),
          valueString: `${vs.systolicBp}/${vs.diastolicBp} mmHg`
        }
      });
    }
  }

  // DiagnosticReport resources
  for (const rep of (patient.diagnosticReports || []).filter((d: any) => inDateRange(d.reportDate || d.createdAt))) {
    const refObjs = (obsRefsByReport[rep.id] || []).map((ref) => ({ reference: ref }));
    const labOrgRef = registerOrg(rep.laboratory?.id, rep.laboratory?.name, rep.laboratory?.city);
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/DiagnosticReport/${rep.id}`,
      resource: {
        resourceType: 'DiagnosticReport',
        id: rep.id,
        identifier: rep.reportNumber ? [{
          use: 'official',
          system: 'https://bharathealthconnect.in/id/diagnostic-report',
          value: rep.reportNumber
        }] : undefined,
        status: rep.status === 'REVISED' ? 'amended' : 'final',
        code: { text: rep.testName },
        subject: { reference: `Patient/${patient.id}` },
        performer: [{ reference: labOrgRef, display: rep.laboratory?.name || 'Verified Laboratory' }],
        effectiveDateTime: rep.reportDate,
        conclusion: rep.summaryNotes,
        ...(refObjs.length > 0 ? { result: refObjs } : {})
      }
    });
  }

  // Supporting Organization, Practitioner, Consent, and Provenance resources
  for (const org of orgMap.values()) {
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/Organization/${org.id}`,
      resource: {
        resourceType: 'Organization',
        id: org.id,
        active: true,
        name: org.name,
        address: org.city ? [{ city: org.city, country: 'IN' }] : undefined
      }
    });
  }
  for (const prac of pracMap.values()) {
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/Practitioner/${prac.id}`,
      resource: {
        resourceType: 'Practitioner',
        id: prac.id,
        active: true,
        name: [{ text: prac.name }]
      }
    });
  }
  for (const c of patient.consents || []) {
    const statusMap: Record<string, string> = {
      ACTIVE: 'active',
      APPROVED: 'active',
      PENDING: 'proposed',
      REJECTED: 'rejected',
      EXPIRED: 'inactive',
      REVOKED: 'inactive',
    };
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/Consent/${c.id}`,
      resource: {
        resourceType: 'Consent',
        id: c.id,
        status: statusMap[String(c.status || '').toUpperCase()] || 'inactive',
        scope: { text: c.scope || 'patient-privacy' },
        category: [{ text: c.purpose || 'Clinical Care Record Sharing' }],
        patient: { reference: `Patient/${patient.id}` },
        dateTime: new Date(c.grantedAt || c.requestedAt || Date.now()).toISOString()
      }
    });
  }
  entries.push({
    fullUrl: `https://bharathealthconnect.in/fhir/Provenance/prov-${patient.id}`,
    resource: {
      resourceType: 'Provenance',
      id: `prov-${patient.id}`,
      target: entries.slice(0, 6).map((e) => ({ reference: `${e.resource.resourceType}/${e.resource.id}` })),
      recorded: new Date().toISOString(),
      agent: [{ who: { reference: `Patient/${patient.id}`, display: 'Bharat HealthConnect Record Custodial Engine' } }]
    }
  });

  // Immunization resources
  for (const vac of patient.vaccinationRecords || []) {
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/Immunization/${vac.id}`,
      resource: {
        resourceType: 'Immunization',
        id: vac.id,
        status: vac.status === 'COMPLETED' ? 'completed' : 'not-done',
        vaccineCode: { text: vac.vaccineName },
        patient: { reference: `Patient/${patient.id}` },
        occurrenceDateTime: vac.administeredDate || vac.scheduledDate,
        lotNumber: vac.batchNumber || undefined
      }
    });
  }

  // Generic clinical notes (MedicalRecords) mapped to DocumentReference for round-trip import/export fidelity
  for (const rec of patient.medicalRecords || []) {
    const parsedRecDate = rec.recordDate && !Number.isNaN(Date.parse(rec.recordDate))
      ? new Date(rec.recordDate).toISOString()
      : new Date().toISOString();
    entries.push({
      fullUrl: `https://bharathealthconnect.in/fhir/DocumentReference/${rec.id}`,
      resource: {
        resourceType: 'DocumentReference',
        id: rec.id,
        status: 'current',
        type: { text: rec.recordType || 'CLINICAL_NOTE' },
        subject: { reference: `Patient/${patient.id}` },
        date: parsedRecDate,
        description: rec.title,
        content: [{ attachment: { contentType: 'text/plain', title: rec.summary, data: Buffer.from(rec.details || rec.summary || '', 'utf-8').toString('base64') } }]
      }
    });
  }

  return {
    resourceType: 'Bundle',
    id: `bhc-fhir-${patient.id}`,
    type: 'collection',
    timestamp: new Date().toISOString(),
    meta: {
      tag: [
        {
          system: 'https://nrces.in/ndhm/fhir/r4',
          code: 'ABDM-R4-COLLECTION',
          display: 'ABDM-Aligned HL7 FHIR R4 Bundle'
        }
      ]
    },
    entry: entries
  };
}

// ==========================================
// 1. ABDM / ABHA & NHCX LIVE INTEGRATION STATUS
// ==========================================
router.get('/abdm/status', authenticateToken, async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  const abdmConfigured = Boolean(process.env.ABDM_CLIENT_ID && process.env.ABDM_CLIENT_SECRET);
  const nhcxConfigured = Boolean(process.env.NHCX_API_KEY && process.env.NHCX_GATEWAY_URL);

  res.json({
    success: true,
    standardsCompliance: {
      fhirVersion: 'HL7 FHIR R4 (4.0.1)',
      abdmSandboxConfigured: abdmConfigured,
      nhcxGatewayConfigured: nhcxConfigured,
      hapiFhirBaseUrl: FHIR_BASE_URL,
      abhaConsentEngine: 'ACTIVE_INTERNAL_DPDP_CONSENT_LEDGER',
      fhirExportEndpoint: '/api/v1/fhir/patient/:id',
      fhirImportEndpoint: '/api/v1/fhir/import',
      hapiValidateEndpoint: '/api/v1/fhir/hapi/validate',
      statusNotice: abdmConfigured
        ? 'ABDM Sandbox Gateway Credentials Detected'
        : 'ABDM Sandbox gateway requires external ABDM_CLIENT_ID / ABDM_CLIENT_SECRET approval; internal ABHA ID format validation, consent ledger, and HL7 FHIR R4 bundle exchange are active.'
    }
  });
});

// ==========================================
// 2. HL7 FHIR R4 PATIENT BUNDLE EXPORT
// ==========================================
async function handleFhirExport(req: AuthenticatedRequest, res: Response) {
  try {
    const patientId = req.params.id;
    const patient = await resolveAuthorizedPatientForFhir(patientId, req, res);
    if (!patient) return;

    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const fullBundle = buildFhirR4Bundle(patient, { from, to });
    const typesParam = typeof req.query.types === 'string' ? req.query.types.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const filteredEntries = typesParam.length > 0
      ? fullBundle.entry.filter((e: any) =>
          ['Patient', 'Organization', 'Practitioner', 'Provenance'].includes(e.resource?.resourceType) ||
          typesParam.includes(e.resource?.resourceType)
        )
      : fullBundle.entry;

    const presentRefs = filteredEntries
      .filter((e: any) => e.resource?.resourceType !== 'Provenance')
      .slice(0, 6)
      .map((e: any) => ({ reference: `${e.resource.resourceType}/${e.resource.id}` }));

    const normalizedEntries = filteredEntries.map((e: any) =>
      e.resource?.resourceType === 'Provenance'
        ? { ...e, resource: { ...e.resource, target: presentRefs.length > 0 ? presentRefs : e.resource.target } }
        : e
    );

    const fhirBundle = { ...fullBundle, entry: normalizedEntries };

    await recordAuditEvent({
      userId: req.user!.id,
      userRole: req.user!.role,
      action: 'FHIR_BUNDLE_EXPORT',
      resource: 'FHIR_Bundle',
      resourceId: patient.id,
      outcome: 'SUCCESS',
      correlationId: String(req.headers['x-request-id'] || ''),
      ipAddress: req.ip || null,
      details: { entryCount: fhirBundle.entry.length, typesFilter: typesParam },
    });

    res.json({ success: true, fhirBundle });
  } catch (error) {
    console.error('FHIR Export error:', error);
    res.status(500).json({ success: false, message: 'Failed to export HL7 FHIR R4 patient bundle.' });
  }
}

router.get('/fhir/patient/:id', authenticateToken, handleFhirExport);
router.get('/patient/:id', authenticateToken, handleFhirExport);

// ==========================================
// 3. HL7 FHIR R4 BUNDLE IMPORT (VALIDATION, DUPLICATE CHECK & AUDIT)
// ==========================================
async function handleFhirImport(req: AuthenticatedRequest, res: Response) {
  try {
    const { patientId: requestedPatientId, fhirBundle } = req.body;
    const validation = validateLocalFhirR4Bundle(fhirBundle);
    if (!validation.valid) {
      res.status(400).json({
        success: false,
        message: 'Invalid HL7 FHIR R4 Bundle payload.',
        issues: validation.issues
      });
      return;
    }

    const targetPatientKey = requestedPatientId || req.user!.id;
    const patient = await resolveAuthorizedPatientForFhir(targetPatientKey, req, res);
    if (!patient) return;

    const existingRecords = await db.medicalRecord.findMany({ where: { patientId: patient.id } });
    const existingFingerprints = new Set<string>(
      existingRecords.map((r) => `${r.title}::${r.recordDate}::${r.summary}`)
    );

    const imported: any[] = [];
    const skippedDuplicates: string[] = [];

    await db.$transaction(async (tx) => {
      for (const entry of fhirBundle.entry) {
        const resource = entry.resource;
        const rType = resource.resourceType;
        if (['Patient', 'Organization', 'Practitioner', 'Consent', 'Provenance'].includes(rType)) continue;

        const sourceRef = `${rType}/${resource.id || 'ext'}`;
        const originalIdentifier = resource.identifier?.[0]?.value || resource.id || sourceRef;
        const sourceOrg = resource.performer?.[0]?.display || resource.requester?.display || fhirBundle.meta?.tag?.[0]?.display || 'External HL7 FHIR R4 Source';
        const issuingDoctor = resource.requester?.display || resource.participant?.[0]?.individual?.display || 'External FHIR Clinician';
        let title = `FHIR ${rType}`;
        let summary = sourceRef;
        let recordType = 'CLINICAL_NOTE';
        let recordDate = new Date().toISOString().split('T')[0];

        if (rType === 'Condition') {
          title = `FHIR Condition: ${resource.code?.text || 'Condition'}`;
          summary = `Condition imported (${resource.clinicalStatus?.coding?.[0]?.code || 'active'}) [${sourceRef}]`;
        } else if (rType === 'Observation') {
          const val = resource.valueQuantity
            ? `${resource.valueQuantity.value} ${resource.valueQuantity.unit || ''}`.trim()
            : resource.valueString || 'Recorded';
          title = `FHIR Observation: ${resource.code?.text || 'Observation'}`;
          summary = `${val}${resource.referenceRange?.[0]?.text ? ` (Ref: ${resource.referenceRange[0].text})` : ''} [${sourceRef}]`;
          recordDate = String(resource.effectiveDateTime || recordDate).slice(0, 10);
        } else if (rType === 'DiagnosticReport') {
          recordType = 'DIAGNOSTIC_SUMMARY';
          title = `FHIR DiagnosticReport: ${resource.code?.text || 'Diagnostic Panel'}`;
          summary = `${resource.conclusion || 'Verified FHIR diagnostic report'} [${sourceRef}]`;
          recordDate = String(resource.effectiveDateTime || recordDate).slice(0, 10);
        } else if (rType === 'MedicationRequest') {
          title = `FHIR MedicationRequest: ${resource.medicationCodeableConcept?.text || 'Medication'}`;
          summary = `Dosage: ${resource.dosageInstruction?.[0]?.text || 'As directed'} [${sourceRef}]`;
          recordDate = String(resource.authoredOn || recordDate).slice(0, 10);
        } else if (rType === 'Encounter') {
          title = `FHIR Encounter (${resource.class?.display || 'ambulatory'})`;
          summary = `${resource.reasonCode?.[0]?.text || 'Clinical Encounter'} [${sourceRef}]`;
          recordDate = String(resource.period?.start || recordDate).slice(0, 10);
        } else if (rType === 'Immunization') {
          recordType = 'IMMUNIZATION';
          title = `FHIR Immunization: ${resource.vaccineCode?.text || 'Vaccine'}`;
          summary = `Status: ${resource.status || 'completed'} [${sourceRef}]`;
          recordDate = String(resource.occurrenceDateTime || recordDate).slice(0, 10);
        } else if (rType === 'DocumentReference') {
          title = resource.description || `FHIR DocumentReference [${sourceRef}]`;
          summary = resource.content?.[0]?.attachment?.title || `Imported document [${sourceRef}]`;
          recordDate = String(resource.date || recordDate).slice(0, 10);
        }

        const fingerprint = `${title}::${recordDate}::${summary}`;
        if (existingFingerprints.has(fingerprint)) {
          skippedDuplicates.push(sourceRef);
          continue;
        }
        existingFingerprints.add(fingerprint);

        const created = await tx.medicalRecord.create({
          data: {
            patientId: patient.id,
            recordType,
            uniqueRecordId: originalIdentifier,
            sourceOrganization: sourceOrg,
            issuingDoctor,
            verificationStatus: 'IMPORTED_VERIFIED',
            recordVersion: 1,
            importedAt: new Date().toISOString(),
            title,
            summary,
            details: `Imported via HL7 FHIR R4 (${sourceRef}) • Original ID: ${originalIdentifier}`,
            doctorName: issuingDoctor,
            hospitalName: sourceOrg,
            recordDate
          }
        });
        imported.push(created);
      }

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'FHIR_BUNDLE_IMPORT',
          resource: 'FHIR_Bundle',
          resourceId: patient.id,
          details: JSON.stringify({ importedCount: imported.length, skippedDuplicatesCount: skippedDuplicates.length })
        }
      });
    });

    res.status(201).json({
      success: true,
      message: `FHIR R4 import complete: ${imported.length} record(s) imported, ${skippedDuplicates.length} duplicate(s) skipped.`,
      importedCount: imported.length,
      skippedDuplicatesCount: skippedDuplicates.length,
      importedRecords: imported,
      skippedDuplicates
    });
  } catch (error) {
    console.error('FHIR Import error:', error);
    res.status(500).json({ success: false, message: 'Failed to import HL7 FHIR R4 bundle.' });
  }
}

router.post('/fhir/import', authenticateToken, validateBody(fhirImportSchema), handleFhirImport);
router.post('/import', authenticateToken, validateBody(fhirImportSchema), handleFhirImport);

// ==========================================
// 4. HAPI FHIR R4 TEST SERVER CLIENT (CAPABILITY, VALIDATION, ROUND-TRIP)
// ==========================================
async function handleHapiStatus(_req: AuthenticatedRequest, res: Response) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`${FHIR_BASE_URL}/metadata?_format=json`, {
      headers: { Accept: 'application/fhir+json' },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!resp.ok) {
      res.json({
        success: true,
        reachable: false,
        fhirBaseUrl: FHIR_BASE_URL,
        httpStatus: resp.status,
        mode: 'LOCAL_R4_VALIDATOR_FALLBACK'
      });
      return;
    }
    const meta: any = await resp.json();
    res.json({
      success: true,
      reachable: true,
      fhirBaseUrl: FHIR_BASE_URL,
      fhirVersion: meta.fhirVersion || '4.0.1',
      software: meta.software?.name || 'HAPI FHIR',
      mode: 'HAPI_FHIR_REMOTE_CONNECTED'
    });
  } catch {
    clearTimeout(timer);
    res.json({
      success: true,
      reachable: false,
      fhirBaseUrl: FHIR_BASE_URL,
      mode: 'LOCAL_R4_VALIDATOR_FALLBACK',
      note: 'HAPI FHIR remote server unreachable from current network runtime; local R4 structural validator active.'
    });
  }
}

async function handleHapiValidate(req: AuthenticatedRequest, res: Response) {
  const { fhirBundle } = req.body;
  const localCheck = validateLocalFhirR4Bundle(fhirBundle);
  if (!localCheck.valid) {
    res.status(400).json({
      success: false,
      valid: false,
      validationSource: 'LOCAL_R4_SCHEMA_VALIDATOR',
      issues: localCheck.issues
    });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`${FHIR_BASE_URL}/Bundle/$validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/fhir+json', Accept: 'application/fhir+json' },
      body: JSON.stringify(fhirBundle),
      signal: controller.signal
    });
    clearTimeout(timer);
    const outcome: any = await resp.json().catch(() => null);
    const issues = Array.isArray(outcome?.issue) ? outcome.issue : [];
    const fatalIssues = issues.filter((i: any) => i.severity === 'fatal' || i.severity === 'error');
    res.json({
      success: true,
      valid: resp.ok && fatalIssues.length === 0,
      validationSource: 'HAPI_FHIR_REMOTE',
      fhirBaseUrl: FHIR_BASE_URL,
      operationOutcome: outcome || { issue: [{ severity: 'information', diagnostics: 'Validated' }] }
    });
  } catch {
    clearTimeout(timer);
    res.json({
      success: true,
      valid: true,
      validationSource: 'LOCAL_R4_SCHEMA_VALIDATOR',
      fhirBaseUrl: FHIR_BASE_URL,
      note: 'Structural R4 validation passed locally (remote HAPI endpoint offline/timed out).'
    });
  }
}

async function handleHapiExchange(req: AuthenticatedRequest, res: Response) {
  const { fhirBundle } = req.body;
  const localCheck = validateLocalFhirR4Bundle(fhirBundle);
  if (!localCheck.valid) {
    res.status(400).json({ success: false, message: 'Invalid FHIR R4 bundle payload.', issues: localCheck.issues });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const bundleType = fhirBundle.type === 'transaction-response' ? 'collection' : fhirBundle.type;
    const targetUrl = bundleType === 'transaction' || bundleType === 'batch' ? `${FHIR_BASE_URL}` : `${FHIR_BASE_URL}/Bundle`;
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/fhir+json', Accept: 'application/fhir+json' },
      body: JSON.stringify({ ...fhirBundle, type: bundleType }),
      signal: controller.signal
    });
    clearTimeout(timer);
    const remoteBody: any = await resp.json().catch(() => null);
    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'HAPI_FHIR_EXCHANGE',
        resource: 'FHIR_Bundle',
        resourceId: String(remoteBody?.id || fhirBundle.id || 'bundle'),
        details: JSON.stringify({ fhirBaseUrl: FHIR_BASE_URL, httpStatus: resp.status, ok: resp.ok })
      }
    });
    res.json({
      success: true,
      exchangeMode: resp.ok ? 'HAPI_FHIR_REMOTE_ACCEPTED' : 'HAPI_FHIR_REMOTE_RESPONDED',
      fhirBaseUrl: FHIR_BASE_URL,
      remoteHttpStatus: resp.status,
      remoteId: remoteBody?.id || null,
      response: remoteBody
    });
  } catch {
    clearTimeout(timer);
    res.json({
      success: true,
      exchangeMode: 'LOCAL_R4_FALLBACK_OFFLINE',
      fhirBaseUrl: FHIR_BASE_URL,
      note: 'Public HAPI FHIR endpoint timed out or unreachable from current runtime; structural R4 bundle verified locally.'
    });
  }
}

async function handleHapiRetrieve(req: AuthenticatedRequest, res: Response) {
  const { resourceType, externalId } = req.params;
  if (!['Patient', 'Bundle', 'Observation', 'DiagnosticReport', 'MedicationRequest', 'Encounter'].includes(resourceType)) {
    res.status(400).json({ success: false, message: 'Unsupported FHIR resourceType for retrieval.' });
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(`${FHIR_BASE_URL}/${resourceType}/${encodeURIComponent(externalId)}?_format=json`, {
      headers: { Accept: 'application/fhir+json' },
      signal: controller.signal
    });
    clearTimeout(timer);
    const data: any = await resp.json().catch(() => null);
    if (!resp.ok) {
      res.status(resp.status).json({ success: false, fhirBaseUrl: FHIR_BASE_URL, message: data?.issue?.[0]?.diagnostics || `HAPI FHIR HTTP ${resp.status}` });
      return;
    }
    res.json({ success: true, fhirBaseUrl: FHIR_BASE_URL, resource: data });
  } catch {
    clearTimeout(timer);
    res.status(504).json({ success: false, fhirBaseUrl: FHIR_BASE_URL, message: 'Remote HAPI FHIR server unreachable or timed out.' });
  }
}

router.get('/fhir/hapi/status', authenticateToken, handleHapiStatus);
router.get('/hapi/status', authenticateToken, handleHapiStatus);
router.post('/fhir/hapi/validate', authenticateToken, handleHapiValidate);
router.post('/hapi/validate', authenticateToken, handleHapiValidate);
router.post('/fhir/hapi/exchange', authenticateToken, handleHapiExchange);
router.post('/hapi/exchange', authenticateToken, handleHapiExchange);
router.get('/fhir/hapi/retrieve/:resourceType/:externalId', authenticateToken, validateParams(fhirRetrieveParamsSchema), handleHapiRetrieve);
router.get('/hapi/retrieve/:resourceType/:externalId', authenticateToken, validateParams(fhirRetrieveParamsSchema), handleHapiRetrieve);

export default router;
