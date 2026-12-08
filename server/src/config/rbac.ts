export const ALL_ROLES = [
  'CENTRAL_ADMIN',
  'HOSPITAL_ADMIN',
  'HOSPITAL_RECEPTIONIST',
  'DOCTOR',
  'NURSE',
  'HOSPITAL_STAFF',
  'PATIENT',
  'PHARMACIST',
  'PHARMACY_ADMIN',
  'LAB_ADMIN',
  'LAB_STAFF',
  'SUPPLIER',
  'AMBULANCE_OPERATOR',
  'BLOOD_BANK_ADMIN',
  'INSURANCE_ADMIN'
] as const;

export type SystemRole = (typeof ALL_ROLES)[number];

// Roles allowed when registering as a provider organization/clinician (always PENDING_VERIFICATION)
export const REGISTERABLE_PROVIDER_MAP: Record<string, SystemRole> = {
  Doctor: 'DOCTOR',
  Hospital: 'HOSPITAL_ADMIN',
  Pharmacy: 'PHARMACY_ADMIN',
  Pharmacist: 'PHARMACIST',
  'Diagnostic Lab': 'LAB_ADMIN',
  Supplier: 'SUPPLIER',
  'Ambulance Service': 'AMBULANCE_OPERATOR',
  'Blood Bank': 'BLOOD_BANK_ADMIN',
  'Insurance Provider': 'INSURANCE_ADMIN'
};

export interface RoleMetadata {
  code: SystemRole;
  name: string;
  description: string;
  isPrivileged: boolean;
  redirectUrl: string;
  frontendRole: string;
  permissions: string[];
}

export const ROLE_MATRIX: Record<SystemRole, RoleMetadata> = {
  CENTRAL_ADMIN: {
    code: 'CENTRAL_ADMIN',
    name: 'Central Platform Administrator',
    description: 'Platform governance, provider approvals, audit logs, disputes, and system configuration.',
    isPrivileged: true,
    redirectUrl: '/admin',
    frontendRole: 'admin',
    permissions: [
      'platform.admin',
      'providers.verify',
      'users.manage',
      'audit.read',
      'disputes.manage',
      'finance.read',
      'analytics.platform',
      'system.config'
    ]
  },
  HOSPITAL_ADMIN: {
    code: 'HOSPITAL_ADMIN',
    name: 'Hospital Administrator',
    description: 'Manages own hospital branches, departments, staff, wards, beds, OT, and billing.',
    isPrivileged: true,
    redirectUrl: '/hospital',
    frontendRole: 'hospital',
    permissions: [
      'hospital.manage',
      'hospital.branches',
      'hospital.staff',
      'beds.manage',
      'admissions.manage',
      'ot.manage',
      'queues.manage',
      'billing.manage',
      'finance.read',
      'complaints.manage',
      'analytics.hospital'
    ]
  },
  HOSPITAL_RECEPTIONIST: {
    code: 'HOSPITAL_RECEPTIONIST',
    name: 'Hospital Receptionist',
    description: 'OPD check-in, walk-in registration, token calling, visitor logs, and cashier billing.',
    isPrivileged: true,
    redirectUrl: '/receptionist',
    frontendRole: 'receptionist',
    permissions: [
      'opd.checkin',
      'appointments.manage',
      'queues.manage',
      'visitors.manage',
      'billing.collect',
      'admissions.request'
    ]
  },
  DOCTOR: {
    code: 'DOCTOR',
    name: 'Doctor',
    description: 'Consultations, digital prescriptions, lab referrals, ward rounds, OT surgeries, and consented record access.',
    isPrivileged: true,
    redirectUrl: '/doctor',
    frontendRole: 'doctor',
    permissions: [
      'doctor.consult',
      'prescriptions.write',
      'lab.refer',
      'inpatients.round',
      'ot.operate',
      'records.read_consented',
      'telemedicine.conduct',
      'vision.review'
    ]
  },
  NURSE: {
    code: 'NURSE',
    name: 'Nurse',
    description: 'Ward nursing notes, vitals tracking, medication administration, bed readiness, and triage.',
    isPrivileged: true,
    redirectUrl: '/nurse',
    frontendRole: 'nurse',
    permissions: [
      'nursing.notes',
      'vitals.record',
      'beds.view',
      'admissions.view',
      'triage.emergency',
      'tasks.manage'
    ]
  },
  HOSPITAL_STAFF: {
    code: 'HOSPITAL_STAFF',
    name: 'Hospital Staff',
    description: 'Admissions desk, housekeeping, bed cleaning verification, maintenance, and billing support.',
    isPrivileged: true,
    redirectUrl: '/staff/dashboard',
    frontendRole: 'staff',
    permissions: [
      'beds.manage',
      'cleaning.manage',
      'maintenance.manage',
      'queues.manage',
      'billing.collect',
      'admissions.manage'
    ]
  },
  PATIENT: {
    code: 'PATIENT',
    name: 'Patient',
    description: 'Appointments, personal health records, dependents, AI assistant, pharmacy orders, and payments.',
    isPrivileged: false,
    redirectUrl: '/patient',
    frontendRole: 'patient',
    permissions: [
      'patient.self',
      'appointments.book',
      'records.self',
      'consent.manage',
      'orders.place',
      'payments.pay',
      'ai.use',
      'emergency.sos',
      'family.manage'
    ]
  },
  PHARMACIST: {
    code: 'PHARMACIST',
    name: 'Pharmacist',
    description: 'QR/barcode dispensing, prescription verification, inventory transactions, and order fulfillment.',
    isPrivileged: true,
    redirectUrl: '/pharmacy',
    frontendRole: 'pharmacy',
    permissions: [
      'pharmacy.dispense',
      'pharmacy.inventory',
      'pharmacy.qr_sale',
      'pharmacy.orders',
      'pharmacy.prescriptions_verify'
    ]
  },
  PHARMACY_ADMIN: {
    code: 'PHARMACY_ADMIN',
    name: 'Pharmacy Administrator',
    description: 'Pharmacy catalog pricing, staff oversight, supplier purchase orders, and branch inventory.',
    isPrivileged: true,
    redirectUrl: '/pharmacy/admin',
    frontendRole: 'pharmacy_admin',
    permissions: [
      'pharmacy.manage',
      'pharmacy.dispense',
      'pharmacy.inventory',
      'pharmacy.qr_sale',
      'pharmacy.orders',
      'pharmacy.purchase_orders',
      'pharmacy.prescriptions_verify'
    ]
  },
  LAB_ADMIN: {
    code: 'LAB_ADMIN',
    name: 'Diagnostic Laboratory Administrator',
    description: 'Test catalog pricing, lab technician oversight, report approval, and corrections.',
    isPrivileged: true,
    redirectUrl: '/laboratory',
    frontendRole: 'laboratory',
    permissions: [
      'lab.manage',
      'lab.catalog',
      'lab.samples',
      'lab.reports_upload',
      'lab.reports_correct',
      'queues.manage'
    ]
  },
  LAB_STAFF: {
    code: 'LAB_STAFF',
    name: 'Laboratory Technician',
    description: 'Home/lab sample collection, barcode tracking, analyte result entry, and report upload.',
    isPrivileged: true,
    redirectUrl: '/laboratory/samples',
    frontendRole: 'lab_staff',
    permissions: [
      'lab.samples',
      'lab.results_enter',
      'lab.reports_upload'
    ]
  },
  SUPPLIER: {
    code: 'SUPPLIER',
    name: 'Medical Supplier',
    description: 'Wholesale medicine dispatch, purchase orders, and medical equipment rental listings.',
    isPrivileged: true,
    redirectUrl: '/supplier',
    frontendRole: 'supplier',
    permissions: [
      'supplier.orders',
      'supplier.catalog',
      'equipment.rental_manage'
    ]
  },
  AMBULANCE_OPERATOR: {
    code: 'AMBULANCE_OPERATOR',
    name: 'Ambulance Operator',
    description: 'Emergency SOS dispatch queue, ambulance fleet status, GPS tracking updates, and hospital handoff.',
    isPrivileged: true,
    redirectUrl: '/ambulance',
    frontendRole: 'ambulance',
    permissions: [
      'ambulance.fleet',
      'emergency.dispatch',
      'emergency.gps_update'
    ]
  },
  BLOOD_BANK_ADMIN: {
    code: 'BLOOD_BANK_ADMIN',
    name: 'Blood Bank Administrator',
    description: 'Blood group & component inventory, donor eligibility, expiry alerts, and emergency blood requests.',
    isPrivileged: true,
    redirectUrl: '/blood-bank',
    frontendRole: 'blood_bank',
    permissions: [
      'bloodbank.manage',
      'bloodbank.inventory',
      'bloodbank.donors',
      'bloodbank.requests'
    ]
  },
  INSURANCE_ADMIN: {
    code: 'INSURANCE_ADMIN',
    name: 'Insurance Administrator',
    description: 'Policy verification workflows, hospital eligibility checks, and cashless/reimbursement claim adjudication.',
    isPrivileged: true,
    redirectUrl: '/insurance',
    frontendRole: 'insurance',
    permissions: [
      'insurance.manage',
      'insurance.policies_verify',
      'insurance.claims_adjudicate'
    ]
  }
};

export function getPermissionsForRole(role: string): string[] {
  const meta = ROLE_MATRIX[role as SystemRole];
  return meta ? meta.permissions : [];
}

export function getRedirectUrlForRole(role: string): string {
  const meta = ROLE_MATRIX[role as SystemRole];
  return meta ? meta.redirectUrl : '/patient';
}

export function hasPermission(role: string, permission: string): boolean {
  return getPermissionsForRole(role).includes(permission);
}
