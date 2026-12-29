import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest, findActiveConsentBetween } from '../middleware/auth.js';
import { readPrivateMedicalFileBuffer, savePrivateMedicalFile } from '../services/privateStorage.js';
import {
  findIdempotencyRecordInTx,
  generateNextUniqueIdInTx,
  generateOpaqueVerificationToken,
  saveIdempotencyRecordInTx,
} from '../services/uniqueIdService.js';
import {
  generateDiagnosticReportPdfBuffer,
  loadPrivatePdfBuffer,
  sha256Checksum,
  storeGeneratedPrivatePdf,
} from '../services/documentService.js';
import { createMultilingualNotificationInTx } from '../services/notificationService.js';

const router = Router();

async function buildAndStoreLabReportPdf(reportId: string): Promise<{ buffer: Buffer; report: any }> {
  const rep = await db.diagnosticReport.findUnique({
    where: { id: reportId },
    include: {
      patient: { include: { user: true } },
      laboratory: true,
      booking: true,
      doctor: { include: { user: true } },
      hospital: true,
      consultation: true,
      results: true,
      versions: true,
    },
  });
  if (!rep) {
    throw Object.assign(new Error('Diagnostic report not found.'), { statusCode: 404 });
  }
  const reportNumber = rep.reportNumber || rep.booking?.bookingRef || rep.id;
  const verificationToken = rep.verificationToken || generateOpaqueVerificationToken('BHC-VRF');

  const pdfBuffer = await generateDiagnosticReportPdfBuffer({
    reportNumber,
    labRequestNumber: rep.booking?.bookingRef || rep.labRequestId,
    sampleNumber: rep.sampleId || rep.booking?.sampleId || rep.booking?.sampleBarcode,
    patientCode: rep.patient?.patientCode || rep.patientId,
    patientName: rep.patient?.user?.fullName || 'Patient',
    patientAge: rep.patient?.age || 'Adult',
    patientGender: rep.patient?.gender || 'N/A',
    hospitalName: rep.hospital?.name || 'Bharat HealthConnect Network',
    consultationNumber: rep.consultation?.consultationNumber || rep.consultationId,
    doctorName: rep.doctor?.user?.fullName || 'Referring Physician',
    laboratoryName: rep.laboratory?.name || 'Verified Diagnostic Laboratory',
    laboratoryAddress: rep.laboratory ? `${rep.laboratory.address || ''}, ${rep.laboratory.city || ''}`.replace(/^,\s*/, '') : 'India',
    testName: rep.testName,
    sampleType: rep.sampleType || 'Blood / Specimen',
    collectionDateTime: rep.sampleCollectedAt
      ? new Date(rep.sampleCollectedAt).toLocaleString('en-IN')
      : rep.booking?.scheduledDate || rep.reportDate,
    reportGenerationDate: new Date(rep.publishedAt || rep.createdAt || Date.now()).toLocaleString('en-IN'),
    clinicalObservations: rep.summaryNotes || 'Verified clinical pathology findings.',
    technicianName: rep.booking?.technicianName || rep.createdBy || 'Authorized Lab Technician',
    pathologistName: rep.verifiedBy || rep.pathologistName || 'Authorized Pathologist',
    status: rep.status || 'PUBLISHED',
    recordVersion: rep.recordVersion || (rep.versions?.length || 0) + 1,
    verificationToken,
    results: (rep.results || []).map((r: any) => ({
      parameterName: r.parameterName,
      observedValue: r.observedValue,
      unit: r.unit,
      referenceRange: r.referenceRange,
      flag: r.flag || 'NORMAL',
    })),
  });

  const stored = await storeGeneratedPrivatePdf({
    objectPath: `lab-reports/${rep.laboratoryId}/${reportNumber}-v${rep.recordVersion || 1}.pdf`,
    localFileName: `${reportNumber}-v${rep.recordVersion || 1}.pdf`,
    pdfBuffer,
  });

  const updated = await db.diagnosticReport.update({
    where: { id: rep.id },
    data: {
      reportNumber,
      verificationToken,
      pdfPath: stored.path,
      pdfChecksum: stored.checksum,
      storageProvider: stored.storageProvider,
      ...(rep.fileUrl?.startsWith('/api/lab/reports/structured/') ? { fileUrl: stored.path, fileName: `${reportNumber}.pdf`, mimeType: 'application/pdf' } : {}),
    },
    include: {
      laboratory: true,
      booking: { include: { test: true } },
      results: true,
      versions: true,
      patient: { include: { user: { select: { id: true, fullName: true, abhaId: true } } } },
    },
  });

  return { buffer: pdfBuffer, report: updated };
}

// Configure Multer for secure file storage with randomized UUID keys (fallback to /tmp on Vercel)
const uploadDir = process.env.VERCEL === '1'
  ? path.join('/tmp', 'uploads', 'reports')
  : path.resolve(process.cwd(), 'uploads/reports');

try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (e) {
  console.warn('Could not create lab upload directory:', e);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Security: Never use original patient name or raw filename. Use random UUID!
    const ext = path.extname(file.originalname).toLowerCase();
    const safeKey = `rep_${crypto.randomUUID()}${ext}`;
    cb(null, safeKey);
  }
});

const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file format. Only PDF, JPG, and PNG diagnostic reports are permitted.'));
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter
});

// GET /api/lab/tests - Live catalog of diagnostic tests & verified laboratories
router.get('/tests', async (req, res): Promise<void> => {
  try {
    const { category, search } = req.query;
    const tests = await db.diagnosticTest.findMany({
      where: {
        ...(category && typeof category === 'string' && category !== 'All' ? { category } : {}),
        ...(search && typeof search === 'string'
          ? {
              OR: [
                { name: { contains: search } },
                { code: { contains: search } },
                { description: { contains: search } }
              ]
            }
          : {})
      },
      include: {
        laboratory: {
          select: { id: true, name: true, city: true, homeCollectionAvailable: true, rating: true, lat: true, lng: true }
        }
      },
      orderBy: { name: 'asc' }
    });
    const laboratories = await db.diagnosticLaboratory.findMany({
      where: { verificationStatus: 'VERIFIED' },
      orderBy: { rating: 'desc' }
    });
    res.json({ success: true, tests, laboratories });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve diagnostic tests.' });
  }
});

// GET /api/lab/bookings - Authenticated & organization/patient-isolated bookings list
router.get('/bookings', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const { status, search } = req.query;

  try {
    const where: Record<string, unknown> = {
      ...(status && typeof status === 'string' && status !== 'All' ? { status } : {}),
      ...(search && typeof search === 'string'
        ? {
            OR: [
              { bookingRef: { contains: search } },
              { test: { name: { contains: search } } },
              { patient: { user: { fullName: { contains: search } } } }
            ]
          }
        : {})
    };

    if (req.user!.role === 'PATIENT') {
      const patientProfile = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
      if (!patientProfile) {
        res.json({ success: true, bookings: [] });
        return;
      }
      where.patientId = patientProfile.id;
    } else if (req.user!.role === 'LAB_ADMIN' || req.user!.role === 'LAB_STAFF') {
      if (req.user!.laboratoryId) {
        where.laboratoryId = req.user!.laboratoryId;
      }
    } else if (req.user!.role === 'DOCTOR') {
      const activeConsents = await db.consentRecord.findMany({
        where: { doctorId: req.user!.id, status: { in: ['ACTIVE', 'APPROVED'] } },
        select: { patientId: true, expiresAt: true }
      });
      const now = new Date();
      const consentedUserIds = activeConsents
        .filter((c) => !c.expiresAt || new Date(c.expiresAt) > now)
        .map((c) => c.patientId);
      where.patient = { userId: { in: consentedUserIds } };
    }

    const bookings = await db.testBooking.findMany({
      where,
      include: {
        test: true,
        patient: {
          include: { user: { select: { id: true, fullName: true, phone: true, email: true } } }
        },
        laboratory: true,
        sample: true,
        report: {
          include: { results: true, versions: true }
        }
      },
      orderBy: { scheduledDate: 'desc' }
    });

    res.json({ success: true, bookings });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve test bookings.' });
  }
});

// POST /api/lab/bookings - Create new test booking + DIAGNOSTICS Invoice
router.post('/bookings', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { testId, laboratoryId, collectionType, scheduledDate, scheduledTime } = req.body;

  try {
    const patientProfile = await db.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });

    if (!patientProfile) {
      res.status(400).json({ success: false, message: 'Only registered patients can book diagnostic tests.' });
      return;
    }

    const test = await db.diagnosticTest.findUnique({ where: { id: testId } });
    if (!test) {
      res.status(404).json({ success: false, message: 'Diagnostic test not found.' });
      return;
    }

    const lab = laboratoryId
      ? await db.diagnosticLaboratory.findUnique({ where: { id: laboratoryId } })
      : test.laboratoryId
        ? await db.diagnosticLaboratory.findUnique({ where: { id: test.laboratoryId } })
        : await db.diagnosticLaboratory.findFirst({ where: { verificationStatus: 'VERIFIED' } });

    if (!lab) {
      res.status(400).json({ success: false, message: 'No verified diagnostic laboratory available.' });
      return;
    }

    const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey || null;

    const result = await db.$transaction(async (tx) => {
      const priorIdem = await findIdempotencyRecordInTx(tx, 'LAB_REQUEST', idempotencyKey);
      if (priorIdem?.responseJson) {
        return JSON.parse(priorIdem.responseJson);
      }

      const bookingRef = await generateNextUniqueIdInTx(tx, 'LAB_REQUEST');
      const booking = await tx.testBooking.create({
        data: {
          bookingRef,
          patientId: patientProfile.id,
          doctorId: req.body?.doctorId || null,
          hospitalId: req.body?.hospitalId || null,
          consultationId: req.body?.consultationId || null,
          testId: test.id,
          laboratoryId: lab.id,
          collectionType: collectionType || 'Lab Visit',
          scheduledDate: scheduledDate || new Date().toISOString().split('T')[0],
          scheduledTime: scheduledTime || '09:00 AM',
          status: 'REQUESTED'
        },
        include: { test: true, laboratory: true }
      });

      const invCount = await tx.invoice.count();
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: `INV-LAB-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`,
          patientId: patientProfile.id,
          category: 'DIAGNOSTICS',
          subTotal: test.priceINR,
          totalAmount: test.priceINR,
          outstandingBalance: test.priceINR,
          status: 'PENDING',
          notes: `Diagnostic Test ${test.name} (${bookingRef}) at ${lab.name}`,
          items: {
            create: [
              {
                serviceCategory: 'LAB_DIAGNOSTIC',
                description: `${test.name} (${booking.collectionType}) — ${lab.name}`,
                quantity: 1,
                unitPrice: test.priceINR,
                totalPrice: test.priceINR,
                taxRate: 0
              }
            ]
          }
        }
      });

      const out = { booking, invoice };
      await saveIdempotencyRecordInTx(tx, {
        scope: 'LAB_REQUEST',
        idempotencyKey,
        resourceId: booking.id,
        referenceNumber: bookingRef,
        responsePayload: out,
      });
      return out;
    });

    res.status(201).json({
      success: true,
      message: `Diagnostic test ${test.name} booked successfully. Reference: ${result.booking.bookingRef}`,
      booking: result.booking,
      invoice: result.invoice
    });
  } catch (error) {
    sendRouteError(res, error, 'Failed to create test booking.');
  }
});

// POST /api/v1/labs/requests - Doctor/Patient creates standardized lab request (BHC-REQ-YYYYMMDD-000001)
router.post('/requests', authenticateToken, requireRole(['DOCTOR', 'PATIENT', 'LAB_ADMIN', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { patientId, testId, laboratoryId, consultationId, appointmentId, hospitalId, collectionType, scheduledDate, scheduledTime } = req.body;
    if (!testId) {
      res.status(400).json({ success: false, message: 'testId is required.' });
      return;
    }

    let resolvedPatient = null;
    if (req.user!.role === 'PATIENT') {
      resolvedPatient = await db.patientProfile.findUnique({ where: { userId: req.user!.id }, include: { user: true } });
    } else if (patientId) {
      resolvedPatient = await db.patientProfile.findFirst({
        where: { OR: [{ id: patientId }, { userId: patientId }, { patientCode: patientId }] },
        include: { user: true },
      });
    }
    if (!resolvedPatient) {
      res.status(404).json({ success: false, message: 'Patient profile not found.' });
      return;
    }

    const test = await db.diagnosticTest.findUnique({ where: { id: testId } });
    if (!test) {
      res.status(404).json({ success: false, message: 'Diagnostic test not found.' });
      return;
    }

    const lab = laboratoryId
      ? await db.diagnosticLaboratory.findUnique({ where: { id: laboratoryId } })
      : test.laboratoryId
        ? await db.diagnosticLaboratory.findUnique({ where: { id: test.laboratoryId } })
        : await db.diagnosticLaboratory.findFirst({ where: { verificationStatus: 'VERIFIED' } });

    if (!lab) {
      res.status(400).json({ success: false, message: 'No verified diagnostic laboratory available.' });
      return;
    }

    let doctorId = req.body?.doctorId || null;
    let doctorName = req.user!.fullName;
    if (req.user!.role === 'DOCTOR') {
      const doc = await db.doctorProfile.findUnique({ where: { userId: req.user!.id }, include: { user: true } });
      if (doc) {
        doctorId = doc.id;
        doctorName = doc.user?.fullName || doctorName;
      }
    }

    const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey || null;
    const result = await db.$transaction(async (tx) => {
      const priorIdem = await findIdempotencyRecordInTx(tx, 'LAB_REQUEST', idempotencyKey);
      if (priorIdem?.responseJson) {
        return JSON.parse(priorIdem.responseJson);
      }

      const bookingRef = await generateNextUniqueIdInTx(tx, 'LAB_REQUEST');
      const booking = await tx.testBooking.create({
        data: {
          bookingRef,
          patientId: resolvedPatient!.id,
          doctorId,
          hospitalId: hospitalId || null,
          consultationId: consultationId || null,
          appointmentId: appointmentId || null,
          testId: test.id,
          laboratoryId: lab.id,
          collectionType: collectionType || 'Lab Visit',
          scheduledDate: scheduledDate || new Date().toISOString().split('T')[0],
          scheduledTime: scheduledTime || '10:00 AM',
          status: 'REQUESTED',
        },
        include: { test: true, laboratory: true },
      });

      const labStaff = await tx.laboratoryStaff.findMany({ where: { laboratoryId: lab.id } });
      for (const ls of labStaff) {
        await createMultilingualNotificationInTx(tx, {
          userId: ls.userId,
          event: 'LAB_REQUEST_RECEIVED',
          category: 'diagnostic',
          actionUrl: '/laboratory',
          vars: { ref: bookingRef, actor: doctorName, subject: test.name },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'LAB_REQUEST_CREATED',
          resource: 'TestBooking',
          resourceId: booking.id,
          details: JSON.stringify({ bookingRef, testName: test.name, patientId: resolvedPatient!.id }),
        },
      });

      const out = { booking };
      await saveIdempotencyRecordInTx(tx, {
        scope: 'LAB_REQUEST',
        idempotencyKey,
        resourceId: booking.id,
        referenceNumber: bookingRef,
        responsePayload: out,
      });
      return out;
    });

    res.status(201).json({ success: true, ...result });
  } catch (err) {
    sendRouteError(res, err, 'Failed to create diagnostic lab request.');
  }
});

async function handleSampleStatusUpdate(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { id } = req.params;
  const { status, technicianName, barcode } = req.body;

  try {
    const booking = await db.testBooking.findUnique({
      where: { id },
      include: { patient: { include: { user: true } }, test: true }
    });

    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }

    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.laboratoryId && booking.laboratoryId !== req.user!.laboratoryId) {
      res.status(403).json({ success: false, message: 'Forbidden: Booking belongs to another laboratory.' });
      return;
    }

    const validStatuses = ['REQUESTED', 'BOOKED', 'SAMPLE_COLLECTED', 'PROCESSING', 'RESULTS_ENTERED', 'VERIFIED', 'PUBLISHED', 'COMPLETED', 'REPORT_UPLOADED', 'AVAILABLE_TO_PATIENT', 'CANCELLED', 'SAMPLE_REJECTED'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ success: false, message: `Invalid diagnostic workflow stage: ${status}` });
      return;
    }

    const updated = await db.$transaction(async (tx) => {
      const sampleNumber =
        booking.sampleId ||
        (['SAMPLE_COLLECTED', 'PROCESSING', 'RESULTS_ENTERED', 'VERIFIED', 'PUBLISHED', 'COMPLETED'].includes(status)
          ? await generateNextUniqueIdInTx(tx, 'SAMPLE')
          : null);
      const autoBarcode = barcode || booking.sampleBarcode || sampleNumber || `BAR-BHC-${Date.now().toString().slice(-6)}`;
      const collectedAt = booking.sampleCollectedAt || (status === 'SAMPLE_COLLECTED' ? new Date() : null);

      const upd = await tx.testBooking.update({
        where: { id },
        data: {
          status,
          ...(technicianName ? { technicianName } : {}),
          sampleBarcode: autoBarcode,
          ...(sampleNumber ? { sampleId: sampleNumber } : {}),
          ...(collectedAt ? { sampleCollectedAt: collectedAt } : {}),
          sampleType: req.body?.sampleType || booking.sampleType || booking.test.sampleType || 'Blood',
        }
      });

      if (status === 'SAMPLE_COLLECTED' || status === 'PROCESSING' || status === 'COMPLETED' || status === 'SAMPLE_REJECTED') {
        const existingSample = await tx.sample.findUnique({ where: { bookingId: booking.id } });
        const sampleState =
          status === 'SAMPLE_REJECTED'
            ? 'REJECTED'
            : status === 'SAMPLE_COLLECTED'
              ? 'COLLECTED'
              : status === 'PROCESSING'
                ? 'PROCESSING'
                : 'RECEIVED_AT_LAB';
        if (existingSample) {
          await tx.sample.update({
            where: { id: existingSample.id },
            data: {
              status: sampleState,
              ...(sampleNumber ? { sampleNumber } : {}),
              ...(technicianName ? { collectorName: technicianName } : {}),
            }
          });
        } else {
          await tx.sample.create({
            data: {
              bookingId: booking.id,
              sampleNumber: sampleNumber || autoBarcode,
              barcode: autoBarcode,
              sampleType: req.body?.sampleType || booking.test.sampleType || 'Blood',
              collectedAt: new Date(),
              collectorName: technicianName || req.user!.fullName,
              status: sampleState
            }
          });
        }
      }

      if (status === 'SAMPLE_COLLECTED' || status === 'PROCESSING' || status === 'COMPLETED') {
        await tx.notification.create({
          data: {
            userId: booking.patient.user.id,
            title: `Diagnostic Update: ${booking.test.name}`,
            message: `Your sample (${autoBarcode}) status is now: ${status.replace(/_/g, ' ')}. Estimated turnaround: ${booking.test.tatHours} hours.`,
            category: 'diagnostic',
            actionUrl: '/patient/reports'
          }
        });
      }

      return upd;
    });

    res.json({
      success: true,
      message: `Sample status updated to ${status}.`,
      booking: updated
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update sample status.' });
  }
}

// PUT /api/lab/bookings/:id/sample-status - Phlebotomy sample tracking workflow
router.put('/bookings/:id/sample-status', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), handleSampleStatusUpdate);
router.patch('/bookings/:id/sample-status', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), handleSampleStatusUpdate);
router.patch('/requests/:id/sample', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), handleSampleStatusUpdate);

// POST /api/lab/reports/upload - Secure Diagnostic Report Upload (PDF / Image)
router.post('/reports/upload', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), upload.single('reportFile'), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { bookingId, summaryNotes, pathologistName } = req.body;
  const file = req.file;

  if (!bookingId || !file) {
    res.status(400).json({ success: false, message: 'Booking ID and valid diagnostic report file are required.' });
    return;
  }

  try {
    const booking = await db.testBooking.findUnique({
      where: { id: bookingId },
      include: {
        patient: { include: { user: true } },
        test: true,
        laboratory: true
      }
    });

    if (!booking) {
      // Clean up orphaned uploaded file
      fs.unlinkSync(file.path);
      res.status(404).json({ success: false, message: 'Invalid test booking ID.' });
      return;
    }

    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.laboratoryId && booking.laboratoryId !== req.user!.laboratoryId) {
      fs.unlinkSync(file.path);
      res.status(403).json({ success: false, message: 'Forbidden: Booking belongs to another laboratory.' });
      return;
    }

    const reportDate = new Date().toISOString().split('T')[0];
    const fileSizeFormatted = `${(file.size / 1024).toFixed(1)} KB`;
    const fileBuf = fs.readFileSync(file.path);
    const originalChecksum = sha256Checksum(fileBuf);
    const savedObj = await savePrivateMedicalFile({
      objectPath: `lab-reports/${booking.laboratoryId}/${file.filename}`,
      localFilePath: file.path,
      contentType: file.mimetype,
    });
    const storedUrl = savedObj.storageProvider === 'FIREBASE_CLOUD_STORAGE'
      ? savedObj.key
      : `/uploads/reports/${file.filename}`;

    // Atomic upload registration and booking status update
    const report = await db.$transaction(async (tx) => {
      const reportNumber = await generateNextUniqueIdInTx(tx, 'DIAGNOSTIC_REPORT');
      const sampleNumber = booking.sampleId || (await generateNextUniqueIdInTx(tx, 'SAMPLE'));
      const verificationToken = generateOpaqueVerificationToken('BHC-VRF');

      // 1. Create DiagnosticReport (preserving original uploaded document + checksum)
      const rep = await tx.diagnosticReport.create({
        data: {
          reportNumber,
          bookingId: booking.id,
          labRequestId: booking.id,
          sampleId: sampleNumber,
          sampleType: booking.sampleType || booking.test.sampleType || 'Blood',
          sampleCollectedAt: booking.sampleCollectedAt || new Date(),
          patientId: booking.patientId,
          doctorId: booking.doctorId || null,
          hospitalId: booking.hospitalId || null,
          consultationId: booking.consultationId || null,
          laboratoryId: booking.laboratoryId,
          testName: booking.test.name,
          reportDate,
          fileUrl: storedUrl,
          originalPdfPath: storedUrl,
          pdfPath: storedUrl,
          pdfChecksum: originalChecksum,
          storageProvider: savedObj.storageProvider,
          fileName: file.originalname,
          fileSize: fileSizeFormatted,
          mimeType: file.mimetype,
          recordVersion: 1,
          verificationToken,
          createdBy: req.user!.fullName,
          verifiedBy: pathologistName || req.user!.fullName,
          verifiedAt: new Date(),
          publishedBy: req.user!.fullName,
          publishedAt: new Date(),
          pathologistName: pathologistName || req.user!.fullName,
          summaryNotes: summaryNotes || 'Clinical pathology review completed. Findings signed by verified pathologist.',
          status: 'PUBLISHED'
        }
      });

      // 2. Update booking status
      await tx.testBooking.update({
        where: { id: booking.id },
        data: { status: 'PUBLISHED', sampleId: sampleNumber }
      });

      // 3. Multilingual Notification to Patient (+ referring doctor if linked)
      await createMultilingualNotificationInTx(tx, {
        userId: booking.patient.user.id,
        event: 'REPORT_PUBLISHED',
        preferredLanguage: booking.patient.preferredLanguage,
        category: 'diagnostic',
        actionUrl: '/patient/reports',
        vars: {
          ref: reportNumber,
          actor: booking.laboratory?.name || 'Verified Diagnostic Lab',
          subject: booking.test?.name || 'Diagnostic Report',
        },
      });

      // 4. Audit Log
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'REPORT_UPLOAD',
          resource: 'DiagnosticReport',
          resourceId: rep.id,
          details: JSON.stringify({ reportNumber, bookingId: booking.id, testName: booking.test?.name || 'Diagnostic Report', fileName: file.originalname, checksum: originalChecksum })
        }
      });

      return rep;
    });

    res.status(201).json({
      success: true,
      message: `Diagnostic report for ${booking.test.name} uploaded and verified successfully. Patient notified.`,
      report
    });
  } catch (error: any) {
    if (file && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    console.error('Report upload error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to upload diagnostic report.' });
  }
});

// GET /api/lab/reports/my-reports - Patient Report Access (Only verified & published/revised reports)
router.get('/reports/my-reports', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const patientProfile = await db.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });

    if (!patientProfile) {
      res.status(403).json({ success: false, message: 'Patient profile not found.' });
      return;
    }

    const reports = await db.diagnosticReport.findMany({
      where: { patientId: patientProfile.id },
      include: {
        laboratory: true,
        booking: {
          include: { test: true }
        },
        versions: true,
        results: true
      },
      orderBy: { reportDate: 'desc' }
    });

    const publishedOnly = reports.filter((r: any) =>
      ['PUBLISHED', 'AVAILABLE', 'REVISED'].includes(String(r.status || '').toUpperCase())
    );

    res.json({ success: true, reports: publishedOnly });
  } catch (error) {
    sendRouteError(res, error, 'Failed to retrieve reports.');
  }
});

// GET /api/lab/reports/download/:id - Secure Authorized File Download (Never exposed publicly)
router.get('/reports/download/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;

  try {
    const report = await db.diagnosticReport.findUnique({
      where: { id },
      include: {
        patient: { include: { user: true } },
        laboratory: true
      }
    });

    if (!report) {
      res.status(404).json({ success: false, message: 'Diagnostic report not found.' });
      return;
    }

    // Role-based authorization check: Patient owns it, Doctor with active consent, or owning Lab staff
    const isOwner = report.patient.user.id === req.user!.id;
    const isLabStaff =
      (req.user!.role === 'LAB_ADMIN' || req.user!.role === 'LAB_STAFF') &&
      (!req.user!.laboratoryId || req.user!.laboratoryId === report.laboratoryId);

    let isAuthorizedDoctor = false;
    if (req.user!.role === 'DOCTOR') {
      const consent = await findActiveConsentBetween(report.patient.user.id, req.user!.id);
      isAuthorizedDoctor = Boolean(consent);
    }

    if (!isOwner && !isLabStaff && !isAuthorizedDoctor) {
      res.status(403).json({
        success: false,
        message: 'Access Denied. You do not have patient consent or organization authority to access this diagnostic report.'
      });
      return;
    }

    // Audit log access
    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'REPORT_VIEW_DOWNLOAD',
        resource: 'DiagnosticReport',
        resourceId: report.id,
        details: JSON.stringify({ fileName: report.fileName, testName: report.testName })
      }
    });

    let buf: Buffer | null = null;
    if (report.fileUrl && !report.fileUrl.startsWith('/api/lab/reports/structured/')) {
      const absolutePath = path.resolve(process.cwd(), '.' + (report.fileUrl.startsWith('/') ? report.fileUrl : '/' + report.fileUrl));
      buf = await readPrivateMedicalFileBuffer(report.fileUrl.startsWith('/') ? absolutePath : report.fileUrl);
    }

    if (!buf) {
      const generated = await buildAndStoreLabReportPdf(report.id);
      buf = generated?.buffer || null;
    }

    if (!buf) {
      res.status(404).json({ success: false, message: 'Report file unavailable.' });
      return;
    }

    const downloadName = report.fileName || `${report.reportNumber || report.id}.pdf`;
    res.setHeader('Content-Type', report.mimeType || 'application/pdf');
    res.setHeader('Content-Disposition', `${req.query.inline === '1' ? 'inline' : 'attachment'}; filename="${downloadName}"`);
    res.send(buf);
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({ success: false, message: 'Failed to download report.' });
  }
});

// POST /api/lab/reports/:id/correct - Controlled Report Correction Workflow
router.post('/reports/:id/correct', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), upload.single('revisedFile'), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { correctionReason, pathologistNotes, summaryNotes, entries } = req.body;
  const notesText = pathologistNotes || summaryNotes;
  const file = req.file;

  if (!correctionReason) {
    if (file) fs.unlinkSync(file.path);
    res.status(400).json({ success: false, message: 'Detailed correction reason is required for clinical audit compliance.' });
    return;
  }

  try {
    const existing = await db.diagnosticReport.findFirst({
      where: { OR: [{ id }, { reportNumber: id }] },
      include: { patient: { include: { user: true } }, doctor: true, versions: true }
    });

    if (!existing) {
      if (file) fs.unlinkSync(file.path);
      res.status(404).json({ success: false, message: 'Report not found.' });
      return;
    }

    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.laboratoryId && existing.laboratoryId !== req.user!.laboratoryId) {
      if (file) fs.unlinkSync(file.path);
      res.status(403).json({ success: false, message: 'Forbidden: Report belongs to another laboratory.' });
      return;
    }

    const versionNumber = Number(existing.recordVersion || existing.versions.length || 1) + 1;

    let uploadedSaved: { storageProvider: string; key: string } | null = null;
    let uploadedChecksum: string | null = null;
    if (file) {
      const fBuf = fs.readFileSync(file.path);
      uploadedChecksum = sha256Checksum(fBuf);
      uploadedSaved = await savePrivateMedicalFile({
        objectPath: `lab-reports/${existing.laboratoryId}/${file.filename}`,
        localFilePath: file.path,
        contentType: file.mimetype,
      });
    }

    await db.$transaction(async (tx) => {
      // 1. Archive previous version in ReportVersion (preserving original version history)
      await tx.reportVersion.create({
        data: {
          reportId: existing.id,
          versionNumber: versionNumber - 1,
          fileUrl: existing.originalPdfPath || existing.pdfPath || existing.fileUrl,
          fileName: existing.fileName,
          correctionReason,
          correctedBy: req.user!.fullName
        }
      });

      // 2. Update report retaining original reportNumber while incrementing recordVersion
      const newFileUrl = uploadedSaved
        ? uploadedSaved.storageProvider === 'FIREBASE_CLOUD_STORAGE'
          ? uploadedSaved.key
          : `/uploads/reports/${file!.filename}`
        : existing.fileUrl;
      const newFileName = file ? file.originalname : existing.fileName;

      await tx.diagnosticReport.update({
        where: { id: existing.id },
        data: {
          fileUrl: newFileUrl,
          ...(uploadedSaved ? { originalPdfPath: newFileUrl, pdfPath: newFileUrl, pdfChecksum: uploadedChecksum, storageProvider: uploadedSaved.storageProvider } : { pdfPath: null }),
          fileName: newFileName,
          recordVersion: versionNumber,
          summaryNotes: notesText ? `${notesText} (Revision v${versionNumber}: ${correctionReason})` : `${existing.summaryNotes || ''} (Revision v${versionNumber}: ${correctionReason})`.trim(),
          status: 'REVISED'
        }
      });

      if (Array.isArray(entries) && entries.length > 0) {
        await tx.reportResultEntry.deleteMany({ where: { reportId: existing.id } });
        for (const item of entries) {
          await tx.reportResultEntry.create({
            data: {
              reportId: existing.id,
              parameterName: String(item.parameterName || 'Parameter'),
              observedValue: String(item.observedValue || ''),
              unit: String(item.unit || ''),
              referenceRange: String(item.referenceRange || ''),
              flag: String(item.flag || 'NORMAL'),
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'REPORT_CORRECTED',
          resource: 'DiagnosticReport',
          resourceId: existing.id,
          details: JSON.stringify({ reportNumber: existing.reportNumber, versionNumber, correctionReason })
        }
      });

      // 3. Multilingual Notification to patient & referring doctor
      await createMultilingualNotificationInTx(tx, {
        userId: existing.patient.user.id,
        event: 'REPORT_CORRECTED',
        preferredLanguage: existing.patient.preferredLanguage,
        category: 'diagnostic',
        actionUrl: '/patient/reports',
        vars: { ref: existing.reportNumber || existing.id, subject: existing.testName, reason: correctionReason },
      });

      if (existing.doctor?.userId) {
        await createMultilingualNotificationInTx(tx, {
          userId: existing.doctor.userId,
          event: 'REPORT_CORRECTED',
          category: 'diagnostic',
          actionUrl: '/doctor/appointments',
          vars: { ref: existing.reportNumber || existing.id, subject: existing.testName, reason: correctionReason },
        });
      }
    });

    let refreshedReport: any = null;
    if (!file) {
      try {
        const built = await buildAndStoreLabReportPdf(existing.id);
        refreshedReport = built?.report || null;
      } catch {
        // non-fatal; PDF can be built on demand
      }
    }
    if (!refreshedReport) {
      refreshedReport = await db.diagnosticReport.findUnique({
        where: { id: existing.id },
        include: { results: true, versions: true, laboratory: true },
      });
    }

    res.json({
      success: true,
      reportNumber: existing.reportNumber,
      versionNumber,
      newVersion: versionNumber,
      report: refreshedReport,
      message: `Report ${existing.reportNumber || existing.id} revised successfully to version v${versionNumber}. Audit log and notifications registered.`
    });
  } catch (error: any) {
    if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    res.status(500).json({ success: false, message: error.message || 'Failed to record report correction.' });
  }
});

// POST /api/lab/bookings/:id/results - Structured analyte result entry (unit, reference range, flags)
router.post('/bookings/:id/results', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { entries, pathologistName, summaryNotes } = req.body;

  if (!Array.isArray(entries) || entries.length === 0) {
    res.status(400).json({ success: false, message: 'At least one structured analyte result entry is required.' });
    return;
  }

  try {
    const booking = await db.testBooking.findUnique({
      where: { id },
      include: { test: true, patient: { include: { user: true } }, report: true }
    });

    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found.' });
      return;
    }

    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.laboratoryId && booking.laboratoryId !== req.user!.laboratoryId) {
      res.status(403).json({ success: false, message: 'Forbidden: Booking belongs to another laboratory.' });
      return;
    }

    const result = await db.$transaction(async (tx) => {
      let report = booking.report;
      const sampleNumber = booking.sampleId || (await generateNextUniqueIdInTx(tx, 'SAMPLE'));
      if (!report) {
        const reportNumber = await generateNextUniqueIdInTx(tx, 'DIAGNOSTIC_REPORT');
        const verificationToken = generateOpaqueVerificationToken('BHC-VRF');
        report = await tx.diagnosticReport.create({
          data: {
            reportNumber,
            bookingId: booking.id,
            labRequestId: booking.id,
            sampleId: sampleNumber,
            sampleType: booking.sampleType || booking.test.sampleType || 'Blood',
            sampleCollectedAt: booking.sampleCollectedAt || new Date(),
            patientId: booking.patientId,
            doctorId: booking.doctorId || null,
            hospitalId: booking.hospitalId || null,
            consultationId: booking.consultationId || null,
            laboratoryId: booking.laboratoryId,
            testName: booking.test.name,
            reportDate: new Date().toISOString().split('T')[0],
            fileUrl: `/api/lab/reports/structured/${reportNumber}`,
            fileName: `${reportNumber}.pdf`,
            fileSize: 'Pending PDF',
            mimeType: 'application/pdf',
            recordVersion: 1,
            verificationToken,
            createdBy: req.user!.fullName,
            verifiedBy: pathologistName || req.user!.fullName,
            verifiedAt: new Date(),
            publishedBy: req.user!.fullName,
            publishedAt: new Date(),
            pathologistName: pathologistName || req.user!.fullName,
            summaryNotes: summaryNotes || 'Structured quantitative analyte panel entered and verified.',
            status: 'PUBLISHED'
          }
        });
      }

      const createdEntries = [];
      for (const entry of entries) {
        const rec = await tx.reportResultEntry.create({
          data: {
            reportId: report.id,
            parameterName: String(entry.parameterName || 'Analyte'),
            observedValue: String(entry.observedValue ?? ''),
            unit: String(entry.unit || ''),
            referenceRange: String(entry.referenceRange || 'See standard lab reference'),
            flag: ['NORMAL', 'LOW', 'HIGH', 'CRITICAL'].includes(String(entry.flag)) ? String(entry.flag) : 'NORMAL'
          }
        });
        createdEntries.push(rec);
      }

      await tx.testBooking.update({
        where: { id: booking.id },
        data: { status: 'PUBLISHED', sampleId: sampleNumber }
      });

      return { report, results: createdEntries };
    });

    try {
      const built = await buildAndStoreLabReportPdf(result.report.id);
      result.report = built.report;
    } catch {
      // non-fatal; PDF can be built on demand
    }

    res.status(201).json({
      success: true,
      message: `Saved ${result.results.length} analyte results and published report (${result.report.reportNumber}) to patient.`,
      report: result.report,
      results: result.results
    });
  } catch (error: any) {
    sendRouteError(res, error, error.message || 'Failed to save structured results.');
  }
});

// ==========================================
// V1 DIAGNOSTIC REPORT LIFECYCLE ENDPOINTS
// ==========================================
async function resolveAuthorizedLabReport(idOrNumber: string, req: AuthenticatedRequest, res: Response) {
  const report = await db.diagnosticReport.findFirst({
    where: { OR: [{ id: idOrNumber }, { reportNumber: idOrNumber }] },
    include: {
      patient: { include: { user: { select: { id: true, fullName: true, abhaId: true, phone: true } } } },
      laboratory: true,
      booking: { include: { test: true } },
      doctor: { include: { user: { select: { id: true, fullName: true } } } },
      hospital: true,
      consultation: true,
      results: true,
      versions: true,
    },
  });
  if (!report) {
    res.status(404).json({ success: false, message: 'Diagnostic report not found.' });
    return null;
  }

  const isOwner = report.patient?.user?.id === req.user!.id;
  const isLabStaff =
    (req.user!.role === 'LAB_ADMIN' || req.user!.role === 'LAB_STAFF') &&
    (!req.user!.laboratoryId || req.user!.laboratoryId === report.laboratoryId);
  const isAdmin = req.user!.role === 'CENTRAL_ADMIN';

  let isAuthorizedDoctor = false;
  if (req.user!.role === 'DOCTOR') {
    const isReferring = report.doctor?.userId === req.user!.id;
    const consent = await findActiveConsentBetween(report.patient.user.id, req.user!.id);
    isAuthorizedDoctor = isReferring || Boolean(consent);
  }

  if (!isOwner && !isLabStaff && !isAdmin && !isAuthorizedDoctor) {
    res.status(403).json({ success: false, message: 'Access Denied. Patient consent or lab authorization required.' });
    return null;
  }

  // Patients only see verified & published/revised reports
  if (isOwner && !['PUBLISHED', 'AVAILABLE', 'REVISED'].includes(String(report.status || '').toUpperCase())) {
    res.status(403).json({ success: false, message: 'Report is pending laboratory verification and publication.' });
    return null;
  }

  return report;
}

// POST /api/v1/labs/reports - Enter structured results and/or upload original PDF (BHC-LAB-YYYYMMDD-000001)
router.post('/reports', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), upload.single('reportFile'), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const file = req.file;
  try {
    const { bookingId, labRequestId, summaryNotes, pathologistName, sampleType } = req.body;
    const targetBookingId = bookingId || labRequestId;
    if (!targetBookingId) {
      if (file) fs.unlinkSync(file.path);
      res.status(400).json({ success: false, message: 'bookingId (labRequestId) is required.' });
      return;
    }

    let entries: any[] = [];
    if (Array.isArray(req.body.entries)) {
      entries = req.body.entries;
    } else if (typeof req.body.entries === 'string') {
      try { entries = JSON.parse(req.body.entries); } catch { entries = []; }
    }

    const booking = await db.testBooking.findUnique({
      where: { id: targetBookingId },
      include: { test: true, patient: { include: { user: true } }, laboratory: true, report: true },
    });
    if (!booking) {
      if (file) fs.unlinkSync(file.path);
      res.status(404).json({ success: false, message: 'Diagnostic lab request not found.' });
      return;
    }
    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.laboratoryId && booking.laboratoryId !== req.user!.laboratoryId) {
      if (file) fs.unlinkSync(file.path);
      res.status(403).json({ success: false, message: 'Forbidden: Lab request belongs to another laboratory.' });
      return;
    }

    let uploadedSaved: { storageProvider: string; key: string } | null = null;
    let uploadedChecksum: string | null = null;
    if (file) {
      uploadedChecksum = sha256Checksum(fs.readFileSync(file.path));
      uploadedSaved = await savePrivateMedicalFile({
        objectPath: `lab-reports/${booking.laboratoryId}/${file.filename}`,
        localFilePath: file.path,
        contentType: file.mimetype,
      });
    }

    const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey || null;
    const created = await db.$transaction(async (tx) => {
      const priorIdem = await findIdempotencyRecordInTx(tx, 'LAB_REPORT_CREATE', idempotencyKey);
      if (priorIdem?.responseJson) {
        return JSON.parse(priorIdem.responseJson);
      }

      let rep = booking.report;
      const sampleNumber = booking.sampleId || (await generateNextUniqueIdInTx(tx, 'SAMPLE'));
      if (!rep) {
        const reportNumber = await generateNextUniqueIdInTx(tx, 'DIAGNOSTIC_REPORT');
        const verificationToken = generateOpaqueVerificationToken('BHC-VRF');
        const origPath = uploadedSaved
          ? uploadedSaved.storageProvider === 'FIREBASE_CLOUD_STORAGE'
            ? uploadedSaved.key
            : `/uploads/reports/${file!.filename}`
          : null;

        rep = await tx.diagnosticReport.create({
          data: {
            reportNumber,
            bookingId: booking.id,
            labRequestId: booking.id,
            sampleId: sampleNumber,
            sampleType: sampleType || booking.sampleType || booking.test.sampleType || 'Blood',
            sampleCollectedAt: booking.sampleCollectedAt || new Date(),
            patientId: booking.patientId,
            doctorId: booking.doctorId || null,
            hospitalId: booking.hospitalId || null,
            consultationId: booking.consultationId || null,
            laboratoryId: booking.laboratoryId,
            testName: booking.test.name,
            reportDate: new Date().toISOString().split('T')[0],
            fileUrl: origPath || `/api/v1/labs/reports/${reportNumber}/pdf`,
            originalPdfPath: origPath,
            pdfPath: origPath,
            pdfChecksum: uploadedChecksum,
            storageProvider: uploadedSaved?.storageProvider || null,
            fileName: file ? file.originalname : `${reportNumber}.pdf`,
            fileSize: file ? `${(file.size / 1024).toFixed(1)} KB` : 'Generated PDF',
            mimeType: file ? file.mimetype : 'application/pdf',
            recordVersion: 1,
            verificationToken,
            createdBy: req.user!.fullName,
            pathologistName: pathologistName || 'Pending Pathologist Verification',
            summaryNotes: summaryNotes || 'Results entered; awaiting laboratory verification.',
            status: 'RESULTS_ENTERED',
          },
        });
      }

      const createdEntries = [];
      for (const entry of entries) {
        const rec = await tx.reportResultEntry.create({
          data: {
            reportId: rep.id,
            parameterName: String(entry.parameterName || 'Analyte'),
            observedValue: String(entry.observedValue ?? ''),
            unit: String(entry.unit || ''),
            referenceRange: String(entry.referenceRange || 'See standard lab reference'),
            flag: ['NORMAL', 'LOW', 'HIGH', 'CRITICAL'].includes(String(entry.flag)) ? String(entry.flag) : 'NORMAL',
          },
        });
        createdEntries.push(rec);
      }

      await tx.testBooking.update({
        where: { id: booking.id },
        data: { status: 'RESULTS_ENTERED', sampleId: sampleNumber },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'REPORT_RESULTS_ENTERED',
          resource: 'DiagnosticReport',
          resourceId: rep.id,
          details: JSON.stringify({ reportNumber: rep.reportNumber, resultCount: createdEntries.length }),
        },
      });

      const out = { report: rep, results: createdEntries };
      await saveIdempotencyRecordInTx(tx, {
        scope: 'LAB_REPORT_CREATE',
        idempotencyKey,
        resourceId: rep.id,
        referenceNumber: rep.reportNumber,
        responsePayload: out,
      });
      return out;
    });

    res.status(201).json({ success: true, ...created });
  } catch (err) {
    if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
    sendRouteError(res, err, 'Failed to save diagnostic report.');
  }
});

// POST /api/v1/labs/reports/:id/verify - Verifying laboratory professional sign-off
router.post('/reports/:id/verify', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const existing = await db.diagnosticReport.findFirst({
      where: { OR: [{ id: req.params.id }, { reportNumber: req.params.id }] },
    });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Diagnostic report not found.' });
      return;
    }
    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.laboratoryId && existing.laboratoryId !== req.user!.laboratoryId) {
      res.status(403).json({ success: false, message: 'Forbidden: Report belongs to another laboratory.' });
      return;
    }

    const verifierName = req.body?.verifiedBy || req.body?.pathologistName || req.user!.fullName;
    const updated = await db.$transaction(async (tx) => {
      const rep = await tx.diagnosticReport.update({
        where: { id: existing.id },
        data: {
          status: 'VERIFIED',
          verifiedBy: verifierName,
          pathologistName: verifierName,
          verifiedAt: new Date(),
          ...(req.body?.summaryNotes ? { summaryNotes: String(req.body.summaryNotes) } : {}),
        },
      });
      await tx.testBooking.update({
        where: { id: existing.bookingId },
        data: { status: 'VERIFIED' },
      });
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'REPORT_VERIFIED',
          resource: 'DiagnosticReport',
          resourceId: existing.id,
          details: JSON.stringify({ reportNumber: existing.reportNumber, verifiedBy: verifierName }),
        },
      });
      return rep;
    });

    res.json({ success: true, report: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to verify diagnostic report.');
  }
});

// POST /api/v1/labs/reports/:id/publish - Publish verified report to patient & referring doctor
router.post('/reports/:id/publish', authenticateToken, requireRole(['LAB_ADMIN', 'LAB_STAFF', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const existing = await db.diagnosticReport.findFirst({
      where: { OR: [{ id: req.params.id }, { reportNumber: req.params.id }] },
      include: { patient: { include: { user: true } }, laboratory: true, doctor: true },
    });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Diagnostic report not found.' });
      return;
    }
    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.laboratoryId && existing.laboratoryId !== req.user!.laboratoryId) {
      res.status(403).json({ success: false, message: 'Forbidden: Report belongs to another laboratory.' });
      return;
    }
    if (existing.status !== 'VERIFIED' && existing.status !== 'PUBLISHED' && existing.status !== 'AVAILABLE' && existing.status !== 'REVISED') {
      res.status(409).json({ success: false, message: `Report must be VERIFIED before publishing (current status: ${existing.status}).` });
      return;
    }

    const updated = await db.$transaction(async (tx) => {
      const rep = await tx.diagnosticReport.update({
        where: { id: existing.id },
        data: {
          status: 'PUBLISHED',
          publishedBy: req.user!.fullName,
          publishedAt: new Date(),
        },
      });
      await tx.testBooking.update({
        where: { id: existing.bookingId },
        data: { status: 'PUBLISHED' },
      });
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'REPORT_PUBLISHED',
          resource: 'DiagnosticReport',
          resourceId: existing.id,
          details: JSON.stringify({ reportNumber: existing.reportNumber }),
        },
      });
      await createMultilingualNotificationInTx(tx, {
        userId: existing.patient.user.id,
        event: 'REPORT_PUBLISHED',
        preferredLanguage: existing.patient.preferredLanguage,
        category: 'diagnostic',
        actionUrl: '/patient/reports',
        vars: {
          ref: existing.reportNumber || existing.id,
          actor: existing.laboratory?.name || 'Verified Lab',
          subject: existing.testName,
        },
      });
      if (existing.doctor?.userId) {
        await createMultilingualNotificationInTx(tx, {
          userId: existing.doctor.userId,
          event: 'REPORT_PUBLISHED',
          category: 'diagnostic',
          actionUrl: '/doctor/appointments',
          vars: {
            ref: existing.reportNumber || existing.id,
            actor: existing.laboratory?.name || 'Verified Lab',
            subject: existing.testName,
          },
        });
      }
      return rep;
    });

    if (!existing.originalPdfPath) {
      try {
        const built = await buildAndStoreLabReportPdf(existing.id);
        res.json({ success: true, report: built.report });
        return;
      } catch {
        // non-fatal
      }
    }

    res.json({ success: true, report: updated });
  } catch (err) {
    sendRouteError(res, err, 'Failed to publish diagnostic report.');
  }
});

// GET /api/v1/labs/reports/:id - Retrieve authorized diagnostic report metadata
router.get('/reports/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const report = await resolveAuthorizedLabReport(req.params.id, req, res);
    if (!report) return;
    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'REPORT_VIEW',
        resource: 'DiagnosticReport',
        resourceId: report.id,
        details: JSON.stringify({ reportNumber: report.reportNumber }),
      },
    });
    res.json({ success: true, report });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve diagnostic report.');
  }
});

// GET /api/v1/labs/reports/:id/pdf - Stream original uploaded PDF or generated multi-page PDF
router.get('/reports/:id/pdf', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const report = await resolveAuthorizedLabReport(req.params.id, req, res);
    if (!report) return;

    const preferOriginal = req.query.mode !== 'generated';
    let buf = preferOriginal && report.originalPdfPath
      ? await loadPrivatePdfBuffer(report.originalPdfPath)
      : await loadPrivatePdfBuffer(report.pdfPath);

    if (!buf) {
      const built = await buildAndStoreLabReportPdf(report.id);
      buf = built.buffer;
    }

    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'REPORT_VIEW_DOWNLOAD',
        resource: 'DiagnosticReport',
        resourceId: report.id,
        details: JSON.stringify({ reportNumber: report.reportNumber, mode: preferOriginal ? 'original_or_stored' : 'generated' }),
      },
    });

    const filename = `${report.reportNumber || report.id}.pdf`;
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', report.mimeType && preferOriginal && report.originalPdfPath ? report.mimeType : 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.send(buf);
  } catch (err) {
    sendRouteError(res, err, 'Failed to stream diagnostic report PDF.');
  }
});

export default router;
