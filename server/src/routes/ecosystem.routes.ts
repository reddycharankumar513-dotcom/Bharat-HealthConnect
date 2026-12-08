import { Router, Response } from 'express';
import { prisma } from '../db.js';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth.js';

// 1. Home Healthcare Router
export const homeCareRouter = Router();

homeCareRouter.get('/offerings', async (_req, res): Promise<void> => {
  const offerings = await prisma.homeServiceOffering.findMany({ where: { available: true } });
  res.json({ success: true, offerings });
});

homeCareRouter.get('/bookings', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const bookings = await prisma.homeServiceBooking.findMany({
    where: req.user!.role === 'CENTRAL_ADMIN' ? {} : { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, bookings });
});

homeCareRouter.post('/bookings', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { offeringId, scheduledDate, scheduledTime, address } = req.body;
    const offering = await prisma.homeServiceOffering.findUnique({ where: { id: offeringId } });
    if (!offering) {
      res.status(404).json({ success: false, message: 'Home healthcare offering not found.' });
      return;
    }
    const patient = await prisma.patientProfile.findUnique({ where: { userId: req.user!.id } });
    const bookingRef = `HOME-${Date.now().toString().slice(-6)}`;

    const result = await prisma.$transaction(async (tx) => {
      let invoiceId: string | null = null;
      if (patient) {
        const invCount = await tx.invoice.count();
        const inv = await tx.invoice.create({
          data: {
            invoiceNumber: `INV-HC-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`,
            patientId: patient.id,
            category: 'HOME_CARE',
            subTotal: offering.pricePerVisitINR,
            totalAmount: offering.pricePerVisitINR,
            outstandingBalance: offering.pricePerVisitINR,
            status: 'PENDING',
            notes: `Home Care: ${offering.title} (${bookingRef})`,
            items: {
              create: [{ serviceCategory: 'HOME_CARE_VISIT', description: offering.title, quantity: 1, unitPrice: offering.pricePerVisitINR, totalPrice: offering.pricePerVisitINR, taxRate: 0 }],
            },
          },
        });
        invoiceId = inv.id;
      }

      const booking = await tx.homeServiceBooking.create({
        data: {
          bookingRef,
          userId: req.user!.id,
          patientId: patient?.id || null,
          offeringId: offering.id,
          offeringTitle: offering.title,
          scheduledDate,
          scheduledTime,
          address,
          totalAmount: offering.pricePerVisitINR,
          invoiceId,
          status: 'BOOKED',
        },
      });
      return booking;
    });

    res.status(201).json({ success: true, booking: result });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create home care booking.' });
  }
});

// 2. Medical Equipment Rentals Router
export const rentalsRouter = Router();

const EQUIPMENT_CATALOG = [
  { name: '5L Oxygen Concentrator (Portable/Home)', category: 'OXYGEN_CONCENTRATOR', dailyRateINR: 450, depositINR: 3500 },
  { name: 'Motorized ICU Recliner Hospital Bed', category: 'HOSPITAL_BED', dailyRateINR: 600, depositINR: 5000 },
  { name: 'Folding Lightweight Steel Wheelchair', category: 'WHEELCHAIR', dailyRateINR: 150, depositINR: 1200 },
  { name: 'Auto-CPAP Sleep Apnea Device', category: 'CPAP', dailyRateINR: 550, depositINR: 4000 },
  { name: '5-Para Multipara Patient Monitor', category: 'MONITOR', dailyRateINR: 750, depositINR: 6000 },
];

rentalsRouter.get('/catalog', (_req, res) => {
  res.json({ success: true, catalog: EQUIPMENT_CATALOG });
});

rentalsRouter.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const rentals = await prisma.equipmentRental.findMany({
    where: req.user!.role === 'CENTRAL_ADMIN' ? {} : { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, rentals });
});

rentalsRouter.post('/', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { equipmentName, category, dailyRateINR, depositINR, daysRequested, deliveryAddress } = req.body;
    const days = Math.max(1, parseInt(String(daysRequested || 7), 10));
    const totalAmount = Math.round(Number(dailyRateINR) * days * 100) / 100;
    const patient = await prisma.patientProfile.findUnique({ where: { userId: req.user!.id } });
    const rentalRef = `RNT-${Date.now().toString().slice(-6)}`;

    const rental = await prisma.$transaction(async (tx) => {
      let invoiceId: string | null = null;
      if (patient) {
        const invCount = await tx.invoice.count();
        const inv = await tx.invoice.create({
          data: {
            invoiceNumber: `INV-RNT-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`,
            patientId: patient.id,
            category: 'EQUIPMENT_RENTAL',
            subTotal: totalAmount,
            totalAmount,
            outstandingBalance: totalAmount,
            status: 'PENDING',
            notes: `Equipment Rental: ${equipmentName} (${days} days)`,
            items: {
              create: [{ serviceCategory: 'EQUIPMENT_RENTAL', description: `${equipmentName} × ${days} days`, quantity: days, unitPrice: Number(dailyRateINR), totalPrice: totalAmount, taxRate: 0 }],
            },
          },
        });
        invoiceId = inv.id;
      }

      return tx.equipmentRental.create({
        data: {
          rentalRef,
          userId: req.user!.id,
          patientId: patient?.id || null,
          equipmentName,
          category,
          dailyRateINR: Number(dailyRateINR),
          depositINR: Number(depositINR || 0),
          daysRequested: days,
          totalAmount,
          deliveryAddress,
          invoiceId,
          status: 'REQUESTED',
        },
      });
    });

    res.status(201).json({ success: true, rental });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to request equipment rental.' });
  }
});

// 3. Vaccination Router
export const vaccinationsRouter = Router();

vaccinationsRouter.get('/centers', async (_req, res): Promise<void> => {
  const [centers, schedules] = await Promise.all([
    prisma.vaccinationCenter.findMany(),
    prisma.vaccinationSchedule.findMany(),
  ]);
  res.json({ success: true, centers, schedules });
});

vaccinationsRouter.get('/records', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const records = await prisma.vaccinationRecord.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, records });
});

vaccinationsRouter.post('/book', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { recipientName, vaccineName, doseNumber, centerName, vaccinatedDate } = req.body;
    const patient = await prisma.patientProfile.findUnique({ where: { userId: req.user!.id } });
    const certificateRef = `VAC-BHC-${Date.now().toString().slice(-6)}`;
    const record = await prisma.vaccinationRecord.create({
      data: {
        certificateRef,
        userId: req.user!.id,
        patientId: patient?.id || null,
        recipientName: recipientName || req.user!.fullName,
        vaccineName,
        doseNumber: doseNumber || 'Dose 1',
        centerName: centerName || 'Primary Health Immunization Center',
        vaccinatedDate: vaccinatedDate || new Date().toISOString().split('T')[0],
        nextDueDate: new Date(Date.now() + 28 * 86400_000).toISOString().split('T')[0],
        status: 'SCHEDULED',
      },
    });
    res.status(201).json({ success: true, record });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to schedule vaccination.' });
  }
});

// 4. Family Health & Caregiver Router
export const familyRouter = Router();

familyRouter.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const [members, caregivers] = await Promise.all([
    prisma.familyMember.findMany({ where: { primaryUserId: req.user!.id }, orderBy: { createdAt: 'asc' } }),
    prisma.caregiverPermission.findMany({ where: { primaryUserId: req.user!.id }, orderBy: { createdAt: 'desc' } }),
  ]);
  res.json({ success: true, members, caregivers });
});

familyRouter.post('/members', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { fullName, relationship, ageYears, bloodGroup, abhaId, chronicConditions } = req.body;
    const member = await prisma.familyMember.create({
      data: {
        primaryUserId: req.user!.id,
        fullName,
        relationship,
        ageYears: parseInt(String(ageYears || 30), 10),
        bloodGroup: bloodGroup || null,
        abhaId: abhaId || null,
        chronicConditions: chronicConditions || null,
      },
    });
    res.status(201).json({ success: true, member });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add family member.' });
  }
});

familyRouter.post('/caregivers', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { caregiverEmail, caregiverName, accessScope } = req.body;
    const caregiver = await prisma.caregiverPermission.create({
      data: {
        primaryUserId: req.user!.id,
        caregiverEmail,
        caregiverName,
        accessScope: accessScope || 'VIEW_RECORDS',
        status: 'ACTIVE',
      },
    });
    res.status(201).json({ success: true, caregiver });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add caregiver consent.' });
  }
});

familyRouter.patch('/caregivers/:id/revoke', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  await prisma.caregiverPermission.updateMany({
    where: { id: req.params.id, primaryUserId: req.user!.id },
    data: { status: 'REVOKED' },
  });
  res.json({ success: true, message: 'Caregiver delegation revoked.' });
});
