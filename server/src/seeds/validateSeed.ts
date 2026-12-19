import { db } from '../db.js';
import { getFirebaseDiagnostics } from '../services/firebaseAdmin.js';

export interface RelationshipCheckResult {
  name: string;
  checkedCount: number;
  brokenCount: number;
  passed: boolean;
  details?: string;
}

export interface ValidationReport {
  mode: string;
  timestamp: string;
  allPassed: boolean;
  counts: Record<string, number>;
  checks: RelationshipCheckResult[];
}

export async function validateSeedIntegrity(): Promise<ValidationReport> {
  const diag = getFirebaseDiagnostics();

  const [
    users,
    patients,
    hospitals,
    departments,
    categories,
    doctors,
    appointments,
    consultations,
    prescriptions,
    pharmacies,
    medicines,
    inventories,
    batches,
    labs,
    testBookings,
    diagnosticReports,
    suppliers,
    purchaseOrders,
    shipments,
    beds,
    admissions,
    ambulances,
    emergencyRequests,
    invoices,
    notifications,
    consents,
  ] = await Promise.all([
    db.user.findMany({ select: { id: true, role: true } }),
    db.patientProfile.findMany({ select: { id: true, userId: true } }),
    db.hospital.findMany({ select: { id: true, name: true } }),
    db.hospitalDepartment.findMany({ select: { id: true, hospitalId: true } }),
    db.medicalCategory.findMany({ select: { id: true, isActive: true } }),
    db.doctorProfile.findMany({ select: { id: true, userId: true, hospitalId: true, categoryId: true } }),
    db.appointment.findMany({ select: { id: true, patientId: true, doctorId: true, hospitalId: true } }),
    db.consultation.findMany({ select: { id: true, appointmentId: true, patientId: true, doctorId: true } }),
    db.prescription.findMany({ select: { id: true, consultationId: true, patientId: true, doctorId: true } }),
    db.pharmacy.findMany({ select: { id: true } }),
    db.medicine.findMany({ select: { id: true } }),
    db.inventory.findMany({ select: { id: true, pharmacyId: true, medicineId: true } }),
    db.medicineBatch.findMany({ select: { id: true, pharmacyId: true, medicineId: true } }),
    db.diagnosticLaboratory.findMany({ select: { id: true } }),
    db.testBooking.findMany({ select: { id: true, patientId: true, laboratoryId: true } }),
    db.diagnosticReport.findMany({ select: { id: true, patientId: true, laboratoryId: true } }),
    db.supplier.findMany({ select: { id: true } }),
    db.purchaseOrder.findMany({ select: { id: true, supplierId: true, pharmacyId: true, medicineId: true } }),
    db.shipmentRecord.findMany({ select: { id: true, purchaseOrderId: true, supplierId: true } }),
    db.bed.findMany({ select: { id: true, hospitalId: true, status: true } }),
    db.admission.findMany({ select: { id: true, patientId: true, bedId: true, status: true, admissionStatus: true } }),
    db.ambulance.findMany({ select: { id: true } }),
    db.emergencyRequest.findMany({ select: { id: true } }),
    db.invoice.findMany({ select: { id: true, patientId: true, hospitalId: true } }),
    db.notification.findMany({ select: { id: true, userId: true } }),
    db.consentRecord.findMany({ select: { id: true, patientId: true, doctorId: true } }),
  ]);

  const userIds = new Set(users.map((u: any) => u.id));
  const patIds = new Set(patients.map((p: any) => p.id));
  const hospIds = new Set(hospitals.map((h: any) => h.id));
  const docIds = new Set(doctors.map((d: any) => d.id));
  const aptIds = new Set(appointments.map((a: any) => a.id));
  const conIds = new Set(consultations.map((c: any) => c.id));
  const pharmIds = new Set(pharmacies.map((p: any) => p.id));
  const medIds = new Set(medicines.map((m: any) => m.id));
  const labIds = new Set(labs.map((l: any) => l.id));
  const supIds = new Set(suppliers.map((s: any) => s.id));
  const poIds = new Set(purchaseOrders.map((p: any) => p.id));
  const bedIds = new Set(beds.map((b: any) => b.id));

  const checks: RelationshipCheckResult[] = [];

  const checkFk = (name: string, rows: any[], pred: (r: any) => boolean) => {
    const broken = rows.filter((r) => !pred(r)).length;
    checks.push({ name, checkedCount: rows.length, brokenCount: broken, passed: broken === 0 });
  };

  checkFk('doctors -> user & hospital', doctors, (d) => userIds.has(d.userId) && hospIds.has(d.hospitalId));
  checkFk('appointments -> patient, doctor, hospital', appointments, (a) => patIds.has(a.patientId) && docIds.has(a.doctorId) && hospIds.has(a.hospitalId));
  checkFk('consultations -> appointment, patient, doctor', consultations, (c) => aptIds.has(c.appointmentId) && patIds.has(c.patientId) && docIds.has(c.doctorId));
  checkFk('prescriptions -> consultation, patient, doctor', prescriptions, (p) => conIds.has(p.consultationId) && patIds.has(p.patientId) && docIds.has(p.doctorId));
  checkFk('pharmacyInventory -> pharmacy & medicine', inventories, (inv) => pharmIds.has(inv.pharmacyId) && medIds.has(inv.medicineId));
  checkFk('medicineBatches -> pharmacy & medicine', batches, (b) => pharmIds.has(b.pharmacyId) && medIds.has(b.medicineId));
  checkFk('testBookings -> patient & laboratory', testBookings, (tb) => patIds.has(tb.patientId) && labIds.has(tb.laboratoryId));
  checkFk('diagnosticReports -> patient & laboratory', diagnosticReports, (dr) => patIds.has(dr.patientId) && labIds.has(dr.laboratoryId));
  checkFk('purchaseOrders -> supplier, pharmacy, medicine', purchaseOrders, (po) => supIds.has(po.supplierId) && pharmIds.has(po.pharmacyId) && medIds.has(po.medicineId));
  checkFk('shipments -> purchaseOrder & supplier', shipments, (sh) => poIds.has(sh.purchaseOrderId) && supIds.has(sh.supplierId));
  checkFk('admissions -> patient & bed', admissions, (adm) => patIds.has(adm.patientId) && bedIds.has(adm.bedId));
  checkFk('invoices -> patient & hospital', invoices, (inv) => patIds.has(inv.patientId) && (!inv.hospitalId || hospIds.has(inv.hospitalId)));
  checkFk('notifications -> user', notifications, (n) => userIds.has(n.userId));
  checkFk('consents -> patient user & doctor user', consents, (c) => userIds.has(c.patientId) && userIds.has(c.doctorId));

  // Verify no active bed double-allocation
  const activeBedsAssigned = admissions.filter((a: any) => (a.admissionStatus || a.status) === 'ADMITTED').map((a: any) => a.bedId);
  const bedCollision = activeBedsAssigned.length - new Set(activeBedsAssigned).size;
  checks.push({
    name: 'admissions unique active bed allocation',
    checkedCount: activeBedsAssigned.length,
    brokenCount: bedCollision,
    passed: bedCollision === 0,
  });

  const counts = {
    users: users.length,
    patients: patients.length,
    hospitals: hospitals.length,
    departments: departments.length,
    medicalCategories: categories.length,
    doctors: doctors.length,
    appointments: appointments.length,
    consultations: consultations.length,
    prescriptions: prescriptions.length,
    pharmacies: pharmacies.length,
    medicines: medicines.length,
    inventories: inventories.length,
    batches: batches.length,
    labs: labs.length,
    diagnosticRequests: testBookings.length,
    diagnosticReports: diagnosticReports.length,
    suppliers: suppliers.length,
    purchaseOrders: purchaseOrders.length,
    shipments: shipments.length,
    beds: beds.length,
    admissions: admissions.length,
    ambulances: ambulances.length,
    emergencyRequests: emergencyRequests.length,
    invoices: invoices.length,
    notifications: notifications.length,
    consents: consents.length,
  };

  // Persist aggregated Dashboard Summary document so Admin/Hospital dashboards avoid repeated full scans!
  await db.dashboardSummary.upsert({
    where: { id: 'summary-central-admin' },
    update: {
      summaryJson: JSON.stringify(counts),
      totalPatients: counts.patients,
      totalDoctors: counts.doctors,
      totalHospitals: counts.hospitals,
      totalPharmacies: counts.pharmacies,
      totalLabs: counts.labs,
      totalSuppliers: counts.suppliers,
      totalAppointments: counts.appointments,
      totalConsultations: counts.consultations,
      totalPrescriptions: counts.prescriptions,
      totalDiagnosticReports: counts.diagnosticReports,
      totalPurchaseOrders: counts.purchaseOrders,
      totalAdmissions: counts.admissions,
      totalEmergencyRequests: counts.emergencyRequests,
      totalInvoices: counts.invoices,
      isSyntheticDemo: true,
    },
    create: {
      id: 'summary-central-admin',
      scope: 'CENTRAL_ADMIN',
      summaryJson: JSON.stringify(counts),
      totalPatients: counts.patients,
      totalDoctors: counts.doctors,
      totalHospitals: counts.hospitals,
      totalPharmacies: counts.pharmacies,
      totalLabs: counts.labs,
      totalSuppliers: counts.suppliers,
      totalAppointments: counts.appointments,
      totalConsultations: counts.consultations,
      totalPrescriptions: counts.prescriptions,
      totalDiagnosticReports: counts.diagnosticReports,
      totalPurchaseOrders: counts.purchaseOrders,
      totalAdmissions: counts.admissions,
      totalEmergencyRequests: counts.emergencyRequests,
      totalInvoices: counts.invoices,
      isSyntheticDemo: true,
    },
  });

  return {
    mode: diag.mode,
    timestamp: new Date().toISOString(),
    allPassed: checks.every((c) => c.passed),
    counts,
    checks,
  };
}
