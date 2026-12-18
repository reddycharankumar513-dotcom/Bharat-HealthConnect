import { mobileApi } from './client';
import { signInMobileWithFirebaseEmail, isMobileFirebaseConfigured } from '../firebase/firebaseClient';

export const healthcareApi = {
  // Health & Roles
  health: () => mobileApi.get('/health', { skipAuth: true }),
  roles: () => mobileApi.get('/auth/roles', { skipAuth: true }),

  // Authentication
  async login(identifier: string, password: string, rememberMe = true) {
    if (isMobileFirebaseConfigured() && identifier.includes('@')) {
      try {
        const idToken = await signInMobileWithFirebaseEmail(identifier.trim(), password);
        if (idToken) {
          return await mobileApi.post('/auth/firebase-session', { idToken }, { skipAuth: true });
        }
      } catch {
        // Fallback to backend credential verification for demo or phone logins
      }
    }
    return mobileApi.post('/auth/login', { identifier: identifier.trim(), password, rememberMe }, { skipAuth: true });
  },
  firebaseSession: (idToken: string) => mobileApi.post('/auth/firebase-session', { idToken }, { skipAuth: true }),
  register: (payload: Record<string, unknown>) => mobileApi.post('/auth/register', payload, { skipAuth: true }),
  me: () => mobileApi.get('/auth/me'),
  logout: () => mobileApi.post('/auth/logout', {}),
  forgotPassword: (email: string) => mobileApi.post('/auth/forgot-password', { email }, { skipAuth: true }),

  // Patient Discovery & R1 Booking / Clinical
  discoverFacilities: (lat = 17.4241, lng = 78.4125, type = 'ALL') =>
    mobileApi.get(`/hospital/discover-nearby?lat=${lat}&lng=${lng}&type=${type}`, { skipAuth: true }),
  listHospitals: () => mobileApi.get('/hospital/directory', { skipAuth: true }),
  listDoctors: (search?: string) =>
    mobileApi.get(`/v1/appointments/doctors${search ? `?search=${encodeURIComponent(search)}` : ''}`, { skipAuth: true }),
  listAppointments: () => mobileApi.get('/v1/appointments'),
  bookAppointment: (payload: { doctorId: string; hospitalId?: string; date: string; timeSlot: string; type?: string; symptoms?: string }) =>
    mobileApi.post('/v1/appointments', payload),
  cancelAppointment: (id: string) => mobileApi.patch(`/v1/appointments/${id}/cancel`, {}),
  rescheduleAppointment: (id: string, date: string, timeSlot: string) =>
    mobileApi.patch(`/v1/appointments/${id}/reschedule`, { date, timeSlot }),

  // Doctor Consultations & Rx
  signConsultation: (payload: {
    appointmentId: string;
    diagnosis: string;
    clinicalNotes: string;
    prescriptions: Array<{ medicineName: string; dosage: string; frequency: string; duration: string; instructions?: string }>;
    labTestIds?: string[];
    followUpDate?: string;
  }) => mobileApi.post('/v1/consultations', payload),
  listPrescriptions: () => mobileApi.get('/v1/prescriptions'),
  getDoctorProfile: () => mobileApi.get('/appointments/doctors/me'),
  updateDoctorAvailability: (payload: Record<string, unknown>) => mobileApi.patch('/appointments/doctors/availability', payload),

  // Pharmacy, QR Scanner & Supplier
  listPharmacyInventory: () => mobileApi.get('/v1/pharmacy/inventory'),
  lookupQrCode: (code: string) => mobileApi.get(`/pharmacy/qr/lookup?code=${encodeURIComponent(code)}`),
  dispensePrescription: (rxId: string, quantityPerItem = 1) =>
    mobileApi.post(`/v1/pharmacy/prescriptions/${rxId}/dispense`, { quantityPerItem }),
  recordPharmacySale: (payload: Record<string, unknown>) => mobileApi.post('/pharmacy/sale', payload),
  listMarketplaceMedicines: () => mobileApi.get('/marketplace/medicines'),
  placeMedicineOrder: (payload: Record<string, unknown>) => mobileApi.post('/marketplace/orders', payload),
  listMedicineOrders: () => mobileApi.get('/marketplace/orders'),
  listSupplierOrders: () => mobileApi.get('/supplier/orders'),

  // Diagnostic Laboratory
  listLabTests: () => mobileApi.get('/v1/labs/tests', { skipAuth: true }),
  listLabBookings: () => mobileApi.get('/v1/labs/bookings'),
  bookLabTest: (payload: Record<string, unknown>) => mobileApi.post('/v1/labs/bookings', payload),
  updateSampleStatus: (bookingId: string, payload: Record<string, unknown>) =>
    mobileApi.put(`/v1/labs/bookings/${bookingId}/sample-status`, payload),
  publishLabResults: (bookingId: string, payload: { entries: any[]; pathologistName?: string; summaryNotes?: string }) =>
    mobileApi.post(`/v1/labs/bookings/${bookingId}/results`, payload),
  listMyReports: () => mobileApi.get('/lab/reports/my-reports'),

  // PHR, Consent & R3 HL7 FHIR R4
  getUnifiedPatientRecords: (patientId: string) => mobileApi.get(`/v1/patients/${patientId}/records`),
  getMyPhr: () => mobileApi.get('/v1/records/phr'),
  getConsents: () => mobileApi.get('/v1/records/consent'),
  grantConsent: (doctorUserId: string, scope = 'ALL_RECORDS') => mobileApi.post('/v1/records/consent', { doctorUserId, scope }),
  revokeConsent: (consentId: string) => mobileApi.patch(`/v1/records/consent/${consentId}/revoke`, {}),
  exportFhirBundle: (patientId: string) => mobileApi.get(`/v1/fhir/patient/${patientId}`),
  importFhirBundle: (fhirBundle: Record<string, unknown>) => mobileApi.post('/v1/fhir/import', { fhirBundle }),
  hapiStatus: () => mobileApi.get('/v1/fhir/hapi/status'),
  hapiValidate: (fhirBundle: Record<string, unknown>) => mobileApi.post('/v1/fhir/hapi/validate', { fhirBundle }),
  hapiExchange: (fhirBundle: Record<string, unknown>) => mobileApi.post('/v1/fhir/hapi/exchange', { fhirBundle }),

  // AI Multi-Agent, Report Analyzer, MedVision & Trained ML Models
  aiChat: (payload: { message: string; language?: string; inputMode?: string; consentHistoryUsed?: boolean }) =>
    mobileApi.post('/ai/orchestrator/chat', payload),
  analyzeReport: (payload: { reportText?: string; entries?: any[] }) => mobileApi.post('/ai/report-analyzer', payload),
  getTrainedModels: () => mobileApi.get('/ai/trained-models'),
  uploadVisionImage: (formData: FormData) => mobileApi.post('/ai/vision/upload', formData),
  listVisionImages: () => mobileApi.get('/ai/vision/images'),
  reviewVisionImage: (id: string, payload: Record<string, unknown>) => mobileApi.put(`/ai/vision/${id}/review`, payload),

  // Emergency SOS (Public & Operator)
  triggerSos: (payload: {
    latitude?: number;
    longitude?: number;
    accuracyMeters?: number;
    manualLocation?: string;
    emergencyType: string;
    patientName?: string;
    contactPhone?: string;
    isForSelf?: boolean;
  }) => mobileApi.post('/emergency/sos', payload, { skipAuth: true }),
  cancelSos: (sosRef: string) => mobileApi.post(`/emergency/sos/${sosRef}/cancel`, {}, { skipAuth: true }),
  trackSos: (sosRef: string) => mobileApi.get(`/emergency/track/${sosRef}`, { skipAuth: true }),
  nearbyEmergency: (lat: number, lng: number) => mobileApi.get(`/emergency/nearby?lat=${lat}&lng=${lng}`, { skipAuth: true }),
  listAmbulances: () => mobileApi.get('/emergency/ambulances'),
  respondDispatch: (attemptId: string, decision: 'ACCEPT' | 'DECLINE') =>
    mobileApi.post(`/emergency/dispatch/${attemptId}/respond`, { decision }),

  // Additional Hospital / Extended Workspaces (28-Dashboard Parity)
  hospitalOverview: () => mobileApi.get('/hospital/overview'),
  listBeds: () => mobileApi.get('/beds'),
  listWards: () => mobileApi.get('/beds/wards'),
  listQueues: () => mobileApi.get('/queues'),
  listSurgeries: () => mobileApi.get('/hospital/ot'),
  bloodBankInventory: () => mobileApi.get('/blood-bank/inventory'),
  insuranceClaims: () => mobileApi.get('/insurance/claims'),
  telemedicineSessions: () => mobileApi.get('/telemedicine/sessions'),
  homeCareBookings: () => mobileApi.get('/home-care/bookings'),
  equipmentRentals: () => mobileApi.get('/rentals'),
  vaccinations: () => mobileApi.get('/vaccinations'),
  financeDashboard: () => mobileApi.get('/finance/dashboard'),
  hrOverview: () => mobileApi.get('/operations/hr'),
  maintenanceTasks: () => mobileApi.get('/operations/maintenance'),
  supportTickets: () => mobileApi.get('/operations/support'),
  adminStats: () => mobileApi.get('/admin/stats'),
  adminAuditLogs: (page = 1) => mobileApi.get(`/admin/audit-logs?page=${page}&limit=25`),
  adminIntegrations: () => mobileApi.get('/admin/integrations'),
};
