import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import {
  computeDoctorAvailability,
  isPastDate,
  isValidIsoDate,
  parseCsvOrJsonList,
} from '../services/availabilityService.js';
import {
  findIdempotencyRecordInTx,
  generateNextUniqueIdInTx,
  generateOpaqueVerificationToken,
  saveIdempotencyRecordInTx,
} from '../services/uniqueIdService.js';
import {
  generatePrescriptionPdfBuffer,
  loadPrivatePdfBuffer,
  storeGeneratedPrivatePdf,
} from '../services/documentService.js';
import { createMultilingualNotificationInTx } from '../services/notificationService.js';

const router = Router();

async function buildAndStorePrescriptionPdf(prescriptionId: string): Promise<{ buffer: Buffer; prescription: any }> {
  const rx = await db.prescription.findUnique({
    where: { id: prescriptionId },
    include: {
      items: true,
      patient: { include: { user: true } },
      doctor: { include: { user: true, hospital: true } },
      consultation: true,
      appointment: true,
    },
  });
  if (!rx) {
    throw Object.assign(new Error('Prescription not found.'), { statusCode: 404 });
  }
  const hospital = rx.hospitalId
    ? await db.hospital.findUnique({ where: { id: rx.hospitalId } })
    : rx.doctor?.hospital || null;
  const verificationToken = rx.verificationToken || generateOpaqueVerificationToken('BHC-VRF');

  const pdfBuffer = await generatePrescriptionPdfBuffer({
    prescriptionNumber: rx.prescriptionNumber,
    consultationNumber: rx.consultation?.consultationNumber || rx.consultationId,
    appointmentNumber: rx.appointment?.appointmentNumber || rx.appointmentId,
    patientCode: rx.patient?.patientCode || rx.patientId,
    patientName: rx.patient?.user?.fullName || 'Patient',
    patientAge: rx.patient?.age || (rx.patient?.dateOfBirth ? 'Adult' : 'N/A'),
    patientGender: rx.patient?.gender || 'N/A',
    patientAllergies: rx.patient?.allergies || 'None recorded',
    patientPhone: rx.patient?.user?.phone || '',
    hospitalName: hospital?.name || 'Bharat HealthConnect Network Hospital',
    hospitalAddress: hospital ? `${hospital.address || ''}, ${hospital.city || ''}, ${hospital.state || ''}`.replace(/^,\s*/, '') : 'India National Healthcare Network',
    doctorName: rx.doctor?.user?.fullName || 'Authorized Physician',
    doctorRegNo: rx.doctor?.registrationNumber || rx.doctor?.mciNumber || 'NMC-VERIFIED',
    doctorSpecialty: rx.doctor?.specialty || 'General Medicine',
    consultationDateTime: new Date(rx.issuedAt || rx.createdAt || Date.now()).toLocaleString('en-IN'),
    clinicalObservations: rx.consultation?.clinicalNotes || '',
    diagnosis: rx.diagnosis || rx.consultation?.diagnosis || '',
    followUpDate: rx.consultation?.followUpDate || undefined,
    instructions: rx.instructions || 'Take medicines as prescribed.',
    status: rx.status || 'ISSUED',
    recordVersion: rx.recordVersion || 1,
    verificationToken,
    items: (rx.items || []).map((i: any) => ({
      medicineName: i.medicineName,
      dosage: i.dosage,
      frequency: i.frequency,
      route: i.route || 'Oral',
      duration: i.duration,
      instructions: i.instructions,
    })),
  });

  const stored = await storeGeneratedPrivatePdf({
    objectPath: `prescriptions/${rx.patientId}/${rx.prescriptionNumber}.pdf`,
    localFileName: `${rx.prescriptionNumber}.pdf`,
    pdfBuffer,
  });

  const updated = await db.prescription.update({
    where: { id: rx.id },
    data: {
      verificationToken,
      pdfPath: stored.path,
      pdfChecksum: stored.checksum,
      storageProvider: stored.storageProvider,
      pdfGeneratedAt: new Date(),
    },
    include: {
      items: true,
      patient: { include: { user: { select: { id: true, fullName: true, abhaId: true, phone: true } } } },
      doctor: { include: { user: { select: { fullName: true } }, hospital: true } },
    },
  });

  return { buffer: pdfBuffer, prescription: updated };
}

// ==========================================
// 1. PUBLIC DOCTOR DISCOVERY & AVAILABILITY
// ==========================================
router.get('/doctors', async (req, res): Promise<void> => {
  try {
    const {
      search,
      specialty,
      specialization,
      language,
      maxFee,
      minExperience,
      symptom,
      categoryId,
      hospitalId,
      city,
      location,
      date,
      consultationType,
    } = req.query;
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));

    if (date && !isValidIsoDate(String(date).trim())) {
      res.status(400).json({ success: false, message: 'Invalid date parameter. Expected YYYY-MM-DD.' });
      return;
    }

    const doctors = await db.doctorProfile.findMany({
      where: {
        verified: true,
        ...(hospitalId ? { hospitalId: String(hospitalId) } : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, city: true, state: true, status: true, avatarUrl: true } },
        hospital: { select: { id: true, name: true, city: true, state: true, operatingHours: true } },
        category: { select: { id: true, name: true, nameHi: true, nameTe: true, slug: true } },
        department: { select: { id: true, name: true, code: true } },
      },
      orderBy: { rating: 'desc' },
    });

    let filtered = doctors.filter((d: any) => {
      if (d.user?.status === 'SUSPENDED') return false;
      const q = ((search as string) || '').toLowerCase().trim();
      const s = ((symptom as string) || '').toLowerCase().trim();
      const sp = ((specialty as string) || (specialization as string) || '').toLowerCase().trim();
      const lang = ((language as string) || '').toLowerCase().trim();
      const cityQ = ((city as string) || (location as string) || '').toLowerCase().trim();
      const catQ = ((categoryId as string) || '').trim();
      const cTypeQ = ((consultationType as string) || '').toLowerCase().trim();
      const capFee = maxFee ? Number(maxFee) : Infinity;
      const floorExp = minExperience ? Number(minExperience) : 0;

      const catMatch = !catQ || catQ === 'all' || d.categoryId === catQ;
      const symMatch =
        !s ||
        (d.treatedSymptoms || '').toLowerCase().includes(s) ||
        (d.conditions || '').toLowerCase().includes(s) ||
        d.specialty.toLowerCase().includes(s);

      const qMatch =
        !q ||
        d.user.fullName.toLowerCase().includes(q) ||
        d.specialty.toLowerCase().includes(q) ||
        (d.hospital?.name || '').toLowerCase().includes(q) ||
        (d.hospital?.city || '').toLowerCase().includes(q) ||
        (d.treatedSymptoms || '').toLowerCase().includes(q);

      const spMatch = !sp || sp === 'all' || d.specialty.toLowerCase().includes(sp);
      const langMatch = !lang || lang === 'all' || d.languages.toLowerCase().includes(lang);
      const cityMatch =
        !cityQ ||
        cityQ === 'all' ||
        String(d.hospital?.city || d.user?.city || '').toLowerCase().includes(cityQ);
      const feeMatch = Number(d.consultationFee) <= capFee;
      const expMatch = Number(d.experienceYears || 0) >= floorExp;
      const cTypeMatch =
        !cTypeQ ||
        cTypeQ === 'all' ||
        String(d.consultationTypes || 'In-Person, Video Consultation, Follow-up')
          .toLowerCase()
          .includes(cTypeQ);

      return catMatch && symMatch && qMatch && spMatch && langMatch && cityMatch && feeMatch && expMatch && cTypeMatch;
    });

    if (date) {
      const checked = await Promise.all(
        filtered.map(async (d: any) => {
          const av = await computeDoctorAvailability(d.id, String(date).trim());
          return av.data?.available ? { ...d, availabilityForDate: av.data } : null;
        })
      );
      filtered = checked.filter(Boolean);
    }

    const enriched = filtered.map((d: any) => ({
      ...d,
      languagesList: parseCsvOrJsonList(d.languages),
      consultationTypesList: parseCsvOrJsonList(d.consultationTypes, ['In-Person', 'Video Consultation', 'Follow-up']),
      availableDaysList: parseCsvOrJsonList(d.availableDays),
      availableSlotsList: parseCsvOrJsonList(d.availableSlots),
      treatedSymptomsList: parseCsvOrJsonList(d.treatedSymptoms),
      conditionsList: parseCsvOrJsonList(d.conditions),
    }));

    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = enriched.slice((page - 1) * limit, page * limit);
    res.json({ success: true, doctors: paged, total, page, totalPages });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load verified doctors.');
  }
});

// Doctor fetches own profile & availability
router.get('/doctors/me', authenticateToken, requireRole(['DOCTOR']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const doctor = await db.doctorProfile.findUnique({
      where: { userId: req.user!.id },
      include: { user: { select: { fullName: true, email: true, phone: true } }, hospital: true }
    });
    if (!doctor) {
      res.status(404).json({ success: false, message: 'Doctor profile not found.' });
      return;
    }
    res.json({ success: true, doctor });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load doctor profile.');
  }
});

// Doctor updates consultation availability days & slots
router.patch('/doctors/availability', authenticateToken, requireRole(['DOCTOR']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { availableDays, availableSlots } = req.body;
    const doctor = await db.doctorProfile.update({
      where: { userId: req.user!.id },
      data: {
        ...(availableDays ? { availableDays: Array.isArray(availableDays) ? availableDays.join(', ') : String(availableDays) } : {}),
        ...(availableSlots ? { availableSlots: Array.isArray(availableSlots) ? availableSlots.join(', ') : String(availableSlots) } : {})
      }
    });
    res.json({ success: true, message: 'Doctor OPD schedule updated.', doctor });
  } catch (err) {
    sendRouteError(res, err, 'Failed to update schedule.');
  }
});

// ==========================================
// 2. LIST APPOINTMENTS (ROLE-SCOPED)
// ==========================================
router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: any = {};

    if (req.user!.role === 'PATIENT') {
      const patient = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
      if (!patient) {
        res.json({ success: true, appointments: [] });
        return;
      }
      where.patientId = patient.id;
    } else if (req.user!.role === 'DOCTOR') {
      const doctor = await db.doctorProfile.findUnique({ where: { userId: req.user!.id } });
      if (!doctor) {
        res.json({ success: true, appointments: [] });
        return;
      }
      where.doctorId = doctor.id;
    } else if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.hospitalId) {
      where.hospitalId = req.user!.hospitalId;
    }

    const appointments = await db.appointment.findMany({
      where,
      include: {
        patient: { include: { user: { select: { id: true, fullName: true, phone: true, email: true, abhaId: true } } } },
        doctor: { include: { user: { select: { id: true, fullName: true } } } },
        hospital: { select: { id: true, name: true, city: true } },
        category: { select: { id: true, name: true, nameHi: true, nameTe: true, slug: true } },
        department: { select: { id: true, name: true, code: true } },
        consultation: { include: { prescription: { include: { items: true } } } }
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
    });

    res.json({ success: true, appointments });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve appointments.');
  }
});

// ==========================================
// 3. BOOK APPOINTMENT (ATOMIC + INVOICE)
// ==========================================
router.post('/', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const {
      doctorId,
      hospitalId,
      categoryId,
      departmentId,
      date,
      timeSlot,
      type,
      symptoms,
      patientId: explicitPatientId,
      strictSchedule,
    } = req.body;

    if (!doctorId || !date || !timeSlot) {
      res.status(400).json({ success: false, message: 'Doctor, date, and time slot are required.' });
      return;
    }

    const cleanDate = String(date).trim();
    const cleanSlot = String(timeSlot).trim();
    if (!isValidIsoDate(cleanDate)) {
      res.status(400).json({ success: false, message: 'Invalid appointment date format. Use YYYY-MM-DD.' });
      return;
    }
    if (isPastDate(cleanDate)) {
      res.status(400).json({ success: false, message: 'Cannot book appointments for past dates.' });
      return;
    }

    let patient = null;
    if (req.user!.role === 'PATIENT') {
      patient = await db.patientProfile.findUnique({ where: { userId: req.user!.id }, include: { user: true } });
    } else if (explicitPatientId) {
      patient = await db.patientProfile.findUnique({ where: { id: explicitPatientId }, include: { user: true } });
    }

    if (!patient) {
      res.status(400).json({ success: false, message: 'Valid patient profile is required to book an appointment.' });
      return;
    }

    const doctor = await db.doctorProfile.findUnique({
      where: { id: doctorId },
      include: { user: true, hospital: true, department: true }
    });
    if (!doctor) {
      res.status(404).json({ success: false, message: 'Selected doctor not found.' });
      return;
    }
    if (!doctor.verified || doctor.user?.status === 'SUSPENDED') {
      res.status(400).json({ success: false, message: 'Selected doctor is inactive or unavailable for booking.' });
      return;
    }

    if (hospitalId && doctor.hospitalId && hospitalId !== doctor.hospitalId) {
      res.status(400).json({
        success: false,
        code: 'INVALID_HOSPITAL_DOCTOR_COMBINATION',
        message: 'Selected doctor does not practice at the specified hospital.',
      });
      return;
    }
    const targetHospitalId = hospitalId || doctor.hospitalId || 'hosp-aims-hyd';

    let resolvedCategory: any = null;
    const effectiveCategoryId = categoryId || doctor.categoryId || null;
    if (categoryId) {
      resolvedCategory = await db.medicalCategory.findFirst({
        where: { OR: [{ id: categoryId }, { slug: categoryId }] },
      });
      if (!resolvedCategory || resolvedCategory.isActive === false) {
        res.status(400).json({
          success: false,
          code: 'INVALID_CATEGORY',
          message: 'Selected medical category does not exist or is inactive.',
        });
        return;
      }
      const catSpecs = parseCsvOrJsonList(resolvedCategory.specialties).map((s) => s.toLowerCase());
      const docMatchesCategory =
        (doctor.categoryId && doctor.categoryId === resolvedCategory.id) ||
        (!doctor.categoryId &&
          (catSpecs.some((s) => doctor.specialty.toLowerCase().includes(s) || s.includes(doctor.specialty.toLowerCase())) ||
            doctor.specialty.toLowerCase().includes(String(resolvedCategory.name).toLowerCase())));
      if (!docMatchesCategory) {
        res.status(400).json({
          success: false,
          code: 'INVALID_CATEGORY_DOCTOR_COMBINATION',
          message: `${doctor.user.fullName} does not belong to the ${resolvedCategory.name} category.`,
        });
        return;
      }
    }

    // Validate doctor leave dates and break/schedule rules
    const availability = await computeDoctorAvailability(doctor.id, cleanDate);
    if (availability.data) {
      const leaveDates = parseCsvOrJsonList(doctor.leaveDates, []);
      if (leaveDates.includes(cleanDate)) {
        res.status(400).json({ success: false, message: availability.data.reason || 'Doctor is on leave for the selected date.' });
        return;
      }
      if (
        strictSchedule === true &&
        !availability.data.bookedSlots.includes(cleanSlot) &&
        !availability.data.availableSlots.includes(cleanSlot)
      ) {
        res.status(400).json({
          success: false,
          code: 'SLOT_UNAVAILABLE',
          message: availability.data.reason || `Slot ${cleanSlot} is not available on ${cleanDate}.`,
        });
        return;
      }
    }

    const targetDepartmentId = departmentId || doctor.departmentId || null;
    const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey || null;

    const hospitalStaffMembers = await db.hospitalStaff.findMany({
      where: { hospitalId: targetHospitalId },
      select: { userId: true },
    });

    const result = await db.$transaction(async (tx) => {
      const priorIdem = await findIdempotencyRecordInTx(tx, 'APPOINTMENT_CREATE', idempotencyKey);
      if (priorIdem?.responseJson) {
        return JSON.parse(priorIdem.responseJson);
      }

      const existing = await tx.appointment.findFirst({
        where: { doctorId, date: cleanDate, timeSlot: cleanSlot, status: { notIn: ['Cancelled', 'No Show'] } }
      });
      if (existing) {
        throw Object.assign(new Error(`Time slot ${cleanSlot} on ${cleanDate} is already booked.`), { statusCode: 409 });
      }

      const appointmentNumber = await generateNextUniqueIdInTx(tx, 'APPOINTMENT');
      const existingQueueCount = await tx.queueToken.count({
        where: { hospitalId: targetHospitalId, queueType: 'OPD' },
      });
      const tokenNumber = `OPD-${String(existingQueueCount + 1).padStart(4, '0')}`;

      const appointment = await tx.appointment.create({
        data: {
          appointmentNumber,
          queueTokenNumber: tokenNumber,
          patientId: patient!.id,
          doctorId: doctor.id,
          hospitalId: targetHospitalId,
          categoryId: resolvedCategory?.id || effectiveCategoryId,
          departmentId: targetDepartmentId,
          date: cleanDate,
          timeSlot: cleanSlot,
          status: 'Scheduled',
          type: type || 'In-Person',
          fee: doctor.consultationFee,
          paymentStatus: 'Pending',
          symptoms: symptoms || 'General consultation'
        },
        include: {
          doctor: { include: { user: { select: { fullName: true } } } },
          hospital: { select: { name: true, city: true } },
          category: { select: { id: true, name: true, nameHi: true, nameTe: true } },
          department: { select: { id: true, name: true, code: true } },
        }
      });

      const queueToken = await tx.queueToken.create({
        data: {
          hospitalId: targetHospitalId,
          patientId: patient!.userId,
          patientName: patient!.user.fullName,
          queueType: 'OPD',
          department: resolvedCategory?.name || doctor.specialty || 'Outpatient OPD',
          categoryId: resolvedCategory?.id || effectiveCategoryId,
          tokenNumber,
          position: existingQueueCount + 1,
          priority: 'NORMAL',
          status: 'WAITING',
          estimatedWaitMins: Math.min(45, (existingQueueCount % 6) * 8 + 10),
          counterNumber: doctor.department?.name || `${doctor.specialty} Desk`,
        },
      });

      const invCount = await tx.invoice.count();
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: `INV-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`,
          patientId: patient!.id,
          hospitalId: targetHospitalId,
          doctorId: doctor.id,
          appointmentId: appointment.id,
          category: 'CONSULTATION',
          subTotal: doctor.consultationFee,
          discountAmount: 0,
          taxAmount: 0,
          totalAmount: doctor.consultationFee,
          outstandingBalance: doctor.consultationFee,
          status: 'PENDING',
          notes: `OPD Consultation (${appointment.type}) on ${cleanDate} at ${cleanSlot}`,
          items: {
            create: [
              {
                serviceCategory: 'DOCTOR_CONSULTATION',
                description: `Consultation — ${doctor.user.fullName} (${doctor.specialty})`,
                quantity: 1,
                unitPrice: doctor.consultationFee,
                totalPrice: doctor.consultationFee,
                taxRate: 0
              }
            ]
          }
        }
      });

      await tx.notification.create({
        data: {
          userId: doctor.userId,
          title: `New Patient Appointment Booked (${appointmentNumber})`,
          message: `${patient!.user.fullName} booked ${appointment.type} slot on ${cleanDate} at ${cleanSlot}. Queue: ${tokenNumber}`,
          category: 'appointment',
          actionUrl: '/doctor/appointments'
        }
      });

      await createMultilingualNotificationInTx(tx, {
        userId: patient!.userId,
        event: 'APPOINTMENT_CONFIRMED',
        preferredLanguage: patient!.preferredLanguage,
        category: 'appointment',
        actionUrl: '/patient/appointments',
        vars: {
          actor: doctor.user.fullName,
          subject: `${cleanDate} ${cleanSlot}`,
          ref: `${appointmentNumber} (Token ${tokenNumber})`,
        },
      });

      for (const st of hospitalStaffMembers.slice(0, 3)) {
        if (st.userId) {
          await tx.notification.create({
            data: {
              userId: st.userId,
              title: `OPD Queue Check-in Scheduled (${tokenNumber})`,
              message: `${patient!.user.fullName} — ${doctor.user.fullName} (${doctor.specialty}) on ${cleanDate} ${cleanSlot}.`,
              category: 'appointment',
              actionUrl: '/hospital',
            },
          });
        }
      }

      const out = { appointment, invoice, queueToken };
      await saveIdempotencyRecordInTx(tx, {
        scope: 'APPOINTMENT_CREATE',
        idempotencyKey,
        resourceId: appointment.id,
        referenceNumber: appointmentNumber,
        responsePayload: out,
      });
      return out;
    });

    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'APPOINTMENT_BOOKED',
        resource: 'Appointment',
        resourceId: result.appointment.id,
        details: JSON.stringify({
          appointmentNumber: result.appointment.appointmentNumber,
          categoryId: result.appointment.categoryId,
          queueTokenNumber: result.appointment.queueTokenNumber,
          outcome: 'SUCCESS',
        }),
      },
    });

    res.status(201).json({
      success: true,
      message: `Appointment booked with ${doctor.user.fullName} on ${cleanDate} at ${cleanSlot}.`,
      appointment: result.appointment,
      invoice: result.invoice,
      queueToken: result.queueToken,
    });
  } catch (error: any) {
    if (error.statusCode === 409 || error.code === 'P2002') {
      res.status(409).json({ success: false, message: error.message || 'Selected slot was just booked by another patient.' });
      return;
    }
    sendRouteError(res, error, error.message || 'Failed to book appointment.');
  }
});

const VALID_APPOINTMENT_STATUSES = [
  'Scheduled',
  'Confirmed',
  'Checked In',
  'In Queue',
  'In Consultation',
  'Completed',
  'Rescheduled',
  'Cancelled',
  'No Show',
];

async function canManageAppointment(req: AuthenticatedRequest, appointment: any): Promise<boolean> {
  const role = req.user!.role;
  if (['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'HOSPITAL_RECEPTIONIST', 'NURSE'].includes(role)) {
    return role === 'CENTRAL_ADMIN' || !req.user!.hospitalId || req.user!.hospitalId === appointment.hospitalId;
  }
  if (role === 'PATIENT') {
    const patient = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
    return Boolean(patient && patient.id === appointment.patientId);
  }
  if (role === 'DOCTOR') {
    const doctor = await db.doctorProfile.findUnique({ where: { userId: req.user!.id } });
    return Boolean(doctor && doctor.id === appointment.doctorId);
  }
  return false;
}

// ==========================================
// 4. RESCHEDULE & CANCEL
// ==========================================
router.patch('/:id/reschedule', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { date, timeSlot } = req.body;
    if (!date || !timeSlot || !isValidIsoDate(String(date).trim())) {
      res.status(400).json({ success: false, message: 'Valid YYYY-MM-DD date and timeSlot are required.' });
      return;
    }
    const cleanDate = String(date).trim();
    const cleanSlot = String(timeSlot).trim();
    if (isPastDate(cleanDate)) {
      res.status(400).json({ success: false, message: 'Cannot reschedule appointment to a past date.' });
      return;
    }

    const existing = await db.appointment.findUnique({
      where: { id },
      include: { patient: { include: { user: true } }, doctor: { include: { user: true } } },
    });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }
    if (!(await canManageAppointment(req, existing))) {
      res.status(403).json({ success: false, message: 'Forbidden: You cannot reschedule this appointment.' });
      return;
    }
    if (['Completed', 'Cancelled'].includes(existing.status)) {
      res.status(400).json({ success: false, message: `Cannot reschedule an appointment in ${existing.status} state.` });
      return;
    }

    const availability = await computeDoctorAvailability(existing.doctorId, cleanDate, id);
    if (availability.data) {
      if (availability.data.bookedSlots.includes(cleanSlot)) {
        res.status(409).json({ success: false, message: 'New slot is already taken.' });
        return;
      }
      if (!availability.data.availableSlots.includes(cleanSlot) && availability.data.reason) {
        res.status(400).json({ success: false, message: availability.data.reason });
        return;
      }
    }

    const conflict = await db.appointment.findFirst({
      where: { doctorId: existing.doctorId, date: cleanDate, timeSlot: cleanSlot, status: { notIn: ['Cancelled', 'No Show'] }, NOT: { id } }
    });
    if (conflict) {
      res.status(409).json({ success: false, message: 'New slot is already taken.' });
      return;
    }

    const updated = await db.appointment.update({
      where: { id },
      data: { date: cleanDate, timeSlot: cleanSlot, status: 'Rescheduled' }
    });

    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'APPOINTMENT_RESCHEDULED',
        resource: 'Appointment',
        resourceId: id,
        details: JSON.stringify({ date: cleanDate, timeSlot: cleanSlot, outcome: 'SUCCESS' }),
      },
    });

    res.json({ success: true, message: 'Appointment rescheduled.', appointment: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to reschedule appointment.');
  }
});

router.patch('/:id/cancel', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const existing = await db.appointment.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }
    if (!(await canManageAppointment(req, existing))) {
      res.status(403).json({ success: false, message: 'Forbidden: You cannot cancel this appointment.' });
      return;
    }
    if (existing.status === 'Completed') {
      res.status(400).json({ success: false, message: 'Completed consultations cannot be cancelled.' });
      return;
    }

    const updated = await db.$transaction(async (tx) => {
      const next = await tx.appointment.update({
        where: { id: existing.id },
        data: { status: 'Cancelled' }
      });
      if (existing.queueTokenNumber) {
        await tx.queueToken.updateMany({
          where: { tokenNumber: existing.queueTokenNumber, hospitalId: existing.hospitalId },
          data: { status: 'CANCELLED' }
        });
      }
      return next;
    });

    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'APPOINTMENT_CANCELLED',
        resource: 'Appointment',
        resourceId: existing.id,
        details: JSON.stringify({ previousStatus: existing.status, outcome: 'SUCCESS' }),
      },
    });

    res.json({ success: true, message: 'Appointment cancelled.', appointment: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to cancel appointment.');
  }
});

// ==========================================
// 5. UPDATE STATUS & COMPLETE CONSULTATION WITH E-PRESCRIPTION
// ==========================================
router.patch('/:id/status', authenticateToken, requireRole(['DOCTOR', 'HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, clinicalNotes, diagnosis, prescriptions, labReferrals, followUpDate } = req.body;
    if (!status || !VALID_APPOINTMENT_STATUSES.includes(status)) {
      res.status(400).json({
        success: false,
        message: `Invalid appointment status. Allowed: ${VALID_APPOINTMENT_STATUSES.join(', ')}`,
      });
      return;
    }

    const existing = await db.appointment.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        doctor: { include: { user: true } },
        hospital: true
      }
    });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }

    const result = await db.$transaction(async (tx) => {
      const updatedAppt = await tx.appointment.update({
        where: { id },
        data: {
          status,
          ...(clinicalNotes ? { consultationNotes: clinicalNotes } : {}),
          ...(prescriptions ? { prescriptions: typeof prescriptions === 'string' ? prescriptions : JSON.stringify(prescriptions) } : {}),
          ...(labReferrals ? { labReferrals: typeof labReferrals === 'string' ? labReferrals : JSON.stringify(labReferrals) } : {})
        }
      });

      if (existing.queueTokenNumber) {
        const queueStatusMap: Record<string, string> = {
          Scheduled: 'WAITING',
          Confirmed: 'WAITING',
          'Checked In': 'WAITING',
          'In Queue': 'CALLED',
          'In Consultation': 'IN_PROGRESS',
          Completed: 'COMPLETED',
          Cancelled: 'CANCELLED',
          'No Show': 'SKIPPED',
        };
        const mappedQueueStatus = queueStatusMap[status];
        if (mappedQueueStatus) {
          await tx.queueToken.updateMany({
            where: { tokenNumber: existing.queueTokenNumber, hospitalId: existing.hospitalId },
            data: { status: mappedQueueStatus }
          });
        }
      }

      if (status === 'Completed' && (clinicalNotes || (Array.isArray(prescriptions) && prescriptions.length > 0))) {
        const existingConsult = await tx.consultation.findUnique({ where: { appointmentId: existing.id } });
        const consultationNumber = existingConsult?.consultationNumber || (await generateNextUniqueIdInTx(tx, 'CONSULTATION'));
        const consultation = await tx.consultation.upsert({
          where: { appointmentId: existing.id },
          update: {
            consultationNumber,
            diagnosis: diagnosis || 'Clinical Evaluation',
            clinicalNotes: clinicalNotes || 'OPD Consultation completed.',
            followUpDate: followUpDate || null
          },
          create: {
            consultationNumber,
            appointmentId: existing.id,
            patientId: existing.patientId,
            doctorId: existing.doctorId,
            hospitalId: existing.hospitalId,
            chiefComplaint: existing.symptoms,
            diagnosis: diagnosis || 'Clinical Evaluation',
            clinicalNotes: clinicalNotes || 'OPD Consultation completed.',
            followUpDate: followUpDate || null
          }
        });

        const rxItems = Array.isArray(prescriptions) ? prescriptions.filter((p: any) => p.medicineName) : [];
        if (rxItems.length > 0) {
          const existingRx = await tx.prescription.findUnique({ where: { consultationId: consultation.id } });
          if (!existingRx) {
            const rxNumber = await generateNextUniqueIdInTx(tx, 'PRESCRIPTION');
            const verificationToken = generateOpaqueVerificationToken('BHC-VRF');
            await tx.prescription.create({
              data: {
                prescriptionNumber: rxNumber,
                consultationId: consultation.id,
                appointmentId: existing.id,
                patientId: existing.patientId,
                doctorId: existing.doctorId,
                hospitalId: existing.hospitalId,
                diagnosis: diagnosis || 'Clinical Evaluation',
                instructions: followUpDate ? `Follow-up on ${followUpDate}` : 'Take medications as directed.',
                status: 'ISSUED',
                recordVersion: 1,
                verificationToken,
                issuedBy: existing.doctor.user.fullName,
                issuedAt: new Date(),
                items: {
                  create: rxItems.map((item: any) => ({
                    medicineName: item.medicineName,
                    dosage: item.dosage || '1 Tablet',
                    frequency: item.frequency || 'Once Daily',
                    route: item.route || 'Oral',
                    duration: item.duration || '5 Days',
                    quantityPrescribed: Number(item.quantityPrescribed || 1),
                    quantityDispensed: 0,
                    instructions: item.instructions || 'After food'
                  }))
                }
              }
            });
          }
        }

        await tx.medicalRecord.create({
          data: {
            patientId: existing.patientId,
            recordType: 'CLINICAL_NOTE',
            title: `OPD Consultation — ${existing.doctor.specialty}`,
            summary: diagnosis || 'OPD Clinical Evaluation',
            details: clinicalNotes || 'Consultation completed',
            doctorName: existing.doctor.user.fullName,
            hospitalName: existing.hospital.name,
            recordDate: existing.date
          }
        });

        await tx.notification.create({
          data: {
            userId: existing.patient.userId,
            title: 'Consultation Summary & E-Prescription Ready',
            message: `${existing.doctor.user.fullName} signed your clinical summary and digital prescription.`,
            category: 'appointment',
            actionUrl: '/patient/records'
          }
        });
      }

      return updatedAppt;
    });

    res.json({ success: true, message: `Appointment status updated to ${status}.`, appointment: result });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to update appointment.' });
  }
});

// ==========================================
// 6. R1 CLINICAL WORKFLOW: CONSULTATIONS & DOCTOR E-PRESCRIPTIONS
// ==========================================
router.get('/consultations', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user!.role === 'PATIENT') {
      const p = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
      if (!p) { res.json({ success: true, consultations: [] }); return; }
      where.patientId = p.id;
    } else if (req.user!.role === 'DOCTOR') {
      const d = await db.doctorProfile.findUnique({ where: { userId: req.user!.id } });
      if (!d) { res.json({ success: true, consultations: [] }); return; }
      where.doctorId = d.id;
    } else if (req.user!.hospitalId && req.user!.role !== 'CENTRAL_ADMIN') {
      where.hospitalId = req.user!.hospitalId;
    }
    const consultations = await db.consultation.findMany({
      where,
      include: {
        doctor: { include: { user: { select: { fullName: true } } } },
        patient: { include: { user: { select: { fullName: true, abhaId: true } } } },
        prescription: { include: { items: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json({ success: true, consultations });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to retrieve consultations.' });
  }
});

router.post('/consultations', authenticateToken, requireRole(['DOCTOR'], { allowCentralAdmin: false }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { appointmentId, diagnosis, clinicalNotes, prescriptions, labTestIds, followUpDate } = req.body;
    if (!appointmentId) {
      res.status(400).json({ success: false, message: 'appointmentId is required to record a consultation.' });
      return;
    }

    const doctor = await db.doctorProfile.findUnique({
      where: { userId: req.user!.id },
      include: { user: true }
    });
    if (!doctor) {
      res.status(403).json({ success: false, message: 'Verified doctor profile required.' });
      return;
    }

    const appointment = await db.appointment.findUnique({
      where: { id: appointmentId },
      include: { patient: { include: { user: true } }, hospital: true }
    });
    if (!appointment) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }
    if (appointment.doctorId !== doctor.id) {
      res.status(403).json({ success: false, message: 'Forbidden: Only the assigned physician can sign this consultation.' });
      return;
    }

    const rxItems = Array.isArray(prescriptions) ? prescriptions.filter((p: any) => p?.medicineName) : [];
    const labIds = Array.isArray(labTestIds) ? labTestIds.filter(Boolean) : [];
    const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey || null;

    const outcome = await db.$transaction(async (tx) => {
      const priorIdem = await findIdempotencyRecordInTx(tx, 'CONSULTATION_CREATE', idempotencyKey);
      if (priorIdem?.responseJson) {
        return JSON.parse(priorIdem.responseJson);
      }

      await tx.appointment.update({
        where: { id: appointment.id },
        data: {
          status: 'Completed',
          consultationNotes: clinicalNotes || diagnosis || 'Consultation signed',
          ...(rxItems.length ? { prescriptions: JSON.stringify(rxItems) } : {}),
          ...(labIds.length ? { labReferrals: JSON.stringify(labIds) } : {})
        }
      });

      const existingConsult = await tx.consultation.findUnique({ where: { appointmentId: appointment.id } });
      const consultationNumber = existingConsult?.consultationNumber || (await generateNextUniqueIdInTx(tx, 'CONSULTATION'));

      const consultation = await tx.consultation.upsert({
        where: { appointmentId: appointment.id },
        update: {
          consultationNumber,
          diagnosis: diagnosis || 'Clinical Evaluation',
          clinicalNotes: clinicalNotes || 'OPD Consultation completed.',
          followUpDate: followUpDate || null
        },
        create: {
          consultationNumber,
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          doctorId: doctor.id,
          hospitalId: appointment.hospitalId,
          chiefComplaint: appointment.symptoms,
          diagnosis: diagnosis || 'Clinical Evaluation',
          clinicalNotes: clinicalNotes || 'OPD Consultation completed.',
          followUpDate: followUpDate || null
        }
      });

      let prescription = null;
      if (rxItems.length > 0) {
        const existingRx = await tx.prescription.findUnique({
          where: { consultationId: consultation.id },
          include: { items: true }
        });
        if (existingRx) {
          prescription = existingRx;
        } else {
          const rxNumber = await generateNextUniqueIdInTx(tx, 'PRESCRIPTION');
          const verificationToken = generateOpaqueVerificationToken('BHC-VRF');
          prescription = await tx.prescription.create({
            data: {
              prescriptionNumber: rxNumber,
              consultationId: consultation.id,
              appointmentId: appointment.id,
              patientId: appointment.patientId,
              doctorId: doctor.id,
              hospitalId: appointment.hospitalId,
              diagnosis: diagnosis || 'Clinical Evaluation',
              instructions: followUpDate ? `Follow-up on ${followUpDate}` : 'Take medications as directed.',
              status: 'ISSUED',
              recordVersion: 1,
              verificationToken,
              issuedBy: doctor.user.fullName,
              issuedAt: new Date(),
              expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
              items: {
                create: rxItems.map((item: any) => ({
                  medicineName: String(item.medicineName),
                  dosage: String(item.dosage || '1 Tablet'),
                  frequency: String(item.frequency || 'Once Daily'),
                  route: String(item.route || 'Oral'),
                  duration: String(item.duration || '5 Days'),
                  quantityPrescribed: Number(item.quantityPrescribed || 1),
                  quantityDispensed: 0,
                  instructions: String(item.instructions || 'After food')
                }))
              }
            },
            include: { items: true }
          });

          await tx.auditLog.create({
            data: {
              userId: req.user!.id,
              userRole: req.user!.role,
              action: 'PRESCRIPTION_ISSUED',
              resource: 'Prescription',
              resourceId: prescription.id,
              details: JSON.stringify({
                prescriptionNumber: rxNumber,
                consultationNumber,
                patientId: appointment.patientId,
              })
            }
          });
        }
      }

      const createdLabBookings = [];
      for (const tid of labIds) {
        const test = await tx.diagnosticTest.findUnique({ where: { id: String(tid) } });
        if (test && test.laboratoryId) {
          const reqNumber = await generateNextUniqueIdInTx(tx, 'LAB_REQUEST');
          const booking = await tx.testBooking.create({
            data: {
              bookingRef: reqNumber,
              patientId: appointment.patientId,
              doctorId: doctor.id,
              hospitalId: appointment.hospitalId,
              consultationId: consultation.id,
              appointmentId: appointment.id,
              testId: test.id,
              laboratoryId: test.laboratoryId,
              collectionType: 'Lab Visit',
              scheduledDate: appointment.date,
              scheduledTime: '10:00 AM',
              status: 'REQUESTED'
            }
          });
          createdLabBookings.push(booking);

          const labStaffList = await tx.laboratoryStaff.findMany({ where: { laboratoryId: test.laboratoryId } });
          for (const ls of labStaffList) {
            await createMultilingualNotificationInTx(tx, {
              userId: ls.userId,
              event: 'LAB_REQUEST_RECEIVED',
              category: 'diagnostic',
              actionUrl: '/laboratory',
              vars: { ref: reqNumber, actor: doctor.user.fullName, subject: test.name },
            });
          }
        }
      }

      await tx.medicalRecord.create({
        data: {
          patientId: appointment.patientId,
          recordType: 'CLINICAL_NOTE',
          title: `OPD Consultation (${consultationNumber}) — ${doctor.specialty}`,
          summary: diagnosis || 'OPD Clinical Evaluation',
          details: clinicalNotes || 'Consultation completed',
          doctorName: doctor.user.fullName,
          hospitalName: appointment.hospital.name,
          recordDate: appointment.date
        }
      });

      if (prescription) {
        await createMultilingualNotificationInTx(tx, {
          userId: appointment.patient.userId,
          event: 'PRESCRIPTION_ISSUED',
          preferredLanguage: appointment.patient.preferredLanguage,
          category: 'appointment',
          actionUrl: '/patient/records',
          vars: { ref: prescription.prescriptionNumber, actor: doctor.user.fullName },
        });
        const pharmStaff = await tx.pharmacistProfile.findMany({ take: 5 });
        for (const ps of pharmStaff) {
          await createMultilingualNotificationInTx(tx, {
            userId: ps.userId,
            event: 'PHARMACY_RX_RECEIVED',
            category: 'pharmacy',
            actionUrl: '/pharmacy/orders',
            vars: { ref: prescription.prescriptionNumber, actor: doctor.user.fullName },
          });
        }
      } else {
        await tx.notification.create({
          data: {
            userId: appointment.patient.userId,
            title: `Consultation Summary Ready (${consultationNumber})`,
            message: `${doctor.user.fullName} completed your consultation (${consultationNumber}).`,
            category: 'appointment',
            actionUrl: '/patient/records'
          }
        });
      }

      const txResult = { consultation, prescription, labBookings: createdLabBookings };
      await saveIdempotencyRecordInTx(tx, {
        scope: 'CONSULTATION_CREATE',
        idempotencyKey,
        resourceId: consultation.id,
        referenceNumber: consultationNumber,
        responsePayload: txResult,
      });
      return txResult;
    });

    if (outcome.prescription?.id) {
      try {
        const built = await buildAndStorePrescriptionPdf(outcome.prescription.id);
        outcome.prescription = built.prescription;
      } catch (pdfErr: any) {
        console.warn('[PrescriptionPDF] Deferred generation warning:', pdfErr?.message);
      }
    }

    res.status(201).json({ success: true, ...outcome });
  } catch (error: any) {
    sendRouteError(res, error, error.message || 'Failed to record consultation.');
  }
});

router.get('/prescriptions', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { search, rxNumber } = req.query;
    const where: Record<string, unknown> = {};
    if (req.user!.role === 'PATIENT') {
      const p = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
      if (!p) { res.json({ success: true, prescriptions: [] }); return; }
      where.patientId = p.id;
    } else if (req.user!.role === 'DOCTOR') {
      const d = await db.doctorProfile.findUnique({ where: { userId: req.user!.id } });
      if (!d) { res.json({ success: true, prescriptions: [] }); return; }
      where.doctorId = d.id;
    }
    const prescriptions = await db.prescription.findMany({
      where,
      include: {
        items: true,
        dispensings: true,
        patient: { include: { user: { select: { id: true, fullName: true, abhaId: true, phone: true } } } },
        doctor: { include: { user: { select: { fullName: true } }, hospital: true } },
        consultation: true,
        appointment: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    const q = String(rxNumber || search || '').trim().toLowerCase();
    const filtered = q
      ? prescriptions.filter(
          (rx: any) =>
            String(rx.prescriptionNumber || '').toLowerCase().includes(q) ||
            String(rx.patient?.user?.fullName || '').toLowerCase().includes(q) ||
            String(rx.diagnosis || '').toLowerCase().includes(q)
        )
      : prescriptions;
    res.json({ success: true, prescriptions: filtered });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve prescriptions.');
  }
});

// POST /api/v1/prescriptions - Standalone doctor-authorized digital prescription creation
router.post('/prescriptions', authenticateToken, requireRole(['DOCTOR'], { allowCentralAdmin: false }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { patientId, appointmentId, consultationId, diagnosis, clinicalObservations, instructions, followUpDate, items, prescriptions } = req.body;
    const rawItems = Array.isArray(items) ? items : Array.isArray(prescriptions) ? prescriptions : [];
    const rxItems = rawItems.filter((i: any) => i && String(i.medicineName || '').trim());

    if (!patientId || rxItems.length === 0) {
      res.status(400).json({ success: false, message: 'patientId and at least one medicine item are required.' });
      return;
    }

    const doctor = await db.doctorProfile.findUnique({ where: { userId: req.user!.id }, include: { user: true, hospital: true } });
    if (!doctor) {
      res.status(403).json({ success: false, message: 'Verified doctor profile required.' });
      return;
    }

    const patient = await db.patientProfile.findFirst({
      where: { OR: [{ id: patientId }, { userId: patientId }, { patientCode: patientId }] },
      include: { user: true },
    });
    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient profile not found.' });
      return;
    }

    const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey || null;

    const created = await db.$transaction(async (tx) => {
      const priorIdem = await findIdempotencyRecordInTx(tx, 'PRESCRIPTION_CREATE', idempotencyKey);
      if (priorIdem?.responseJson) {
        return JSON.parse(priorIdem.responseJson);
      }

      let resolvedConsultationId = consultationId || null;
      if (!resolvedConsultationId && appointmentId) {
        const c = await tx.consultation.findUnique({ where: { appointmentId } });
        resolvedConsultationId = c?.id || null;
      }
      if (!resolvedConsultationId) {
        const conNumber = await generateNextUniqueIdInTx(tx, 'CONSULTATION');
        const newConsult = await tx.consultation.create({
          data: {
            consultationNumber: conNumber,
            appointmentId: appointmentId || null,
            patientId: patient.id,
            doctorId: doctor.id,
            hospitalId: doctor.hospitalId || 'hosp-aims-hyd',
            chiefComplaint: diagnosis || 'OPD Evaluation',
            diagnosis: diagnosis || 'Clinical Evaluation',
            clinicalNotes: clinicalObservations || 'Consultation recorded with digital prescription.',
            followUpDate: followUpDate || null,
          },
        });
        resolvedConsultationId = newConsult.id;
      }

      const rxNumber = await generateNextUniqueIdInTx(tx, 'PRESCRIPTION');
      const verificationToken = generateOpaqueVerificationToken('BHC-VRF');

      const rx = await tx.prescription.create({
        data: {
          prescriptionNumber: rxNumber,
          consultationId: resolvedConsultationId,
          appointmentId: appointmentId || null,
          patientId: patient.id,
          doctorId: doctor.id,
          hospitalId: doctor.hospitalId || 'hosp-aims-hyd',
          diagnosis: diagnosis || 'Clinical Evaluation',
          instructions: instructions || (followUpDate ? `Follow-up on ${followUpDate}` : 'Take medications as directed.'),
          status: 'ISSUED',
          recordVersion: 1,
          verificationToken,
          issuedBy: doctor.user.fullName,
          issuedAt: new Date(),
          expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
          items: {
            create: rxItems.map((item: any) => ({
              medicineName: String(item.medicineName).trim(),
              dosage: String(item.dosage || '1 Tablet'),
              frequency: String(item.frequency || 'Once Daily'),
              route: String(item.route || 'Oral'),
              duration: String(item.duration || '5 Days'),
              quantityPrescribed: Number(item.quantityPrescribed || 1),
              quantityDispensed: 0,
              instructions: String(item.instructions || 'After food'),
            })),
          },
        },
        include: { items: true },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'PRESCRIPTION_ISSUED',
          resource: 'Prescription',
          resourceId: rx.id,
          details: JSON.stringify({ prescriptionNumber: rxNumber, patientId: patient.id }),
        },
      });

      await createMultilingualNotificationInTx(tx, {
        userId: patient.userId,
        event: 'PRESCRIPTION_ISSUED',
        preferredLanguage: patient.preferredLanguage,
        category: 'appointment',
        actionUrl: '/patient/records',
        vars: { ref: rxNumber, actor: doctor.user.fullName },
      });

      await saveIdempotencyRecordInTx(tx, {
        scope: 'PRESCRIPTION_CREATE',
        idempotencyKey,
        resourceId: rx.id,
        referenceNumber: rxNumber,
        responsePayload: { prescription: rx },
      });

      return { prescription: rx };
    });

    if (created.prescription?.id) {
      try {
        const built = await buildAndStorePrescriptionPdf(created.prescription.id);
        created.prescription = built.prescription;
      } catch (pdfErr: any) {
        console.warn('[PrescriptionPDF] Generation warning:', pdfErr?.message);
      }
    }

    res.status(201).json({ success: true, ...created });
  } catch (err) {
    sendRouteError(res, err, 'Failed to issue digital prescription.');
  }
});

async function resolveAuthorizedPrescription(idOrNumber: string, req: AuthenticatedRequest, res: Response) {
  const rx = await db.prescription.findFirst({
    where: { OR: [{ id: idOrNumber }, { prescriptionNumber: idOrNumber }] },
    include: {
      items: true,
      dispensings: true,
      patient: { include: { user: { select: { id: true, fullName: true, phone: true, email: true, abhaId: true } } } },
      doctor: { include: { user: { select: { id: true, fullName: true } }, hospital: true } },
      consultation: true,
      appointment: true,
    },
  });
  if (!rx) {
    res.status(404).json({ success: false, message: 'Prescription not found.' });
    return null;
  }

  const isPatientOwner = rx.patient?.userId === req.user!.id;
  const isPrescribingDoc = rx.doctor?.userId === req.user!.id;
  const isPharmacy = ['PHARMACIST', 'PHARMACY_ADMIN'].includes(req.user!.role);
  const isAdmin = req.user!.role === 'CENTRAL_ADMIN';

  let hasConsent = false;
  if (!isPatientOwner && !isPrescribingDoc && !isPharmacy && !isAdmin && req.user!.role === 'DOCTOR') {
    const consent = await db.consentRecord.findFirst({
      where: { patientId: rx.patient.userId, doctorId: req.user!.id, status: 'ACTIVE' },
    });
    hasConsent = Boolean(consent);
  }

  if (!isPatientOwner && !isPrescribingDoc && !isPharmacy && !isAdmin && !hasConsent) {
    res.status(403).json({ success: false, message: 'Forbidden: You are not authorized to access this prescription.' });
    return null;
  }

  return rx;
}

// GET /api/v1/prescriptions/:id - View authorized prescription metadata
router.get('/prescriptions/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rx = await resolveAuthorizedPrescription(req.params.id, req, res);
    if (!rx) return;
    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'PRESCRIPTION_VIEW',
        resource: 'Prescription',
        resourceId: rx.id,
        details: JSON.stringify({ prescriptionNumber: rx.prescriptionNumber }),
      },
    });
    res.json({ success: true, prescription: rx });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve prescription.');
  }
});

// GET /api/v1/prescriptions/:id/pdf - Stream database-backed prescription PDF
router.get('/prescriptions/:id/pdf', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rx = await resolveAuthorizedPrescription(req.params.id, req, res);
    if (!rx) return;

    let buf = await loadPrivatePdfBuffer(rx.pdfPath);
    if (!buf) {
      const built = await buildAndStorePrescriptionPdf(rx.id);
      buf = built.buffer;
    }

    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'PRESCRIPTION_PDF_DOWNLOAD',
        resource: 'Prescription',
        resourceId: rx.id,
        details: JSON.stringify({ prescriptionNumber: rx.prescriptionNumber }),
      },
    });

    const filename = `${rx.prescriptionNumber || rx.id}.pdf`;
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.send(buf);
  } catch (err) {
    sendRouteError(res, err, 'Failed to generate prescription PDF.');
  }
});

export default router;
