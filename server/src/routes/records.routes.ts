import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

function attachProvenanceToPhr(patient: any) {
  if (!patient) return patient;
  const appointments = (patient.appointments || []).map((a: any) => ({
    ...a,
    recordSource: a.hospital?.name || 'Bharat HealthConnect OPD',
    createdAt: a.createdAt || a.date,
    updatedAt: a.updatedAt || a.createdAt || a.date,
  }));
  const consultations = (patient.consultations || []).map((c: any) => ({
    ...c,
    recordSource: c.doctor?.user?.fullName ? `Dr. ${c.doctor.user.fullName}` : 'OPD Consultation',
    createdAt: c.createdAt,
    updatedAt: c.updatedAt || c.createdAt,
  }));
  const prescriptionRecords = (patient.prescriptionRecords || []).map((rx: any) => ({
    ...rx,
    recordSource: rx.doctor?.user?.fullName || 'Authorized Physician',
    createdAt: rx.createdAt,
    updatedAt: rx.updatedAt || rx.createdAt,
  }));
  const diagnosticReports = (patient.diagnosticReports || [])
    .filter((rep: any) => {
      const st = String(rep.status || '').toUpperCase();
      return !st || ['AVAILABLE', 'PUBLISHED', 'REVISED', 'VERIFIED'].includes(st);
    })
    .map((rep: any) => ({
      ...rep,
      recordSource: rep.laboratory?.name || 'Verified Diagnostic Lab',
      createdAt: rep.createdAt || rep.reportDate,
      updatedAt: rep.updatedAt || rep.createdAt || rep.reportDate,
    }));
  const medicalRecords = (patient.medicalRecords || []).map((rec: any) => ({
    ...rec,
    recordSource: rec.hospitalName || rec.doctorName || 'Patient / Clinical Locker',
    createdAt: rec.createdAt || rec.recordDate,
    updatedAt: rec.updatedAt || rec.createdAt || rec.recordDate,
  }));
  const dispensedMedicines = [
    ...prescriptionRecords
      .filter((rx: any) => ['DISPENSED', 'PARTIALLY_DISPENSED', 'FULLY_DISPENSED'].includes(rx.status))
      .map((rx: any) => ({
        id: `rx-disp-${rx.id}`,
        sourceType: 'PRESCRIPTION_DISPENSE',
        referenceNumber: rx.prescriptionNumber,
        dispenseNumber: rx.dispenseNumber || null,
        medicines: (rx.items || []).map((i: any) => `${i.medicineName} (${i.dosage})`),
        pharmacyName: rx.dispensedPharmacyName || 'Authorized Network Pharmacy',
        recordSource: rx.dispensedPharmacyName || 'Authorized Network Pharmacy',
        status: rx.status,
        createdAt: rx.dispensedAt || rx.updatedAt || rx.createdAt,
        updatedAt: rx.updatedAt || rx.dispensedAt || rx.createdAt,
      })),
    ...(patient.orders || []).map((ord: any) => ({
      id: ord.id,
      sourceType: 'PHARMACY_ORDER',
      referenceNumber: ord.orderNumber || ord.id,
      medicines: (ord.items || []).map((i: any) => `${i.medicineName || i.medicine?.name || 'Medicine'} x${i.quantity}`),
      pharmacyName: ord.pharmacy?.name || 'Network Pharmacy',
      recordSource: ord.pharmacy?.name || 'Network Pharmacy',
      status: ord.status,
      createdAt: ord.createdAt,
      updatedAt: ord.updatedAt || ord.createdAt,
    })),
  ];

  return {
    ...patient,
    appointments,
    consultations,
    prescriptionRecords,
    diagnosticReports,
    medicalRecords,
    dispensedMedicines,
  };
}

// ==========================================
// 1. PATIENT UNIFIED PERSONAL HEALTH RECORD (PHR)
// ==========================================
router.get('/phr', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const patient = await db.patientProfile.findUnique({
      where: { userId: req.user!.id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, abhaId: true, city: true, state: true } },
        medicalRecords: { orderBy: { recordDate: 'desc' } },
        appointments: {
          include: {
            doctor: { include: { user: { select: { fullName: true } } } },
            hospital: { select: { name: true, city: true } }
          },
          orderBy: { date: 'desc' },
          take: 30
        },
        orders: {
          include: { pharmacy: { select: { name: true } }, items: true },
          orderBy: { createdAt: 'desc' },
          take: 30
        },
        prescriptionRecords: {
          include: {
            doctor: { include: { user: { select: { fullName: true } } } },
            items: true,
            dispensings: true
          },
          orderBy: { createdAt: 'desc' }
        },
        diagnosticReports: {
          include: { laboratory: { select: { name: true } }, results: true, versions: true },
          orderBy: { reportDate: 'desc' }
        },
        admissions: {
          include: { hospital: { select: { name: true } }, discharge: true },
          orderBy: { admissionDate: 'desc' }
        },
        consultations: {
          include: { doctor: { include: { user: { select: { fullName: true } } } } },
          orderBy: { createdAt: 'desc' }
        },
        recordAccessLogs: { orderBy: { accessedAt: 'desc' }, take: 50 }
      }
    });

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient health profile not found.' });
      return;
    }

    res.json({ success: true, phr: attachProvenanceToPhr(patient) });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve Personal Health Record.');
  }
});

// Add personal medical record (patient upload / external summary)
router.post('/phr', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const patient = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
    if (!patient) {
      res.status(403).json({ success: false, message: 'Patient profile required.' });
      return;
    }
    const { recordType, title, summary, details, doctorName, hospitalName, recordDate } = req.body;
    if (!title || !summary) {
      res.status(400).json({ success: false, message: 'Record title and clinical summary are required.' });
      return;
    }
    const record = await db.medicalRecord.create({
      data: {
        patientId: patient.id,
        recordType: recordType || 'CLINICAL_NOTE',
        title,
        summary,
        details,
        doctorName,
        hospitalName,
        recordDate: recordDate || new Date().toISOString().split('T')[0]
      }
    });
    res.status(201).json({ success: true, record });
  } catch (err) {
    sendRouteError(res, err, 'Failed to save medical record.');
  }
});

// ==========================================
// 2. CONSENT-GATED DOCTOR ACCESS TO PATIENT PHR
// ==========================================
router.get('/patient/:patientId', authenticateToken, requireRole(['DOCTOR'], { allowCentralAdmin: false }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { patientId } = req.params;
    const patient = await db.patientProfile.findUnique({
      where: { id: patientId },
      include: {
        user: { select: { id: true, fullName: true, abhaId: true, city: true, state: true } },
        medicalRecords: { orderBy: { recordDate: 'desc' } },
        prescriptionRecords: { include: { items: true }, orderBy: { createdAt: 'desc' } },
        diagnosticReports: { orderBy: { reportDate: 'desc' } },
        admissions: { include: { discharge: true }, orderBy: { admissionDate: 'desc' } }
      }
    });

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient not found.' });
      return;
    }

    const consent = await db.consentRecord.findFirst({
      where: {
        patientId: patient.userId,
        doctorId: req.user!.id,
        status: 'ACTIVE'
      }
    });

    if (!consent) {
      res.status(403).json({
        success: false,
        message: 'Patient consent is required before accessing Personal Health Records.'
      });
      return;
    }

    // Patient-visible access audit trail
    await db.recordAccessAudit.create({
      data: {
        patientId: patient.id,
        accessedByUserId: req.user!.id,
        accessedByName: req.user!.fullName,
        accessedByRole: req.user!.role,
        resourceType: 'PHR',
        resourceId: patient.id,
        purpose: `Clinician chart review under consent (${consent.scope})`,
        consentId: consent.id
      }
    });

    res.json({ success: true, patient, consentScope: consent.scope });
  } catch (err) {
    sendRouteError(res, err, 'Failed to fetch consented patient record.');
  }
});

// ==========================================
// 3. ABDM CONSENT MANAGER
// ==========================================
router.get('/consent', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const [consents, doctors] = await Promise.all([
      db.consentRecord.findMany({
        where: { patientId: req.user!.id },
        include: {
          doctor: {
            select: {
              id: true,
              fullName: true,
              doctorProfile: { select: { specialty: true, hospital: { select: { name: true } } } }
            }
          }
        },
        orderBy: { grantedAt: 'desc' }
      }),
      db.doctorProfile.findMany({
        where: { verified: true },
        include: {
          user: { select: { id: true, fullName: true } },
          hospital: { select: { name: true } }
        }
      })
    ]);

    res.json({ success: true, consents, availableDoctors: doctors });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load consent records.');
  }
});

router.post('/consent', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { doctorUserId, scope } = req.body;
    if (!doctorUserId) {
      res.status(400).json({ success: false, message: 'Doctor user ID is required.' });
      return;
    }

    const existing = await db.consentRecord.findFirst({
      where: { patientId: req.user!.id, doctorId: doctorUserId, status: 'ACTIVE' }
    });
    if (existing) {
      res.json({ success: true, message: 'Consent already active.', consent: existing });
      return;
    }

    const consent = await db.consentRecord.create({
      data: {
        patientId: req.user!.id,
        doctorId: doctorUserId,
        scope: scope || 'ALL_RECORDS',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
      }
    });

    res.status(201).json({ success: true, message: 'ABHA health record consent granted.', consent });
  } catch (err) {
    sendRouteError(res, err, 'Failed to grant consent.');
  }
});

router.patch('/consent/:id/revoke', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const existing = await db.consentRecord.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.patientId !== req.user!.id) {
      res.status(404).json({ success: false, message: 'Consent record not found.' });
      return;
    }

    const updated = await db.consentRecord.update({
      where: { id: existing.id },
      data: { status: 'REVOKED', revokedAt: new Date() }
    });

    res.json({ success: true, message: 'Consent revoked immediately.', consent: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to revoke consent.');
  }
});

// ==========================================
// 4. R1 UNIFIED VERSIONED PATIENT RECORDS ENDPOINT (/api/v1/patients/:id/records)
// ==========================================
router.get('/patients/:id/records', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const patient = await db.patientProfile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, abhaId: true, city: true, state: true } },
        medicalRecords: { orderBy: { recordDate: 'desc' } },
        appointments: {
          include: { doctor: { include: { user: { select: { fullName: true } } } }, hospital: { select: { name: true, city: true } } },
          orderBy: { date: 'desc' },
          take: 30
        },
        orders: {
          include: { pharmacy: { select: { name: true } }, items: true },
          orderBy: { createdAt: 'desc' },
          take: 30
        },
        prescriptionRecords: {
          include: { doctor: { include: { user: { select: { fullName: true } } } }, items: true, dispensings: true },
          orderBy: { createdAt: 'desc' }
        },
        diagnosticReports: {
          include: { laboratory: { select: { name: true } }, results: true, versions: true },
          orderBy: { reportDate: 'desc' }
        },
        admissions: { include: { hospital: { select: { name: true } }, discharge: true }, orderBy: { admissionDate: 'desc' } },
        consultations: { include: { doctor: { include: { user: { select: { fullName: true } } } } }, orderBy: { createdAt: 'desc' } },
        recordAccessLogs: { orderBy: { accessedAt: 'desc' }, take: 50 }
      }
    });

    if (!patient) {
      res.status(404).json({ success: false, message: 'Patient record profile not found.' });
      return;
    }

    const isOwner = patient.userId === req.user!.id;
    const isAdmin = req.user!.role === 'CENTRAL_ADMIN';

    if (!isOwner && !isAdmin) {
      if (!['DOCTOR', 'NURSE', 'HOSPITAL_ADMIN'].includes(req.user!.role)) {
        res.status(403).json({ success: false, message: 'Forbidden: Only owning patient or consented clinician may inspect these records.' });
        return;
      }
      const consent = await db.consentRecord.findFirst({
        where: { patientId: patient.userId, doctorId: req.user!.id, status: 'ACTIVE' }
      });
      if (!consent) {
        res.status(403).json({ success: false, message: 'Active patient ABHA consent is required to access clinical records.' });
        return;
      }
      await db.recordAccessAudit.create({
        data: {
          patientId: patient.id,
          accessedByUserId: req.user!.id,
          accessedByName: req.user!.fullName,
          accessedByRole: req.user!.role,
          resourceType: 'UNIFIED_PHR',
          resourceId: patient.id,
          purpose: `Clinical review via /patients/${id}/records (${consent.scope})`,
          consentId: consent.id
        }
      });
    }

    res.json({ success: true, patientId: patient.id, records: attachProvenanceToPhr(patient) });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve unified patient records.');
  }
});

// ==========================================
// 5. QR CODE VERIFICATION ENDPOINT (/api/v1/records/verify/:token)
// ==========================================
router.get('/verify/:token', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const rawToken = decodeURIComponent(String(req.params.token || '').trim());
    if (!rawToken) {
      res.status(400).json({ success: false, message: 'Verification token or record reference ID is required.' });
      return;
    }

    const rx = await db.prescription.findFirst({
      where: {
        OR: [{ verificationToken: rawToken }, { prescriptionNumber: rawToken }, { id: rawToken }],
      },
      include: {
        patient: { include: { user: { select: { id: true, fullName: true, abhaId: true } } } },
        doctor: { include: { user: { select: { id: true, fullName: true } }, hospital: true } },
        hospital: true,
        consultation: true,
        items: true,
        dispensings: true,
      },
    });

    if (rx) {
      const isPatientOwner = rx.patient?.userId === req.user!.id;
      const isIssuingDoctor = rx.doctor?.userId === req.user!.id;
      const isAdmin = req.user!.role === 'CENTRAL_ADMIN';
      const isPharmacist = ['PHARMACIST', 'PHARMACY_ADMIN'].includes(req.user!.role);
      const isClinicalStaff = ['DOCTOR', 'NURSE', 'HOSPITAL_ADMIN'].includes(req.user!.role);

      let hasConsent = false;
      if (isClinicalStaff && !isIssuingDoctor) {
        const c = await db.consentRecord.findFirst({
          where: { patientId: rx.patient.userId, doctorId: req.user!.id, status: 'ACTIVE' },
        });
        hasConsent = Boolean(c);
      }

      if (!isPatientOwner && !isIssuingDoctor && !isAdmin && !isPharmacist && !hasConsent) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: You are not authorized to inspect this verified clinical record.',
        });
        return;
      }

      await db.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'RECORD_QR_VERIFY',
          resource: 'Prescription',
          resourceId: rx.id,
          details: JSON.stringify({ prescriptionNumber: rx.prescriptionNumber, verificationToken: rawToken }),
        },
      });

      res.json({
        success: true,
        recordType: 'PRESCRIPTION',
        verified: rx.status !== 'CANCELLED',
        revoked: rx.status === 'CANCELLED',
        metadata: {
          referenceNumber: rx.prescriptionNumber,
          recordId: rx.id,
          issuingOrganization: rx.hospital?.name || rx.doctor?.hospital?.name || 'Bharat HealthConnect Authorized Clinic',
          issuedAt: rx.createdAt,
          verificationStatus: rx.status === 'CANCELLED' ? 'REVOKED' : rx.status === 'EXPIRED' ? 'EXPIRED' : 'VERIFIED_AUTHENTIC',
          recordVersion: rx.recordVersion || 1,
          status: rx.status,
          revocationStatus: rx.status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE',
          checksum: rx.checksum || null,
        },
        clinicalRecord: rx,
      });
      return;
    }

    const report = await db.diagnosticReport.findFirst({
      where: {
        OR: [{ verificationToken: rawToken }, { reportNumber: rawToken }, { id: rawToken }],
      },
      include: {
        patient: { include: { user: { select: { id: true, fullName: true, abhaId: true } } } },
        laboratory: true,
        results: true,
        versions: true,
        booking: true,
      },
    });

    if (report) {
      const isPatientOwner = report.patient?.userId === req.user!.id;
      const isIssuingLab = ['LAB_ADMIN', 'LAB_STAFF'].includes(req.user!.role) && (!req.user!.laboratoryId || req.user!.laboratoryId === report.laboratoryId);
      const isAdmin = req.user!.role === 'CENTRAL_ADMIN';
      const isClinicalStaff = ['DOCTOR', 'NURSE', 'HOSPITAL_ADMIN'].includes(req.user!.role);

      let hasConsent = false;
      if (isClinicalStaff) {
        const c = await db.consentRecord.findFirst({
          where: { patientId: report.patient.userId, doctorId: req.user!.id, status: 'ACTIVE' },
        });
        hasConsent = Boolean(c);
      }

      if (!isPatientOwner && !isIssuingLab && !isAdmin && !hasConsent) {
        res.status(403).json({
          success: false,
          message: 'Forbidden: Patient consent or laboratory authorization required to view this diagnostic report.',
        });
        return;
      }

      if (isPatientOwner && !['AVAILABLE', 'PUBLISHED', 'REVISED', 'VERIFIED'].includes(String(report.status || '').toUpperCase())) {
        res.status(403).json({
          success: false,
          message: 'This diagnostic report has not yet been verified and published to the patient.',
        });
        return;
      }

      await db.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'RECORD_QR_VERIFY',
          resource: 'DiagnosticReport',
          resourceId: report.id,
          details: JSON.stringify({ reportNumber: report.reportNumber, verificationToken: rawToken }),
        },
      });

      res.json({
        success: true,
        recordType: 'DIAGNOSTIC_REPORT',
        verified: ['VERIFIED', 'PUBLISHED', 'AVAILABLE', 'REVISED'].includes(String(report.status || '').toUpperCase()),
        revoked: String(report.status || '').toUpperCase() === 'CANCELLED',
        metadata: {
          referenceNumber: report.reportNumber || report.id,
          recordId: report.id,
          issuingOrganization: report.laboratory?.name || 'Bharat HealthConnect Diagnostic Lab',
          issuedAt: report.publishedAt || report.createdAt,
          verificationStatus:
            String(report.status || '').toUpperCase() === 'CANCELLED'
              ? 'REVOKED'
              : ['VERIFIED', 'PUBLISHED', 'AVAILABLE', 'REVISED'].includes(String(report.status || '').toUpperCase())
                ? 'VERIFIED_AUTHENTIC'
                : 'PENDING_VERIFICATION',
          recordVersion: report.recordVersion || report.version || 1,
          status: report.status,
          revocationStatus: String(report.status || '').toUpperCase() === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE',
          checksum: report.checksum || null,
        },
        clinicalRecord: report,
      });
      return;
    }

    res.status(404).json({ success: false, message: 'No prescription or diagnostic report matched this QR verification token.' });
  } catch (err) {
    sendRouteError(res, err, 'Failed to verify record QR token.');
  }
});

export default router;
