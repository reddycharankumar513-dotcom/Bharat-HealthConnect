import { prisma } from '../db.js';
import { AuthUser } from '../middleware/auth.js';

export interface ToolExecutionContext {
  user: AuthUser;
  executionId: string;
}

export interface ToolResult<T = any> {
  success: boolean;
  dataSource: 'LIVE_PLATFORM_DATA' | 'GENERAL_CLINICAL_GUIDANCE' | 'EMERGENCY_PROTOCOL';
  consentVerified: boolean;
  data?: T;
  error?: string;
}

async function auditToolCall(
  ctx: ToolExecutionContext,
  toolName: string,
  consentChecked: boolean,
  permissionGranted: boolean,
  inputSummary: string,
  outputSummary: string,
  status: 'SUCCESS' | 'DENIED' | 'ERROR'
): Promise<void> {
  try {
    await prisma.aIAgentToolCall.create({
      data: {
        executionId: ctx.executionId,
        toolName,
        userId: ctx.user.id,
        userRole: ctx.user.role,
        organizationId: ctx.user.organizationId || ctx.user.hospitalId || ctx.user.pharmacyId || ctx.user.laboratoryId || null,
        consentChecked,
        permissionGranted,
        inputSummary: inputSummary.slice(0, 180),
        outputSummary: outputSummary.slice(0, 180),
        status,
      },
    });
  } catch (err) {
    console.warn('Tool call audit write warning:', err);
  }
}

export async function checkAIConsent(userId: string, scope: string): Promise<boolean> {
  const rec = await prisma.aIConsentRecord.findUnique({
    where: { userId_scope: { userId, scope } },
  });
  return Boolean(rec?.granted);
}

export async function runSecureTool<T>(
  ctx: ToolExecutionContext,
  toolName: string,
  allowedRoles: string[],
  requiredConsentScope: string | null,
  inputSummary: string,
  handler: () => Promise<ToolResult<T>>
): Promise<ToolResult<T>> {
  const roleAllowed = allowedRoles.includes('ALL') || allowedRoles.includes(ctx.user.role) || ctx.user.role === 'CENTRAL_ADMIN';
  if (!roleAllowed) {
    await auditToolCall(ctx, toolName, false, false, inputSummary, `Role ${ctx.user.role} denied`, 'DENIED');
    return {
      success: false,
      dataSource: 'LIVE_PLATFORM_DATA',
      consentVerified: false,
      error: `Role ${ctx.user.role} is not authorized to run ${toolName}.`,
    };
  }

  let consentOk = true;
  if (requiredConsentScope && ctx.user.role === 'PATIENT') {
    consentOk = await checkAIConsent(ctx.user.id, requiredConsentScope);
    if (!consentOk) {
      await auditToolCall(ctx, toolName, true, true, inputSummary, `Missing consent ${requiredConsentScope}`, 'DENIED');
      return {
        success: false,
        dataSource: 'LIVE_PLATFORM_DATA',
        consentVerified: false,
        error: `Patient AI consent '${requiredConsentScope}' is currently disabled. Enable it in AI Privacy Controls to read personal records.`,
      };
    }
  }

  try {
    const res = await handler();
    await auditToolCall(
      ctx,
      toolName,
      Boolean(requiredConsentScope),
      true,
      inputSummary,
      res.success ? `OK (${res.dataSource})` : res.error || 'Tool error',
      res.success ? 'SUCCESS' : 'ERROR'
    );
    return res;
  } catch (err: any) {
    await auditToolCall(ctx, toolName, Boolean(requiredConsentScope), true, inputSummary, 'Internal execution error', 'ERROR');
    return {
      success: false,
      dataSource: 'LIVE_PLATFORM_DATA',
      consentVerified: consentOk,
      error: err?.message || 'Tool execution failure',
    };
  }
}

export const SecureTools = {
  async getPatientProfile(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_patient_profile', ['PATIENT', 'DOCTOR', 'NURSE'], 'SYMPTOM_HISTORY', 'self_profile', async () => {
      const profile = await prisma.patientProfile.findUnique({
        where: { userId: ctx.user.id },
        select: { id: true, gender: true, bloodGroup: true, preferredLanguage: true, dateOfBirth: true, allergies: true, chronicConditions: true },
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: profile };
    });
  },

  async getAuthorizedMedicalRecords(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_authorized_medical_records', ['PATIENT', 'DOCTOR'], 'MEDICAL_RECORDS', 'phr_records', async () => {
      if (ctx.user.role === 'PATIENT') {
        const patient = await prisma.patientProfile.findUnique({ where: { userId: ctx.user.id } });
        if (!patient) return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: [] };
        const records = await prisma.medicalRecord.findMany({
          where: { patientId: patient.id },
          select: { id: true, recordType: true, title: true, recordDate: true, summary: true },
          orderBy: { createdAt: 'desc' },
          take: 5,
        });
        return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: records };
      }

      // Doctor sees ONLY consented patient records
      const consents = await prisma.consentRecord.findMany({
        where: { doctorId: ctx.user.id, status: 'ACTIVE' },
        select: { patientId: true },
      });
      const patientUsers = consents.map((c) => c.patientId);
      const profiles = await prisma.patientProfile.findMany({ where: { userId: { in: patientUsers } }, select: { id: true } });
      const records = await prisma.medicalRecord.findMany({
        where: { patientId: { in: profiles.map((p) => p.id) } },
        select: { id: true, recordType: true, title: true, recordDate: true, summary: true },
        take: 10,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: records };
    });
  },

  async searchKnowledgeSources(ctx: ToolExecutionContext, query: string) {
    return runSecureTool(ctx, 'search_knowledge_sources', ['ALL'], null, `rag:${query.slice(0, 40)}`, async () => {
      const all = await prisma.aIKnowledgeSource.findMany({ where: { isActive: true }, take: 12 });
      const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length > 3);
      const matched = all.filter((src) => tokens.some((tk) => `${src.title} ${src.category} ${src.summary}`.toLowerCase().includes(tk)));
      return {
        success: true,
        dataSource: 'GENERAL_CLINICAL_GUIDANCE',
        consentVerified: true,
        data: (matched.length > 0 ? matched : all).slice(0, 3),
      };
    });
  },

  async searchDoctors(ctx: ToolExecutionContext, specialtyHint?: string, cityHint?: string) {
    return runSecureTool(ctx, 'search_doctors', ['ALL'], null, `spec=${specialtyHint || 'all'}`, async () => {
      const doctors = await prisma.doctorProfile.findMany({
        where: {
          verified: true,
          ...(specialtyHint ? { specialty: { contains: specialtyHint } } : {}),
          ...(cityHint ? { hospital: { city: { contains: cityHint } } } : {}),
        },
        include: {
          user: { select: { fullName: true } },
          hospital: { select: { id: true, name: true, city: true } },
        },
        orderBy: { rating: 'desc' },
        take: 5,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: doctors };
    });
  },

  async checkDoctorAvailability(ctx: ToolExecutionContext, doctorId: string, date: string) {
    return runSecureTool(ctx, 'check_doctor_availability', ['ALL'], null, `doc=${doctorId}`, async () => {
      const doctor = await prisma.doctorProfile.findUnique({ where: { id: doctorId }, include: { user: { select: { fullName: true } } } });
      if (!doctor) return { success: false, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, error: 'Doctor not found' };
      const allSlots = (doctor.availableSlots || '09:30 AM, 10:30 AM, 11:30 AM, 04:00 PM').split(',').map((s) => s.trim());
      const booked = await prisma.appointment.findMany({
        where: { doctorId, date, status: { not: 'Cancelled' } },
        select: { timeSlot: true },
      });
      const bookedSet = new Set(booked.map((b) => b.timeSlot));
      const freeSlots = allSlots.filter((s) => !bookedSet.has(s));
      return {
        success: true,
        dataSource: 'LIVE_PLATFORM_DATA',
        consentVerified: true,
        data: { doctorId: doctor.id, doctorName: doctor.user.fullName, fee: doctor.consultationFee, date, freeSlots },
      };
    });
  },

  async listAppointments(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'list_user_appointments', ['PATIENT', 'DOCTOR', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_ADMIN'], null, 'appointments', async () => {
      const where: any = {};
      if (ctx.user.role === 'PATIENT') {
        const p = await prisma.patientProfile.findUnique({ where: { userId: ctx.user.id } });
        where.patientId = p?.id || 'NONE';
      } else if (ctx.user.role === 'DOCTOR') {
        const d = await prisma.doctorProfile.findUnique({ where: { userId: ctx.user.id } });
        where.doctorId = d?.id || 'NONE';
      } else if (ctx.user.hospitalId && ctx.user.role !== 'CENTRAL_ADMIN') {
        where.hospitalId = ctx.user.hospitalId;
      }
      const appointments = await prisma.appointment.findMany({
        where,
        include: {
          doctor: { include: { user: { select: { fullName: true } } } },
          patient: { include: { user: { select: { fullName: true } } } },
          hospital: { select: { name: true } },
        },
        orderBy: { date: 'desc' },
        take: 6,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: appointments };
    });
  },

  async searchPharmaciesAndMedicines(ctx: ToolExecutionContext, query: string) {
    return runSecureTool(ctx, 'search_pharmacies_and_medicines', ['ALL'], null, `med=${query.slice(0, 30)}`, async () => {
      const meds = await prisma.medicine.findMany({
        where: query ? { OR: [{ name: { contains: query } }, { genericName: { contains: query } }] } : {},
        include: {
          inventories: {
            where: { pharmacy: { verificationStatus: 'VERIFIED' } },
            include: { pharmacy: { select: { id: true, name: true, city: true, deliveryAvailable: true } } },
          },
        },
        take: 5,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: meds };
    });
  },

  async listMedicineOrders(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'list_medicine_orders', ['PATIENT', 'PHARMACIST', 'PHARMACY_ADMIN'], null, 'med_orders', async () => {
      const where: any = {};
      if (ctx.user.role === 'PATIENT') {
        const p = await prisma.patientProfile.findUnique({ where: { userId: ctx.user.id } });
        where.patientId = p?.id || 'NONE';
      } else if (ctx.user.pharmacyId && ctx.user.role !== 'CENTRAL_ADMIN') {
        where.pharmacyId = ctx.user.pharmacyId;
      }
      const orders = await prisma.medicineOrder.findMany({
        where,
        include: { pharmacy: { select: { name: true } }, items: { include: { medicine: { select: { name: true } } } } },
        orderBy: { createdAt: 'desc' },
        take: 6,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: orders };
    });
  },

  async getPharmacyInventoryAudit(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_pharmacy_inventory_audit', ['PHARMACIST', 'PHARMACY_ADMIN'], null, 'inv_audit', async () => {
      const where: any = {};
      if (ctx.user.pharmacyId && ctx.user.role !== 'CENTRAL_ADMIN') {
        where.pharmacyId = ctx.user.pharmacyId;
      }
      const [inventories, batches] = await Promise.all([
        prisma.inventory.findMany({
          where,
          include: { medicine: { select: { id: true, name: true, suggestedReorderQty: true, unitPrice: true } }, pharmacy: { select: { id: true, name: true } } },
          take: 25,
        }),
        prisma.medicineBatch.findMany({
          where,
          include: { medicine: { select: { name: true } } },
          orderBy: { expiryDate: 'asc' },
          take: 15,
        }),
      ]);
      const lowStock = inventories.filter((i) => i.totalQuantity - i.reservedQuantity <= i.lowStockThreshold);
      const in90d = new Date(Date.now() + 90 * 86400_000).toISOString().split('T')[0];
      const expiringSoon = batches.filter((b) => b.expiryDate <= in90d);
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: { lowStock, expiringSoon, totalSkus: inventories.length } };
    });
  },

  async searchLabTestsAndBookings(ctx: ToolExecutionContext, query?: string) {
    return runSecureTool(ctx, 'search_lab_tests', ['ALL'], null, `lab=${query || 'all'}`, async () => {
      const tests = await prisma.diagnosticTest.findMany({
        where: query ? { OR: [{ name: { contains: query } }, { category: { contains: query } }] } : {},
        include: { laboratory: { select: { id: true, name: true, city: true } } },
        take: 6,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: tests };
    });
  },

  async getLabBookings(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_lab_bookings', ['PATIENT', 'LAB_ADMIN', 'LAB_STAFF', 'DOCTOR'], null, 'lab_bookings', async () => {
      const where: any = {};
      if (ctx.user.role === 'PATIENT') {
        const p = await prisma.patientProfile.findUnique({ where: { userId: ctx.user.id } });
        where.patientId = p?.id || 'NONE';
      } else if ((ctx.user.role === 'LAB_ADMIN' || ctx.user.role === 'LAB_STAFF') && ctx.user.laboratoryId) {
        where.laboratoryId = ctx.user.laboratoryId;
      }
      const bookings = await prisma.testBooking.findMany({
        where,
        include: { test: { select: { name: true, priceINR: true } }, laboratory: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 6,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: bookings };
    });
  },

  async getPatientReports(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_patient_reports', ['PATIENT', 'DOCTOR', 'LAB_ADMIN', 'LAB_STAFF'], 'REPORT_ANALYSIS', 'lab_reports', async () => {
      const where: any = {};
      if (ctx.user.role === 'PATIENT') {
        const p = await prisma.patientProfile.findUnique({ where: { userId: ctx.user.id } });
        where.patientId = p?.id || 'NONE';
      } else if ((ctx.user.role === 'LAB_ADMIN' || ctx.user.role === 'LAB_STAFF') && ctx.user.laboratoryId) {
        where.laboratoryId = ctx.user.laboratoryId;
      }
      const reports = await prisma.diagnosticReport.findMany({
        where,
        include: { results: true, laboratory: { select: { name: true } } },
        orderBy: { reportDate: 'desc' },
        take: 5,
      });
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: reports };
    });
  },

  async getHospitalOpsSummary(ctx: ToolExecutionContext) {
    return runSecureTool(
      ctx,
      'get_hospital_ops_metrics',
      ['HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'DOCTOR', 'NURSE', 'HOSPITAL_STAFF'],
      null,
      `hosp=${ctx.user.hospitalId || 'all'}`,
      async () => {
        const hospitalFilter = ctx.user.role !== 'CENTRAL_ADMIN' && ctx.user.hospitalId ? { hospitalId: ctx.user.hospitalId } : {};
        const [beds, waitingQueues, activeAdmissions, surgeries] = await Promise.all([
          prisma.bed.findMany({ where: hospitalFilter, select: { status: true, bedCategory: true } }),
          prisma.queueToken.count({ where: { ...hospitalFilter, status: 'WAITING' } }),
          prisma.admission.count({ where: { ...hospitalFilter, admissionStatus: 'ADMITTED' } }),
          prisma.surgerySchedule.count({ where: { ...hospitalFilter, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } }),
        ]);
        const availableBeds = beds.filter((b) => b.status === 'AVAILABLE').length;
        const icuFree = beds.filter((b) => b.bedCategory === 'ICU' && b.status === 'AVAILABLE').length;
        return {
          success: true,
          dataSource: 'LIVE_PLATFORM_DATA',
          consentVerified: true,
          data: {
            totalBeds: beds.length,
            availableBeds,
            icuAvailable: icuFree,
            waitingQueueTokens: waitingQueues,
            activeAdmissions,
            upcomingSurgeries: surgeries,
          },
        };
      }
    );
  },

  async findEmergencyServices(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'find_emergency_services', ['ALL'], null, 'emergency_lookup', async () => {
      const [hospitals, ambulances] = await Promise.all([
        prisma.hospital.findMany({ where: { emergencyAvailable: true }, select: { id: true, name: true, city: true, emergencyPhone: true }, take: 4 }),
        prisma.ambulance.findMany({ where: { status: 'AVAILABLE' }, select: { id: true, vehicleNumber: true, vehicleType: true, city: true }, take: 3 }),
      ]);
      return { success: true, dataSource: 'EMERGENCY_PROTOCOL', consentVerified: true, data: { hospitals, ambulances, helplines: ['112', '108', '102'] } };
    });
  },

  async getInsuranceSummary(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_insurance_summary', ['PATIENT', 'INSURANCE_ADMIN', 'HOSPITAL_ADMIN'], null, 'insurance_summary', async () => {
      const where: any = {};
      if (ctx.user.role === 'PATIENT') {
        const p = await prisma.patientProfile.findUnique({ where: { userId: ctx.user.id } });
        where.patientId = p?.id || 'NONE';
      }
      const [policies, claims, providers] = await Promise.all([
        prisma.insurancePolicy.findMany({ where, take: 5 }),
        prisma.insuranceClaim.findMany({
          where: ctx.user.role === 'PATIENT' && where.patientId ? { policy: { patientId: where.patientId } } : {},
          take: 5,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.insuranceProvider.findMany({ take: 4 }),
      ]);
      return {
        success: true,
        dataSource: 'LIVE_PLATFORM_DATA',
        consentVerified: true,
        data: {
          policies,
          claims,
          providers,
          nhcxLiveConfigured: Boolean(process.env.NHCX_API_KEY),
        },
      };
    });
  },

  async getFollowupsAndMedicalImages(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_upcoming_followups', ['ALL'], null, 'followups_images', async () => {
      const [vaccines, images] = await Promise.all([
        prisma.vaccinationRecord.findMany({ where: { userId: ctx.user.id }, take: 5, orderBy: { createdAt: 'desc' } }),
        prisma.medicalImage.findMany({ where: { userId: ctx.user.id }, include: { analyses: true }, take: 5, orderBy: { createdAt: 'desc' } }),
      ]);
      return { success: true, dataSource: 'LIVE_PLATFORM_DATA', consentVerified: true, data: { vaccines, images } };
    });
  },

  async getPlatformMonitoringSummary(ctx: ToolExecutionContext) {
    return runSecureTool(ctx, 'get_platform_monitoring_summary', ['CENTRAL_ADMIN'], null, 'central_admin_kpis', async () => {
      const [patients, doctors, hospitals, pendingProviders, users] = await Promise.all([
        prisma.patientProfile.count(),
        prisma.doctorProfile.count(),
        prisma.hospital.count(),
        prisma.organization.count({ where: { verificationStatus: 'PENDING_VERIFICATION' } }),
        prisma.user.count(),
      ]);
      return {
        success: true,
        dataSource: 'LIVE_PLATFORM_DATA',
        consentVerified: true,
        data: { patients, doctors, hospitals, pendingProviders, users },
      };
    });
  },
};

// Executes consequential mutations ONLY after human AIApproval confirmation
export async function executeApprovedAction(approvalId: string, user: AuthUser): Promise<any> {
  const approval = await prisma.aIApproval.findUnique({ where: { id: approvalId } });
  if (!approval || approval.userId !== user.id) {
    throw new Error('Approval request not found for your account.');
  }
  if (approval.status !== 'PENDING') {
    throw new Error(`Approval is already in ${approval.status} state.`);
  }

  const payload = JSON.parse(approval.payloadJson || '{}');
  let executionResult: any = {};

  switch (approval.actionType) {
    case 'BOOK_APPOINTMENT': {
      const patient = await prisma.patientProfile.findUnique({ where: { userId: user.id } });
      if (!patient) throw new Error('Patient profile required to confirm appointment.');
      const doctor = await prisma.doctorProfile.findUnique({ where: { id: payload.doctorId }, include: { user: true } });
      if (!doctor) throw new Error('Selected doctor not found.');

      const conflict = await prisma.appointment.findFirst({
        where: { doctorId: doctor.id, date: payload.date, timeSlot: payload.timeSlot, status: { not: 'Cancelled' } },
      });
      if (conflict) throw new Error(`Slot ${payload.timeSlot} on ${payload.date} was just taken.`);

      executionResult = await prisma.$transaction(async (tx) => {
        const appt = await tx.appointment.create({
          data: {
            patientId: patient.id,
            doctorId: doctor.id,
            hospitalId: doctor.hospitalId || 'hosp-aims-hyd',
            date: payload.date,
            timeSlot: payload.timeSlot,
            type: payload.type || 'In-Person',
            fee: doctor.consultationFee,
            paymentStatus: 'Pending',
            symptoms: payload.symptoms || 'Booked via Multi-Agent Assistant',
            status: 'Scheduled',
          },
        });
        const invCount = await tx.invoice.count();
        const inv = await tx.invoice.create({
          data: {
            invoiceNumber: `INV-AI-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`,
            patientId: patient.id,
            hospitalId: doctor.hospitalId,
            doctorId: doctor.id,
            appointmentId: appt.id,
            category: 'CONSULTATION',
            subTotal: doctor.consultationFee,
            totalAmount: doctor.consultationFee,
            outstandingBalance: doctor.consultationFee,
            status: 'PENDING',
            notes: `Confirmed appointment with ${doctor.user.fullName}`,
          },
        });
        return { appointmentId: appt.id, invoiceNumber: inv.invoiceNumber, doctor: doctor.user.fullName, date: payload.date, timeSlot: payload.timeSlot };
      });
      break;
    }

    case 'PLACE_MEDICINE_ORDER': {
      const patient = await prisma.patientProfile.findUnique({ where: { userId: user.id } });
      if (!patient) throw new Error('Patient profile required for medicine orders.');
      const inv = await prisma.inventory.findUnique({
        where: { pharmacyId_medicineId: { pharmacyId: payload.pharmacyId, medicineId: payload.medicineId } },
        include: { medicine: true, pharmacy: true },
      });
      if (!inv || inv.totalQuantity - inv.reservedQuantity < (payload.quantity || 1)) {
        throw new Error('Insufficient stock at selected pharmacy.');
      }
      if (inv.medicine.requiresPrescription && !payload.prescriptionUrl) {
        throw new Error(`Prescription upload is mandatory for ${inv.medicine.name} before order confirmation.`);
      }

      const qty = payload.quantity || 1;
      const unitPrice = inv.unitPrice > 0 ? inv.unitPrice : inv.medicine.unitPrice;
      const total = Math.round(unitPrice * qty * 100) / 100;
      const orderNumber = `ORD-AI-${Date.now().toString().slice(-6)}`;

      executionResult = await prisma.$transaction(async (tx) => {
        await tx.inventory.update({ where: { id: inv.id }, data: { reservedQuantity: inv.reservedQuantity + qty } });
        const invCount = await tx.invoice.count();
        const invoice = await tx.invoice.create({
          data: {
            invoiceNumber: `INV-PH-AI-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`,
            patientId: patient.id,
            category: 'PHARMACY',
            subTotal: total,
            totalAmount: total,
            outstandingBalance: total,
            status: 'PENDING',
            notes: `AI Order ${orderNumber} (${inv.pharmacy.name})`,
          },
        });
        const order = await tx.medicineOrder.create({
          data: {
            orderNumber,
            patientId: patient.id,
            pharmacyId: inv.pharmacyId,
            totalAmount: total,
            invoiceId: invoice.id,
            deliveryType: payload.deliveryType || 'DELIVERY',
            deliveryAddress: payload.deliveryAddress || patient.address || 'Standard Address',
            status: 'PENDING',
            items: { create: [{ medicineId: inv.medicineId, quantity: qty, unitPrice, totalPrice: total }] },
          },
        });
        return { orderNumber: order.orderNumber, invoiceNumber: invoice.invoiceNumber, totalAmount: total };
      });
      break;
    }

    case 'BOOK_LAB_TEST': {
      const patient = await prisma.patientProfile.findUnique({ where: { userId: user.id } });
      const test = await prisma.diagnosticTest.findUnique({ where: { id: payload.testId } });
      if (!patient || !test) throw new Error('Valid patient and diagnostic test are required.');
      const lab = await prisma.diagnosticLaboratory.findFirst({ where: { verificationStatus: 'VERIFIED' } });
      if (!lab) throw new Error('No verified diagnostic laboratory available.');
      const bookingRef = `BHC-AI-LAB-${Date.now().toString().slice(-6)}`;

      executionResult = await prisma.$transaction(async (tx) => {
        const booking = await tx.testBooking.create({
          data: {
            bookingRef,
            patientId: patient.id,
            testId: test.id,
            laboratoryId: lab.id,
            collectionType: payload.collectionType || 'Home Collection',
            scheduledDate: payload.scheduledDate || new Date(Date.now() + 86400_000).toISOString().split('T')[0],
            scheduledTime: payload.scheduledTime || '08:00 AM',
            status: 'BOOKED',
          },
        });
        return { bookingRef: booking.bookingRef, testName: test.name, laboratory: lab.name };
      });
      break;
    }

    case 'CREATE_PURCHASE_ORDER': {
      if (!['PHARMACIST', 'PHARMACY_ADMIN', 'CENTRAL_ADMIN'].includes(user.role)) {
        throw new Error('Only authorized pharmacy roles can confirm purchase orders.');
      }
      const supplier = await prisma.supplier.findFirst();
      if (!supplier) throw new Error('No verified supplier found.');
      const med = await prisma.medicine.findUnique({ where: { id: payload.medicineId } });
      if (!med) throw new Error('Medicine not found.');
      const poNumber = `PO-AI-${Date.now().toString().slice(-6)}`;
      const qty = payload.quantity || med.suggestedReorderQty || 100;
      const po = await prisma.purchaseOrder.create({
        data: {
          poNumber,
          pharmacyId: payload.pharmacyId || user.pharmacyId || (await prisma.pharmacy.findFirst())!.id,
          supplierId: supplier.id,
          medicineId: med.id,
          quantity: qty,
          unitPrice: med.unitPrice * 0.72,
          totalAmount: Math.round(qty * med.unitPrice * 0.72 * 100) / 100,
          status: 'PENDING_APPROVAL',
          notes: 'Created via Inventory Agent confirmation card',
        },
      });
      executionResult = { poNumber: po.poNumber, quantity: po.quantity, medicine: med.name };
      break;
    }

    case 'DISPATCH_EMERGENCY': {
      const available = await prisma.ambulance.findFirst({ where: { status: 'AVAILABLE' } });
      if (available) {
        await prisma.ambulance.update({ where: { id: available.id }, data: { status: 'EN_ROUTE' } });
      }
      const sosRef = `SOS-AI-${Date.now().toString().slice(-6)}`;
      const sos = await prisma.emergencyRequest.create({
        data: {
          sosRef,
          callerName: user.fullName,
          callerPhone: payload.phone || '+91 98000 00108',
          pickupAddress: payload.pickupAddress || 'Emergency GPS Location',
          ambulanceId: available?.id || null,
          severity: 'CRITICAL',
          status: 'DISPATCHED',
          paymentBlocked: false,
        },
      });
      executionResult = { sosRef: sos.sosRef, ambulance: available?.vehicleNumber || '108 Dispatch Queue', paymentBlocked: false };
      break;
    }

    case 'SCHEDULE_REMINDER': {
      const notif = await prisma.notification.create({
        data: {
          userId: user.id,
          title: payload.title || 'Health Follow-up Reminder',
          message: payload.message || 'Scheduled reminder created via Bharat HealthConnect Assistant.',
          category: payload.category || 'appointment',
          actionUrl: payload.actionUrl || '/patient',
        },
      });
      executionResult = { notificationId: notif.id, title: notif.title };
      break;
    }

    default:
      throw new Error(`Unsupported confirmation action: ${approval.actionType}`);
  }

  const updated = await prisma.aIApproval.update({
    where: { id: approval.id },
    data: {
      status: 'EXECUTED',
      decidedAt: new Date(),
      executionResultJson: JSON.stringify(executionResult),
    },
  });

  return { approval: updated, result: executionResult };
}
