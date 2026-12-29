import {
  clearSecureSosToken,
  downloadAuthenticatedPdf,
  getSecureSosToken,
  mobileApi,
  saveSecureSosToken,
} from './client';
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
  downloadPrescriptionPdf: (rxId: string, referenceNumber?: string) =>
    downloadAuthenticatedPdf(`/v1/prescriptions/${rxId}/pdf`, `${referenceNumber || rxId}.pdf`),
  downloadLabReportPdf: (reportId: string, reportNumber?: string) =>
    downloadAuthenticatedPdf(`/v1/labs/reports/${reportId}/pdf`, `${reportNumber || reportId}.pdf`),
  verifyRecordQr: (token: string) => mobileApi.get(`/v1/records/verify/${encodeURIComponent(token)}`),

  // PHR, Consent & R3 HL7 FHIR R4
  getUnifiedPatientRecords: (patientId: string) => mobileApi.get(`/v1/patients/${patientId}/records`),
  getMyPhr: () => mobileApi.get('/v1/records/phr'),
  getConsents: () => mobileApi.get('/v1/records/consent'),
  grantConsent: (doctorUserId: string, scope = 'ALL_RECORDS', categories?: string[], durationDays = 90) =>
    mobileApi.post('/v1/records/consent', { doctorUserId, scope, categories, durationDays }),
  requestPatientConsent: (payload: { patientId: string; purpose: string; categories: string[]; durationDays?: number }) =>
    mobileApi.post('/v1/records/consent/request', payload),
  respondToConsentRequest: (
    consentId: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; categories?: string[]; durationDays?: number }
  ) => mobileApi.patch(`/v1/records/consent/${consentId}/respond`, payload),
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
  extractReportFile: (formData: FormData) => mobileApi.post('/ai/report-analyzer/extract-file', formData),
  getAiConsents: () => mobileApi.get('/ai/consents'),
  updateAiConsent: (scope: string, granted: boolean) => mobileApi.put('/ai/consents', { scope, granted }),
  getTrainedModels: () => mobileApi.get('/ai/trained-models'),
  uploadVisionImage: (formData: FormData) => mobileApi.post('/ai/vision/upload', formData),
  listVisionImages: () => mobileApi.get('/ai/vision/images'),
  reviewVisionImage: (id: string, payload: Record<string, unknown>) => mobileApi.put(`/ai/vision/${id}/review`, payload),

  // Emergency SOS (Public & Operator — aligned with backend trackingToken & X-SOS-Token)
  async triggerSos(payload: {
    lat?: number;
    lng?: number;
    gpsAccuracyM?: number;
    locationSource?: 'GPS' | 'MANUAL' | 'FALLBACK_CITY';
    pickupAddress?: string;
    emergencyType: string;
    callerName?: string;
    callerPhone?: string;
    forSelf?: boolean;
    notes?: string;
    idempotencyKey?: string;
  }) {
    const res: any = await mobileApi.post('/emergency/sos', payload, { skipAuth: true });
    const sosRef = res?.request?.sosRef || res?.request?.id;
    const tok = res?.request?.trackingToken;
    if (sosRef && tok) {
      await saveSecureSosToken(String(sosRef), String(tok));
    }
    return res;
  },
  async cancelSos(sosRef: string, reason?: string) {
    const tok = await getSecureSosToken(sosRef);
    const res = await mobileApi.post(
      `/emergency/sos/${encodeURIComponent(sosRef)}/cancel`,
      reason ? { reason } : {},
      { headers: tok ? { 'X-SOS-Token': tok } : undefined }
    );
    await clearSecureSosToken(sosRef);
    return res;
  },
  async trackSos(sosRef: string) {
    const tok = await getSecureSosToken(sosRef);
    return mobileApi.get(`/emergency/track/${encodeURIComponent(sosRef)}`, {
      headers: tok ? { 'X-SOS-Token': tok } : undefined,
    });
  },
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

  // Category-Based Appointments
  listCategories: () => mobileApi.get('/v1/categories', { skipAuth: true }),
  listCategoryHospitals: (categoryId: string) => mobileApi.get(`/v1/categories/${categoryId}/hospitals`, { skipAuth: true }),
  listCategoryDoctors: (categoryId: string) => mobileApi.get(`/v1/categories/${categoryId}/doctors`, { skipAuth: true }),
  getDoctorAvailability: (doctorId: string, date?: string) =>
    mobileApi.get(`/v1/doctors/${doctorId}/availability${date ? `?date=${encodeURIComponent(date)}` : ''}`, { skipAuth: true }),

  // Notifications & Family Caregivers
  listNotifications: (lang = 'en', unreadOnly = false) =>
    mobileApi.get(`/notifications?lang=${lang}&unreadOnly=${unreadOnly}`),
  markNotificationRead: (id: string) => mobileApi.patch(`/notifications/${id}/read`, {}),
  markAllNotificationsRead: () => mobileApi.patch('/notifications/read-all', {}),
  getNotificationPreferences: () => mobileApi.get('/notifications/preferences'),
  updateNotificationPreferences: (payload: { inAppEnabled?: boolean; pushEnabled?: boolean; smsEnabled?: boolean }) =>
    mobileApi.put('/notifications/preferences', payload),
  registerPushDeviceToken: (token: string, platform: 'android' | 'ios' | 'web' = 'android') =>
    mobileApi.post('/notifications/device-token', { token, platform }),
  unregisterPushDeviceToken: () => mobileApi.del('/notifications/device-token'),
  listFamilyAndCaregivers: () => mobileApi.get('/family'),
  addFamilyMember: (payload: Record<string, unknown>) => mobileApi.post('/family/members', payload),
  addCaregiverPermission: (payload: Record<string, unknown>) => mobileApi.post('/family/caregivers', payload),
  revokeCaregiverPermission: (id: string) => mobileApi.patch(`/family/caregivers/${id}/revoke`, {}),

  // Government Hierarchy Command Centres
  govNationalOverview: () => mobileApi.get('/v1/government/national/overview'),
  govStateOverview: (stateId = 'AP') => mobileApi.get(`/v1/government/states/${stateId}/overview`),
  govDistrictOverview: (districtId = 'AP-GNT') => mobileApi.get(`/v1/government/districts/${districtId}/overview`),
  govMandalOverview: (mandalId: string) => mobileApi.get(`/v1/government/mandals/${mandalId}/overview`),
  govPublicHealthSignals: () => mobileApi.get('/v1/government/public-health/signals'),
  govReviewSignal: (signalId: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/government/public-health/signals/${signalId}/review`, payload),
  govForecasting: () => mobileApi.get('/v1/government/forecasting'),
  govIntegrationStatuses: () => mobileApi.get('/v1/monitoring/integrations'),

  // Healthcare Accessibility GIS & Public Health Surveillance
  gisFacilities: () => mobileApi.get('/v1/accessibility/facilities'),
  gisCoverage: () => mobileApi.get('/v1/accessibility/coverage'),
  gisUnderservedRegions: () => mobileApi.get('/v1/accessibility/underserved-regions'),
  gisRecommendations: () => mobileApi.get('/v1/accessibility/recommendations'),
  gisReviewRecommendation: (id: string, payload: Record<string, unknown>) =>
    mobileApi.patch(`/v1/accessibility/recommendations/${id}/review`, payload),
  surveillanceTrends: () => mobileApi.get('/v1/surveillance/trends'),
  surveillanceSignals: () => mobileApi.get('/v1/surveillance/signals'),
  surveillanceReportEvent: (payload: Record<string, unknown>) => mobileApi.post('/v1/surveillance/events', payload),
  surveillanceReviewSignal: (id: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/surveillance/signals/${id}/review`, payload),

  // Rural PHC Alert System & ASHA/ANM Field Ops
  nearbyPhcs: (lat = 16.4419, lng = 80.5582) =>
    mobileApi.get(`/v1/rural/facilities/nearby?lat=${lat}&lng=${lng}`, { skipAuth: true }),
  listRuralRequests: () => mobileApi.get('/v1/rural/requests'),
  createRuralRequest: (payload: Record<string, unknown>) => mobileApi.post('/v1/rural/requests', payload),
  acknowledgeRuralRequest: (requestId: string, payload: Record<string, unknown> = {}) =>
    mobileApi.post(`/v1/rural/requests/${requestId}/acknowledge`, payload),
  assignRuralWorker: (requestId: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/rural/requests/${requestId}/assign`, payload),
  escalateRuralRequest: (requestId: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/rural/requests/${requestId}/escalate`, payload),
  completeRuralRequest: (requestId: string, payload: Record<string, unknown> = {}) =>
    mobileApi.post(`/v1/rural/requests/${requestId}/complete`, payload),
  ashaWorkspace: () => mobileApi.get('/v1/rural/asha/workspace'),
  recordAshaVisit: (payload: Record<string, unknown>) => mobileApi.post('/v1/rural/asha/visits', payload),
  syncAshaBatch: (items: unknown[]) => mobileApi.post('/v1/rural/asha/sync', { items }),

  // Maternal & Child Healthcare
  listMaternalProfiles: () => mobileApi.get('/v1/maternal'),
  maternalGovtSummary: () => mobileApi.get('/v1/maternal/govt-summary'),
  registerMaternalProfile: (payload: Record<string, unknown>) => mobileApi.post('/v1/maternal/register', payload),
  recordAntenatalVisit: (maternalId: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/maternal/${maternalId}/visits`, payload),
  registerChildProfile: (payload: Record<string, unknown>) => mobileApi.post('/v1/children/register', payload),
  recordChildImmunization: (childId: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/children/${childId}/immunizations`, payload),

  // Mobile Medical Units & Village Camps
  listMobileUnits: () => mobileApi.get('/v1/mobile-units'),
  updateMobileUnitLocation: (unitId: string, payload: { latitude: number; longitude: number; dutyActive: boolean }) =>
    mobileApi.post(`/v1/mobile-units/${unitId}/location`, payload),
  listMedicalCamps: () => mobileApi.get('/v1/medical-camps'),
  recordCampVisit: (campId: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/medical-camps/${campId}/visits`, payload),

  // Remote Specialist Consultation
  listSpecialists: () => mobileApi.get('/v1/specialists'),
  listSpecialistReferrals: () => mobileApi.get('/v1/specialist-referrals'),
  createSpecialistReferral: (payload: Record<string, unknown>) => mobileApi.post('/v1/specialist-referrals', payload),
  grantReferralConsent: (id: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/specialist-referrals/${id}/consent`, payload),
  acceptSpecialistReferral: (id: string, payload: Record<string, unknown> = {}) =>
    mobileApi.post(`/v1/specialist-referrals/${id}/accept`, payload),
  listRemoteConsultations: () => mobileApi.get('/v1/remote-consultations'),
  completeRemoteConsultation: (id: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/remote-consultations/${id}/complete`, payload),

  // Alerts, Multilingual Feedback & 5-Tier Grievances
  listGovAlerts: () => mobileApi.get('/v1/alerts'),
  acknowledgeGovAlert: (alertId: string) => mobileApi.post(`/v1/alerts/${alertId}/acknowledge`, {}),
  submitModuleFeedback: (payload: Record<string, unknown>) => mobileApi.post('/v1/feedback', payload),
  feedbackAnalytics: () => mobileApi.get('/v1/feedback/analytics'),
  listGrievances: () => mobileApi.get('/v1/grievances'),
  submitGrievance: (payload: Record<string, unknown>) => mobileApi.post('/v1/grievances', payload),
  escalateGrievance: (id: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/grievances/${id}/escalate`, payload),
  resolveGrievance: (id: string, payload: Record<string, unknown>) =>
    mobileApi.post(`/v1/grievances/${id}/resolve`, payload),
};
