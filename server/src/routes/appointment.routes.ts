import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// ==========================================
// 1. PUBLIC DOCTOR DISCOVERY & AVAILABILITY
// ==========================================
router.get('/doctors', async (req, res): Promise<void> => {
  try {
    const { search, specialty, language, maxFee, symptom } = req.query;
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
    const doctors = await db.doctorProfile.findMany({
      where: { verified: true },
      include: {
        user: { select: { id: true, fullName: true, city: true, state: true, avatarUrl: true } },
        hospital: { select: { id: true, name: true, city: true } }
      },
      orderBy: { rating: 'desc' }
    });

    const filtered = doctors.filter(d => {
      const q = (search as string || '').toLowerCase().trim();
      const s = (symptom as string || '').toLowerCase().trim();
      const sp = (specialty as string || '').toLowerCase().trim();
      const lang = (language as string || '').toLowerCase().trim();
      const capFee = maxFee ? Number(maxFee) : Infinity;

      const symMatch = !s ||
        (d.treatedSymptoms || '').toLowerCase().includes(s) ||
        (d.conditions || '').toLowerCase().includes(s) ||
        d.specialty.toLowerCase().includes(s);

      const qMatch = !q ||
        d.user.fullName.toLowerCase().includes(q) ||
        d.specialty.toLowerCase().includes(q) ||
        (d.hospital?.name || '').toLowerCase().includes(q) ||
        (d.treatedSymptoms || '').toLowerCase().includes(q);

      const spMatch = !sp || sp === 'all' || d.specialty.toLowerCase().includes(sp);
      const langMatch = !lang || lang === 'all' || d.languages.toLowerCase().includes(lang);
      const feeMatch = d.consultationFee <= capFee;

      return symMatch && qMatch && spMatch && langMatch && feeMatch;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = filtered.slice((page - 1) * limit, page * limit);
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
    const { doctorId, hospitalId, date, timeSlot, type, symptoms, patientId: explicitPatientId } = req.body;

    if (!doctorId || !date || !timeSlot) {
      res.status(400).json({ success: false, message: 'Doctor, date, and time slot are required.' });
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
      include: { user: true }
    });
    if (!doctor) {
      res.status(404).json({ success: false, message: 'Selected doctor not found.' });
      return;
    }

    const existing = await db.appointment.findFirst({
      where: { doctorId, date, timeSlot, status: { not: 'Cancelled' } }
    });
    if (existing) {
      res.status(409).json({ success: false, message: `Time slot ${timeSlot} on ${date} is already booked.` });
      return;
    }

    const targetHospitalId = hospitalId || doctor.hospitalId || 'hosp-aims-hyd';

    const result = await db.$transaction(async (tx) => {
      const appointment = await tx.appointment.create({
        data: {
          patientId: patient!.id,
          doctorId: doctor.id,
          hospitalId: targetHospitalId,
          date,
          timeSlot,
          status: 'Scheduled',
          type: type || 'In-Person',
          fee: doctor.consultationFee,
          paymentStatus: 'Pending',
          symptoms: symptoms || 'General consultation'
        },
        include: {
          doctor: { include: { user: { select: { fullName: true } } } },
          hospital: { select: { name: true } }
        }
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
          notes: `OPD Consultation (${appointment.type}) on ${date} at ${timeSlot}`,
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
          title: 'New Patient Appointment Booked',
          message: `${patient!.user.fullName} booked ${appointment.type} slot on ${date} at ${timeSlot}.`,
          category: 'appointment',
          actionUrl: '/doctor/appointments'
        }
      });

      return { appointment, invoice };
    });

    res.status(201).json({
      success: true,
      message: `Appointment booked with ${doctor.user.fullName} on ${date} at ${timeSlot}.`,
      appointment: result.appointment,
      invoice: result.invoice
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(409).json({ success: false, message: 'Selected slot was just booked by another patient.' });
      return;
    }
    sendRouteError(res, error, error.message || 'Failed to book appointment.');
  }
});

// ==========================================
// 4. RESCHEDULE & CANCEL
// ==========================================
router.patch('/:id/reschedule', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { date, timeSlot } = req.body;
    const existing = await db.appointment.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Appointment not found.' });
      return;
    }
    const conflict = await db.appointment.findFirst({
      where: { doctorId: existing.doctorId, date, timeSlot, status: { not: 'Cancelled' }, NOT: { id } }
    });
    if (conflict) {
      res.status(409).json({ success: false, message: 'New slot is already taken.' });
      return;
    }
    const updated = await db.appointment.update({
      where: { id },
      data: { date, timeSlot, status: 'Rescheduled' }
    });
    res.json({ success: true, message: 'Appointment rescheduled.', appointment: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to reschedule appointment.' });
  }
});

router.patch('/:id/cancel', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const updated = await db.appointment.update({
      where: { id: req.params.id },
      data: { status: 'Cancelled' }
    });
    res.json({ success: true, message: 'Appointment cancelled.', appointment: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to cancel appointment.' });
  }
});

// ==========================================
// 5. UPDATE STATUS & COMPLETE CONSULTATION WITH E-PRESCRIPTION
// ==========================================
router.patch('/:id/status', authenticateToken, requireRole(['DOCTOR', 'HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF', 'NURSE']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, clinicalNotes, diagnosis, prescriptions, labReferrals, followUpDate } = req.body;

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

      if (status === 'Completed' && (clinicalNotes || (Array.isArray(prescriptions) && prescriptions.length > 0))) {
        const consultation = await tx.consultation.upsert({
          where: { appointmentId: existing.id },
          update: {
            diagnosis: diagnosis || 'Clinical Evaluation',
            clinicalNotes: clinicalNotes || 'OPD Consultation completed.',
            followUpDate: followUpDate || null
          },
          create: {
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
          const rxNumber = `RX-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
          await tx.prescription.upsert({
            where: { consultationId: consultation.id },
            update: {},
            create: {
              prescriptionNumber: rxNumber,
              consultationId: consultation.id,
              appointmentId: existing.id,
              patientId: existing.patientId,
              doctorId: existing.doctorId,
              diagnosis: diagnosis || 'Clinical Evaluation',
              instructions: followUpDate ? `Follow-up on ${followUpDate}` : 'Take medications as directed.',
              items: {
                create: rxItems.map((item: any) => ({
                  medicineName: item.medicineName,
                  dosage: item.dosage || '1 Tablet',
                  frequency: item.frequency || 'Once Daily',
                  duration: item.duration || '5 Days',
                  instructions: item.instructions || 'After food'
                }))
              }
            }
          });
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

    const outcome = await db.$transaction(async (tx) => {
      await tx.appointment.update({
        where: { id: appointment.id },
        data: {
          status: 'Completed',
          consultationNotes: clinicalNotes || diagnosis || 'Consultation signed',
          ...(rxItems.length ? { prescriptions: JSON.stringify(rxItems) } : {}),
          ...(labIds.length ? { labReferrals: JSON.stringify(labIds) } : {})
        }
      });

      const consultation = await tx.consultation.upsert({
        where: { appointmentId: appointment.id },
        update: {
          diagnosis: diagnosis || 'Clinical Evaluation',
          clinicalNotes: clinicalNotes || 'OPD Consultation completed.',
          followUpDate: followUpDate || null
        },
        create: {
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
          prescription = await tx.prescription.create({
            data: {
              prescriptionNumber: `RX-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
              consultationId: consultation.id,
              appointmentId: appointment.id,
              patientId: appointment.patientId,
              doctorId: doctor.id,
              diagnosis: diagnosis || 'Clinical Evaluation',
              instructions: followUpDate ? `Follow-up on ${followUpDate}` : 'Take medications as directed.',
              status: 'ACTIVE',
              items: {
                create: rxItems.map((item: any) => ({
                  medicineName: String(item.medicineName),
                  dosage: String(item.dosage || '1 Tablet'),
                  frequency: String(item.frequency || 'Once Daily'),
                  duration: String(item.duration || '5 Days'),
                  instructions: String(item.instructions || 'After food')
                }))
              }
            },
            include: { items: true }
          });
        }
      }

      const createdLabBookings = [];
      for (const tid of labIds) {
        const test = await tx.diagnosticTest.findUnique({ where: { id: String(tid) } });
        if (test && test.laboratoryId) {
          const booking = await tx.testBooking.create({
            data: {
              bookingRef: `BHC-REF-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
              patientId: appointment.patientId,
              testId: test.id,
              laboratoryId: test.laboratoryId,
              collectionType: 'Lab Visit',
              scheduledDate: appointment.date,
              scheduledTime: '10:00 AM',
              status: 'BOOKED'
            }
          });
          createdLabBookings.push(booking);
        }
      }

      await tx.medicalRecord.create({
        data: {
          patientId: appointment.patientId,
          recordType: 'CLINICAL_NOTE',
          title: `OPD Consultation — ${doctor.specialty}`,
          summary: diagnosis || 'OPD Clinical Evaluation',
          details: clinicalNotes || 'Consultation completed',
          doctorName: doctor.user.fullName,
          hospitalName: appointment.hospital.name,
          recordDate: appointment.date
        }
      });

      await tx.notification.create({
        data: {
          userId: appointment.patient.userId,
          title: 'Consultation Summary & E-Prescription Ready',
          message: `${doctor.user.fullName} completed your consultation${prescription ? ` and issued Rx ${prescription.prescriptionNumber}` : ''}.`,
          category: 'appointment',
          actionUrl: '/patient/records'
        }
      });

      return { consultation, prescription, labBookings: createdLabBookings };
    });

    res.status(201).json({ success: true, ...outcome });
  } catch (error: any) {
    sendRouteError(res, error, error.message || 'Failed to record consultation.');
  }
});

router.get('/prescriptions', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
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
        patient: { include: { user: { select: { id: true, fullName: true, abhaId: true, phone: true } } } },
        doctor: { include: { user: { select: { fullName: true } } } }
      },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json({ success: true, prescriptions });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve prescriptions.');
  }
});

export default router;
