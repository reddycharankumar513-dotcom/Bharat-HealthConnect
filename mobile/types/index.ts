import { z } from 'zod';

export type SupportedLanguage = 'en-IN' | 'te-IN' | 'hi-IN' | 'ta-IN' | 'kn-IN' | 'ml-IN';

export type SystemRole =
  | 'CENTRAL_ADMIN'
  | 'HOSPITAL_ADMIN'
  | 'HOSPITAL_RECEPTIONIST'
  | 'DOCTOR'
  | 'NURSE'
  | 'HOSPITAL_STAFF'
  | 'PATIENT'
  | 'PHARMACIST'
  | 'PHARMACY_ADMIN'
  | 'LAB_ADMIN'
  | 'LAB_STAFF'
  | 'SUPPLIER'
  | 'AMBULANCE_OPERATOR'
  | 'BLOOD_BANK_ADMIN'
  | 'INSURANCE_ADMIN'
  // Government & Community Healthcare Hierarchy Roles (total 29 parity with server RBAC)
  | 'NATIONAL_HEALTH_ADMIN'
  | 'STATE_HEALTH_ADMIN'
  | 'DISTRICT_MHO'
  | 'DISTRICT_HEALTH_ADMIN'
  | 'MANDAL_HEALTH_OFFICER'
  | 'PHC_MEDICAL_OFFICER'
  | 'CHC_MEDICAL_OFFICER'
  | 'PUBLIC_HEALTH_OFFICER'
  | 'ASHA_WORKER'
  | 'ANM_WORKER'
  | 'GOVT_PHARMACY_ADMIN'
  | 'GOVT_GRIEVANCE_OFFICER'
  | 'GOVT_HEALTHCARE_AUDITOR'
  | 'EMERGENCY_COORDINATION_OFFICER';

export interface MobileAuthUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: SystemRole;
  city?: string;
  state?: string;
  abhaId?: string;
  organizationId?: string | null;
  hospitalId?: string | null;
  pharmacyId?: string | null;
  laboratoryId?: string | null;
  supplierId?: string | null;
}

export const ROLE_TO_ROUTE_GROUP: Record<SystemRole, string> = {
  PATIENT: '/(patient)/home',
  DOCTOR: '/(doctor)/dashboard',
  HOSPITAL_ADMIN: '/(hospital)/dashboard',
  HOSPITAL_RECEPTIONIST: '/(hospital)/reception',
  NURSE: '/(hospital)/nursing',
  HOSPITAL_STAFF: '/(hospital)/ipd-beds',
  PHARMACIST: '/(pharmacy)/dashboard',
  PHARMACY_ADMIN: '/(pharmacy)/dashboard',
  LAB_ADMIN: '/(laboratory)/dashboard',
  LAB_STAFF: '/(laboratory)/dashboard',
  SUPPLIER: '/(pharmacy)/supplier',
  AMBULANCE_OPERATOR: '/(emergency)/ambulance',
  BLOOD_BANK_ADMIN: '/(hospital)/blood-bank',
  INSURANCE_ADMIN: '/(hospital)/insurance',
  CENTRAL_ADMIN: '/(admin)/dashboard',
  NATIONAL_HEALTH_ADMIN: '/(government)/overview',
  STATE_HEALTH_ADMIN: '/(government)/overview',
  DISTRICT_MHO: '/(government)/overview',
  DISTRICT_HEALTH_ADMIN: '/(government)/overview',
  MANDAL_HEALTH_OFFICER: '/(government)/overview',
  PUBLIC_HEALTH_OFFICER: '/(government)/alerts',
  GOVT_PHARMACY_ADMIN: '/(government)/overview',
  GOVT_GRIEVANCE_OFFICER: '/(government)/grievances',
  GOVT_HEALTHCARE_AUDITOR: '/(government)/overview',
  EMERGENCY_COORDINATION_OFFICER: '/(emergency)/control-room',
  PHC_MEDICAL_OFFICER: '/(community-health)/phc',
  CHC_MEDICAL_OFFICER: '/(community-health)/phc',
  ASHA_WORKER: '/(community-health)/asha',
  ANM_WORKER: '/(community-health)/asha',
};

const ROUTE_GROUP_ALLOWED_ROLES: Record<string, SystemRole[]> = {
  '(patient)': ['PATIENT', 'CENTRAL_ADMIN'],
  '(doctor)': ['DOCTOR', 'CHC_MEDICAL_OFFICER', 'CENTRAL_ADMIN'],
  '(hospital)': ['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'NURSE', 'HOSPITAL_STAFF', 'BLOOD_BANK_ADMIN', 'INSURANCE_ADMIN', 'DOCTOR', 'PATIENT', 'SUPPLIER', 'CENTRAL_ADMIN'],
  '(pharmacy)': ['PHARMACIST', 'PHARMACY_ADMIN', 'SUPPLIER', 'CENTRAL_ADMIN'],
  '(laboratory)': ['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN'],
  '(emergency)': ['PATIENT', 'DOCTOR', 'NURSE', 'AMBULANCE_OPERATOR', 'EMERGENCY_COORDINATION_OFFICER', 'HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'CENTRAL_ADMIN'],
  '(admin)': ['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'PHARMACY_ADMIN', 'LAB_ADMIN', 'DOCTOR', 'PATIENT'],
  '(government)': ['CENTRAL_ADMIN', 'NATIONAL_HEALTH_ADMIN', 'STATE_HEALTH_ADMIN', 'DISTRICT_MHO', 'DISTRICT_HEALTH_ADMIN', 'MANDAL_HEALTH_OFFICER', 'PUBLIC_HEALTH_OFFICER', 'GOVT_PHARMACY_ADMIN', 'GOVT_GRIEVANCE_OFFICER', 'GOVT_HEALTHCARE_AUDITOR', 'EMERGENCY_COORDINATION_OFFICER'],
  '(community-health)': ['PATIENT', 'ASHA_WORKER', 'ANM_WORKER', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'DOCTOR', 'NURSE', 'CENTRAL_ADMIN', 'DISTRICT_MHO', 'STATE_HEALTH_ADMIN'],
  '(specialist)': ['DOCTOR', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'PATIENT', 'CENTRAL_ADMIN'],
  '(mobile-medical-unit)': ['PATIENT', 'DOCTOR', 'NURSE', 'PHARMACIST', 'LAB_STAFF', 'HOSPITAL_STAFF', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'ASHA_WORKER', 'ANM_WORKER', 'DISTRICT_HEALTH_ADMIN', 'STATE_HEALTH_ADMIN', 'CENTRAL_ADMIN'],
};

export function isWebOnlyRole(role: SystemRole | undefined | null): boolean {
  if (!role) return false;
  return new Set<SystemRole>([
    'CENTRAL_ADMIN',
    'HOSPITAL_ADMIN',
    'HOSPITAL_RECEPTIONIST',
    'NURSE',
    'HOSPITAL_STAFF',
    'SUPPLIER',
    'BLOOD_BANK_ADMIN',
    'INSURANCE_ADMIN',
    'NATIONAL_HEALTH_ADMIN',
    'STATE_HEALTH_ADMIN',
    'DISTRICT_MHO',
    'DISTRICT_HEALTH_ADMIN',
    'MANDAL_HEALTH_OFFICER',
    'PUBLIC_HEALTH_OFFICER',
    'GOVT_PHARMACY_ADMIN',
    'GOVT_GRIEVANCE_OFFICER',
    'GOVT_HEALTHCARE_AUDITOR',
  ]).has(role);
}

export function canRoleAccessRouteGroup(role: SystemRole | undefined | null, groupSegment: string): boolean {
  if (!groupSegment.startsWith('(')) return true;
  if (!role) return groupSegment === '(auth)' || groupSegment === '(emergency)';
  if (groupSegment === '(auth)') return true;
  const allowed = ROUTE_GROUP_ALLOWED_ROLES[groupSegment];
  return allowed ? allowed.includes(role) : role === 'CENTRAL_ADMIN';
}

export interface WorkspaceDefinition {
  id: string;
  number: number;
  title: string;
  route: string;
  roles: SystemRole[];
  category: 'Clinical' | 'Hospital Ops' | 'Supply & Lab' | 'Emergency & Care' | 'AI & Governance';
}

export const WORKSPACES_28: WorkspaceDefinition[] = [
  { id: 'super-admin', number: 1, title: 'Super Admin & Control', route: '/(admin)/dashboard', roles: ['CENTRAL_ADMIN'], category: 'AI & Governance' },
  { id: 'patient-portal', number: 2, title: 'Patient Portal', route: '/(patient)/home', roles: ['PATIENT'], category: 'Clinical' },
  { id: 'doctor-portal', number: 3, title: 'Doctor Console', route: '/(doctor)/dashboard', roles: ['DOCTOR'], category: 'Clinical' },
  { id: 'hospital-admin', number: 4, title: 'Hospital Administration', route: '/(hospital)/dashboard', roles: ['HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Hospital Ops' },
  { id: 'reception-opd', number: 5, title: 'Reception & OPD Desk', route: '/(hospital)/reception', roles: ['HOSPITAL_RECEPTIONIST', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Hospital Ops' },
  { id: 'nursing-station', number: 6, title: 'Nursing Station', route: '/(hospital)/nursing', roles: ['NURSE', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Hospital Ops' },
  { id: 'ipd-bed-icu', number: 7, title: 'IPD, Bed & ICU Grid', route: '/(hospital)/ipd-beds', roles: ['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'NURSE', 'CENTRAL_ADMIN'], category: 'Hospital Ops' },
  { id: 'operation-theatre', number: 8, title: 'Operation Theatre', route: '/(hospital)/ot', roles: ['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'CENTRAL_ADMIN'], category: 'Hospital Ops' },
  { id: 'hr-staff', number: 9, title: 'HR & Staff Roster', route: '/(hospital)/hr', roles: ['HOSPITAL_ADMIN', 'CENTRAL_ADMIN', 'HOSPITAL_STAFF'], category: 'Hospital Ops' },
  { id: 'pharmacy-admin', number: 10, title: 'Pharmacy Administration', route: '/(pharmacy)/dashboard', roles: ['PHARMACY_ADMIN', 'CENTRAL_ADMIN'], category: 'Supply & Lab' },
  { id: 'pharmacist-pos', number: 11, title: 'Pharmacist & QR POS', route: '/(pharmacy)/scanner', roles: ['PHARMACIST', 'PHARMACY_ADMIN', 'CENTRAL_ADMIN'], category: 'Supply & Lab' },
  { id: 'medical-supplier', number: 12, title: 'Medical Supplier Hub', route: '/(pharmacy)/supplier', roles: ['SUPPLIER', 'CENTRAL_ADMIN'], category: 'Supply & Lab' },
  { id: 'diagnostic-lab', number: 13, title: 'Diagnostic Laboratory', route: '/(laboratory)/dashboard', roles: ['LAB_ADMIN', 'CENTRAL_ADMIN'], category: 'Supply & Lab' },
  { id: 'lab-technician', number: 14, title: 'Lab Technician Bench', route: '/(laboratory)/bench', roles: ['LAB_STAFF', 'LAB_ADMIN', 'CENTRAL_ADMIN'], category: 'Supply & Lab' },
  { id: 'emergency-control', number: 15, title: 'Emergency Control Room', route: '/(emergency)/control-room', roles: ['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'AMBULANCE_OPERATOR', 'HOSPITAL_RECEPTIONIST'], category: 'Emergency & Care' },
  { id: 'ambulance-ops', number: 16, title: 'Ambulance Operator', route: '/(emergency)/ambulance', roles: ['AMBULANCE_OPERATOR', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
  { id: 'blood-bank', number: 17, title: 'Blood Bank Inventory', route: '/(hospital)/blood-bank', roles: ['BLOOD_BANK_ADMIN', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
  { id: 'insurance-tpa', number: 18, title: 'Insurance & PM-JAY', route: '/(hospital)/insurance', roles: ['INSURANCE_ADMIN', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
  { id: 'telemedicine', number: 19, title: 'Telemedicine Visits', route: '/(hospital)/telemedicine', roles: ['PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Clinical' },
  { id: 'home-healthcare', number: 20, title: 'Home Healthcare', route: '/(patient)/services?tab=homecare', roles: ['PATIENT', 'NURSE', 'HOSPITAL_STAFF', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
  { id: 'equipment-rental', number: 21, title: 'Equipment Rental', route: '/(patient)/services?tab=rentals', roles: ['PATIENT', 'SUPPLIER', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
  { id: 'vaccination', number: 22, title: 'Vaccination & Immunization', route: '/(patient)/services?tab=vaccines', roles: ['PATIENT', 'NURSE', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
  { id: 'offline-billing', number: 23, title: 'Offline Billing & Finance', route: '/(hospital)/finance', roles: ['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'PATIENT'], category: 'Hospital Ops' },
  { id: 'ai-multi-agent', number: 24, title: 'Multi-Agent AI Assistant', route: '/assistant', roles: ['PATIENT', 'DOCTOR', 'CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'NURSE'], category: 'AI & Governance' },
  { id: 'medvision-ai', number: 25, title: 'MedVision AI Quality Gate', route: '/medvision', roles: ['DOCTOR', 'PATIENT', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'AI & Governance' },
  { id: 'predictive-analytics', number: 26, title: 'Predictive Analytics Hub', route: '/(admin)/analytics', roles: ['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'PHARMACY_ADMIN', 'LAB_ADMIN'], category: 'AI & Governance' },
  { id: 'maintenance-housekeeping', number: 27, title: 'Maintenance & Housekeeping', route: '/(hospital)/maintenance', roles: ['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'NURSE', 'CENTRAL_ADMIN'], category: 'Hospital Ops' },
  { id: 'support-grievance', number: 28, title: 'Support & Grievances', route: '/(admin)/support', roles: ['PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'], category: 'AI & Governance' },
];

export const EXTENDED_GOV_RURAL_WORKSPACES: WorkspaceDefinition[] = [
  { id: 'gov-command', number: 29, title: 'National & State Command Centre', route: '/(government)/overview', roles: ['NATIONAL_HEALTH_ADMIN', 'STATE_HEALTH_ADMIN', 'DISTRICT_MHO', 'DISTRICT_HEALTH_ADMIN', 'MANDAL_HEALTH_OFFICER', 'CENTRAL_ADMIN'], category: 'AI & Governance' },
  { id: 'accessibility-gis', number: 30, title: 'Healthcare Accessibility GIS', route: '/(government)/map', roles: ['NATIONAL_HEALTH_ADMIN', 'STATE_HEALTH_ADMIN', 'DISTRICT_MHO', 'PUBLIC_HEALTH_OFFICER', 'CENTRAL_ADMIN'], category: 'AI & Governance' },
  { id: 'surveillance-alerts', number: 31, title: 'Public Health Surveillance', route: '/(government)/alerts', roles: ['PUBLIC_HEALTH_OFFICER', 'STATE_HEALTH_ADMIN', 'DISTRICT_MHO', 'CENTRAL_ADMIN'], category: 'AI & Governance' },
  { id: 'gov-grievances', number: 32, title: 'Grievance & Feedback NLP', route: '/(government)/grievances', roles: ['GOVT_GRIEVANCE_OFFICER', 'STATE_HEALTH_ADMIN', 'DISTRICT_MHO', 'CENTRAL_ADMIN'], category: 'AI & Governance' },
  { id: 'asha-anm', number: 33, title: 'ASHA & ANM Village Field App', route: '/(community-health)/asha', roles: ['ASHA_WORKER', 'ANM_WORKER', 'PHC_MEDICAL_OFFICER', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
  { id: 'phc-desk', number: 34, title: 'PHC / CHC Medical Officer', route: '/(community-health)/phc', roles: ['PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'CENTRAL_ADMIN'], category: 'Clinical' },
  { id: 'maternal-child', number: 35, title: 'Maternal & Child Healthcare', route: '/(community-health)/maternal-child', roles: ['ASHA_WORKER', 'ANM_WORKER', 'PHC_MEDICAL_OFFICER', 'DOCTOR', 'PATIENT', 'CENTRAL_ADMIN'], category: 'Clinical' },
  { id: 'remote-specialist', number: 36, title: 'Remote Specialist Consultation', route: '/(specialist)', roles: ['DOCTOR', 'PHC_MEDICAL_OFFICER', 'CHC_MEDICAL_OFFICER', 'PATIENT', 'CENTRAL_ADMIN'], category: 'Clinical' },
  { id: 'mobile-medical-unit', number: 37, title: 'Mobile Medical Unit (MMU)', route: '/(mobile-medical-unit)/dashboard', roles: ['PHC_MEDICAL_OFFICER', 'DOCTOR', 'NURSE', 'PHARMACIST', 'LAB_STAFF', 'ASHA_WORKER', 'CENTRAL_ADMIN'], category: 'Emergency & Care' },
];

export const LoginFormSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter registered email or phone'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export interface OfflineSyncItem {
  id: string;
  idempotencyKey: string;
  method: 'POST' | 'PUT' | 'PATCH';
  endpoint: string;
  payloadJson: string;
  category: 'APPOINTMENT_REQUEST' | 'EMERGENCY_SOS' | 'VITALS_LOG' | 'CONSENT_UPDATE' | 'RURAL_REQUEST' | 'HOUSEHOLD_VISIT' | 'MATERNAL_VISIT' | 'MOBILE_CLINIC_VISIT';
  status: 'PENDING' | 'SYNCED' | 'CONFLICT' | 'FAILED';
  attempts: number;
  lastError?: string | null;
  createdAt: string;
}

export interface OfflineModelPack {
  id: string;
  name: string;
  category: 'SPEECH_STT' | 'SPEECH_TTS' | 'MEDICAL_KNOWLEDGE' | 'LLM_QUANTIZED' | 'VISION_ONNX';
  runtime: 'whisper.cpp' | 'piper / device-tts' | 'SQLite FTS' | 'llama.cpp' | 'ONNX Runtime Mobile';
  sizeMb: number;
  minRamGb: number;
  languages: SupportedLanguage[] | string[];
  version: string;
  sha256: string;
  requiresDevBuild: boolean;
  installState: 'NOT_DOWNLOADED' | 'DOWNLOADING' | 'PAUSED' | 'INSTALLED' | 'UNSUPPORTED_IN_EXPO_GO';
  progressPct: number;
  localUri?: string;
}
