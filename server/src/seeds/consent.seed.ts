import { dateOffsetStr, SeedContext, seedCollection } from './seedUtils.js';

export async function seedConsentAndFhirRecords(ctx: SeedContext): Promise<void> {
  const docUsers = ctx.doctorUsers;
  const patUsers = ctx.patientUsers;
  const primaryPatUser = patUsers[0];
  const primaryDocUser = docUsers[0];

  const statuses = ['APPROVED', 'PENDING', 'REJECTED', 'EXPIRED', 'REVOKED'];
  const consentPayloads: Record<string, any>[] = [];

  const targetConsentCount = Math.min(25, patUsers.length * 2);
  for (let i = 0; i < targetConsentCount; i++) {
    const num = i + 1;
    const patUser = i === 0 ? primaryPatUser : patUsers[i % patUsers.length];
    const docUser = i === 0 ? primaryDocUser : docUsers[(i + 1) % docUsers.length];
    const status = i === 0 ? 'APPROVED' : statuses[i % statuses.length];
    const expiresAt =
      status === 'EXPIRED'
        ? new Date(`${dateOffsetStr(-5)}T23:59:59.000Z`)
        : new Date(`${dateOffsetStr(30)}T23:59:59.000Z`);

    consentPayloads.push({
      id: `seed-cons-${String(num).padStart(3, '0')}`,
      patientId: patUser.id,
      doctorId: docUser.id,
      doctorName: docUser.fullName,
      hospitalName: ctx.hospitals[i % ctx.hospitals.length]?.name || 'Demo Hospital',
      scope: 'ALL_RECORDS',
      categories: JSON.stringify(['MEDICAL_HISTORY', 'CONSULTATIONS', 'PRESCRIPTIONS', 'DIAGNOSTIC_REPORTS']),
      purpose: i % 2 === 0 ? 'Specialist outpatient consultation review (Demo)' : 'FHIR R4 interoperability bundle exchange (Demo)',
      status,
      expiresAt,
      grantedAt: status === 'APPROVED' ? new Date(`${dateOffsetStr(-2)}T10:00:00.000Z`) : null,
      revokedAt: status === 'REVOKED' ? new Date(`${dateOffsetStr(-1)}T14:00:00.000Z`) : null,
      isSyntheticDemo: true,
    });
  }
  ctx.consents = await seedCollection(ctx, 'Consent Records', 'consentRecord', consentPayloads);

  // Seed FHIR Exchange audit / provenance logs for R3 & Phase 14 demonstration
  const fhirPayloads: Record<string, any>[] = [];
  for (let i = 0; i < Math.min(12, ctx.patients.length); i++) {
    const num = i + 1;
    const pat = ctx.patients[i];
    fhirPayloads.push({
      id: `seed-fhir-ex-${String(num).padStart(3, '0')}`,
      patientId: pat.id,
      direction: i % 2 === 0 ? 'EXPORT' : 'IMPORT',
      resourceTypes: JSON.stringify(['Patient', 'Encounter', 'Observation', 'MedicationRequest', 'DiagnosticReport', 'Consent', 'Provenance']),
      bundleId: `BHC-FHIR-BUNDLE-${String(num).padStart(4, '0')}`,
      sourceServer: i % 3 === 0 ? 'https://hapi.fhir.org/baseR4' : 'Bharat HealthConnect FHIR R4 Engine',
      validationOutcome: 'VALID_R4_SYNTHETIC',
      status: 'COMPLETED',
      isSyntheticDemo: true,
    });
  }
  await seedCollection(ctx, 'FHIR Exchanges', 'fhirExchangeRecord', fhirPayloads);
}
