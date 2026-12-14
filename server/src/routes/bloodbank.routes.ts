import { Router, Response } from 'express';
import { db } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// GET /api/blood-bank/inventory - Public availability lookup across verified blood banks
router.get('/inventory', async (req, res): Promise<void> => {
  try {
    const { bloodGroup, component, city } = req.query;
    const items = await db.bloodInventory.findMany({
      where: {
        ...(bloodGroup && bloodGroup !== 'ALL' ? { bloodGroup: String(bloodGroup) } : {}),
        ...(component && component !== 'ALL' ? { component: String(component) } : {}),
        ...(city ? { bloodBank: { city: String(city) } } : {}),
      },
      include: { bloodBank: true },
      orderBy: [{ unitsAvailable: 'desc' }],
    });

    const today = new Date().toISOString().split('T')[0];
    const in14Days = new Date(Date.now() + 14 * 86400_000).toISOString().split('T')[0];
    const enriched = items.map((it) => ({
      ...it,
      expiringSoon: it.expiryDate <= in14Days && it.expiryDate >= today,
    }));

    const bloodBanks = await db.bloodBank.findMany();
    res.json({ success: true, inventory: enriched, bloodBanks });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load blood bank inventory.' });
  }
});

// PATCH /api/blood-bank/inventory/:id - Blood Bank stock adjustment
router.patch('/inventory/:id', authenticateToken, requireRole(['BLOOD_BANK_ADMIN', 'CENTRAL_ADMIN']), async (req, res): Promise<void> => {
  try {
    const { id } = req.params;
    const { unitsAvailable, expiryDate } = req.body;
    const updated = await db.bloodInventory.update({
      where: { id },
      data: {
        unitsAvailable: Math.max(0, parseInt(String(unitsAvailable), 10)),
        ...(expiryDate ? { expiryDate } : {}),
      },
    });
    res.json({ success: true, item: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update blood unit count.' });
  }
});

// GET /api/blood-bank/donors - Strictly anonymized donor directory (DPDP privacy protection)
router.get('/donors', authenticateToken, requireRole(['BLOOD_BANK_ADMIN', 'CENTRAL_ADMIN']), async (_req, res): Promise<void> => {
  try {
    const donors = await db.bloodDonor.findMany({
      select: {
        id: true,
        anonymizedDonorCode: true,
        bloodGroup: true,
        city: true,
        eligible: true,
        lastDonationDate: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, donors });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load anonymized donor roster.' });
  }
});

// POST /api/blood-bank/donations - Register eligible voluntary donor appointment
router.post('/donations', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { bloodBankId, bloodGroup, component, scheduledDate, ageYears, weightKg } = req.body;
    const age = Number(ageYears ?? 28);
    const weight = Number(weightKg ?? 65);

    if (age < 18 || age > 65 || weight < 50) {
      res.status(400).json({
        success: false,
        message: 'Donor safety eligibility check failed: age must be 18-65 years and weight >= 50 kg per NBTC guidelines.',
      });
      return;
    }

    const donorCode = `DNR-${Math.floor(100000 + Math.random() * 900000)}`;
    const donation = await db.bloodDonation.create({
      data: {
        bloodBankId,
        donorCode,
        bloodGroup,
        component: component || 'WHOLE_BLOOD',
        units: 1,
        scheduledDate: scheduledDate || new Date().toISOString().split('T')[0],
        status: 'SCHEDULED',
      },
    });

    res.status(201).json({ success: true, message: `Donation scheduled under anonymized code ${donorCode}.`, donation });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to schedule blood donation.' });
  }
});

// GET /api/blood-bank/requests
router.get('/requests', authenticateToken, requireRole(['BLOOD_BANK_ADMIN', 'HOSPITAL_ADMIN', 'DOCTOR', 'CENTRAL_ADMIN']), async (_req, res): Promise<void> => {
  try {
    const requests = await db.bloodRequest.findMany({
      include: { bloodBank: { select: { name: true, city: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, requests });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to load blood requests.' });
  }
});

// POST /api/blood-bank/requests - Hospital / Doctor Emergency Blood Request
router.post('/requests', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { bloodBankId, requesterName, hospitalName, patientCondition, bloodGroup, component, unitsRequested, urgency } = req.body;
    const requestRef = `BLD-REQ-${Date.now().toString().slice(-6)}`;
    const created = await db.bloodRequest.create({
      data: {
        requestRef,
        bloodBankId,
        requesterName,
        hospitalName,
        patientCondition: patientCondition || 'Clinical Transfusion Requirement',
        bloodGroup,
        component: component || 'PRBC',
        unitsRequested: Math.max(1, parseInt(String(unitsRequested || 1), 10)),
        urgency: urgency || 'EMERGENCY',
        status: 'PENDING',
      },
    });
    res.status(201).json({ success: true, request: created });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create blood request.' });
  }
});

// PATCH /api/blood-bank/requests/:id/status - Atomic unit deduction when ISSUED
router.patch('/requests/:id/status', authenticateToken, requireRole(['BLOOD_BANK_ADMIN', 'CENTRAL_ADMIN']), async (req, res): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const request = await db.bloodRequest.findUnique({ where: { id } });
    if (!request) {
      res.status(404).json({ success: false, message: 'Blood request not found.' });
      return;
    }

    const updated = await db.$transaction(async (tx) => {
      if (status === 'ISSUED' && request.status !== 'ISSUED') {
        const inv = await tx.bloodInventory.findUnique({
          where: {
            bloodBankId_bloodGroup_component: {
              bloodBankId: request.bloodBankId,
              bloodGroup: request.bloodGroup,
              component: request.component,
            },
          },
        });
        if (!inv || inv.unitsAvailable < request.unitsRequested) {
          throw new Error(`Insufficient ${request.bloodGroup} ${request.component} units available.`);
        }
        await tx.bloodInventory.update({
          where: { id: inv.id },
          data: { unitsAvailable: inv.unitsAvailable - request.unitsRequested },
        });
      }
      return tx.bloodRequest.update({ where: { id }, data: { status } });
    });

    res.json({ success: true, request: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to issue blood units.' });
  }
});

export default router;
