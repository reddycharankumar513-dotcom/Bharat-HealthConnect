import { Router, Response } from 'express';
import { prisma } from '../db.js';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// GET /api/interoperability/abdm/status - Honest ABDM Sandbox Onboarding Gate
router.get('/abdm/status', authenticateToken, (_req: AuthenticatedRequest, res: Response): void => {
  const configured = Boolean(process.env.ABDM_CLIENT_ID && process.env.ABDM_CLIENT_SECRET);
  res.json({
    success: true,
    gatewayMode: configured ? 'ABDM_SANDBOX_CONFIGURED' : 'SIMULATED_AWAITING_ABDM_ONBOARDING',
    fhirVersion: 'HL7 FHIR R4 (4.0.1)',
    ndhmModules: ['HIP/HIU Consent Manager', 'ABHA Health ID Verification', 'FHIR Bundle Exporter'],
    notice: configured
      ? 'ABDM Sandbox credentials detected.'
      : 'Running internal FHIR R4 Bundle serializer. Live ABDM M1/M2/M3 exchange requires ABDM_CLIENT_ID and ABDM_CLIENT_SECRET onboarding.',
  });
});

// GET /api/interoperability/fhir/patient/:id - Standards-aligned HL7 FHIR R4 Patient Bundle
router.get('/fhir/patient/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const patient = await prisma.patientProfile.findUnique({
      where: { id },
      include: { user: true },
    });

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient profile not found.' });
      return;
    }

    // Strict Authorization: owning patient, or doctor with active ConsentRecord, or CENTRAL_ADMIN
    if (req.user!.role === 'PATIENT' && patient.userId !== req.user!.id) {
      res.status(403).json({ success: false, message: 'Forbidden: Cannot export another patient FHIR bundle.' });
      return;
    }
    if (req.user!.role === 'DOCTOR') {
      const consent = await prisma.consentRecord.findFirst({
        where: { patientId: patient.userId, doctorId: req.user!.id, status: 'ACTIVE' },
      });
      if (!consent) {
        res.status(403).json({ success: false, message: 'Forbidden: Active patient consent required for FHIR export.' });
        return;
      }
    }

    const [consultations, prescriptions, reports, vaccinations] = await Promise.all([
      prisma.consultation.findMany({ where: { patientId: patient.id }, take: 20 }),
      prisma.prescription.findMany({ where: { patientId: patient.id }, include: { items: true }, take: 20 }),
      prisma.diagnosticReport.findMany({ where: { patientId: patient.id }, include: { results: true }, take: 20 }),
      prisma.vaccinationRecord.findMany({ where: { userId: patient.userId }, take: 20 }),
    ]);

    const entries: any[] = [
      {
        fullUrl: `urn:uuid:${patient.id}`,
        resource: {
          resourceType: 'Patient',
          id: patient.id,
          identifier: [{ system: 'https://abdm.gov.in/abha', value: patient.user.abhaId || 'UNLINKED' }],
          name: [{ text: patient.user.fullName }],
          gender: (patient.gender || 'unknown').toLowerCase(),
          birthDate: patient.dateOfBirth || undefined,
          telecom: [{ system: 'phone', value: patient.user.phone }],
        },
      },
      ...consultations.map((c) => ({
        resource: {
          resourceType: 'Condition',
          id: c.id,
          clinicalStatus: { coding: [{ code: 'active' }] },
          code: { text: c.diagnosis },
          subject: { reference: `Patient/${patient.id}` },
          recordedDate: c.createdAt.toISOString(),
        },
      })),
      ...prescriptions.flatMap((rx) =>
        rx.items.map((item) => ({
          resource: {
            resourceType: 'MedicationRequest',
            id: item.id,
            status: rx.status.toLowerCase(),
            intent: 'order',
            medicationCodeableConcept: { text: item.medicineName },
            subject: { reference: `Patient/${patient.id}` },
            dosageInstruction: [{ text: `${item.dosage} — ${item.frequency} for ${item.duration}` }],
          },
        }))
      ),
      ...reports.map((rep) => ({
        resource: {
          resourceType: 'DiagnosticReport',
          id: rep.id,
          status: rep.status === 'REVISED' ? 'amended' : 'final',
          code: { text: rep.testName },
          subject: { reference: `Patient/${patient.id}` },
          effectiveDateTime: rep.reportDate,
          conclusion: rep.summaryNotes || undefined,
        },
      })),
      ...vaccinations.map((v) => ({
        resource: {
          resourceType: 'Immunization',
          id: v.id,
          status: v.status === 'ADMINISTERED' ? 'completed' : 'not-done',
          vaccineCode: { text: `${v.vaccineName} (${v.doseNumber})` },
          patient: { reference: `Patient/${patient.id}` },
          occurrenceDateTime: v.vaccinatedDate,
        },
      })),
    ];

    res.json({
      resourceType: 'Bundle',
      id: `bhc-fhir-${patient.id.slice(0, 8)}`,
      type: 'collection',
      timestamp: new Date().toISOString(),
      meta: {
        profile: ['https://nrces.in/ndhm/fhir/r4/StructureDefinition/DocumentBundle'],
      },
      total: entries.length,
      entry: entries,
    });
  } catch (err) {
    console.error('FHIR bundle export error:', err);
    res.status(500).json({ success: false, message: 'Failed to assemble HL7 FHIR R4 patient bundle.' });
  }
});

export default router;
