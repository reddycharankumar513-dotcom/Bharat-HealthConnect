import { Router, Response } from 'express';
import { prisma } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const QUEUE_PREFIX: Record<string, string> = {
  OPD: 'OPD',
  LAB: 'LAB',
  PHARMACY: 'PHM',
  REGISTRATION: 'REG',
  BILLING: 'BIL',
  EMERGENCY_TRIAGE: 'EMR'
};

const AVG_SERVICE_MINS: Record<string, number> = {
  OPD: 10,
  LAB: 8,
  PHARMACY: 5,
  REGISTRATION: 4,
  BILLING: 6,
  EMERGENCY_TRIAGE: 2
};

const CLINICAL_TRIAGE_ROLES = [
  'CENTRAL_ADMIN',
  'HOSPITAL_ADMIN',
  'HOSPITAL_RECEPTIONIST',
  'HOSPITAL_STAFF',
  'DOCTOR',
  'NURSE',
  'LAB_ADMIN',
  'LAB_STAFF',
  'PHARMACIST',
  'PHARMACY_ADMIN'
];

// ==========================================
// 1. WAITING AREA DISPLAY BOARD FEED (MASKED PII)
// ==========================================
router.get('/display', async (req, res): Promise<void> => {
  try {
    const hospitalId = (req.query.hospitalId as string) || 'hosp-aims-hyd';
    const queueType = (req.query.queueType as string) || undefined;

    const tokens = await prisma.queueToken.findMany({
      where: {
        hospitalId,
        ...(queueType && queueType !== 'ALL' ? { queueType } : {}),
        status: { in: ['CALLED', 'IN_SERVICE', 'WAITING'] }
      },
      orderBy: [{ createdAt: 'asc' }]
    });

    // Privacy mask patient name on public waiting room screens (first name + masked last)
    const masked = tokens.map(t => ({
      id: t.id,
      tokenNumber: t.tokenNumber,
      queueType: t.queueType,
      department: t.department,
      status: t.status,
      priority: t.priority,
      triageLevel: t.triageLevel,
      counterNumber: t.counterNumber || 'Counter 1',
      estimatedWaitMins: t.estimatedWaitMins,
      displayName: t.patientName.split(' ')[0] + ' ***'
    }));

    res.json({ success: true, tokens: masked });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load waiting area display.' });
  }
});

// ==========================================
// 2. LIST QUEUE TOKENS (AUTHENTICATED)
// ==========================================
router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { hospitalId, queueType, status, department, mineOnly } = req.query;
    const where: any = {
      hospitalId: (hospitalId as string) || req.user?.hospitalId || 'hosp-aims-hyd'
    };

    if (queueType && queueType !== 'ALL') where.queueType = String(queueType);
    if (status && status !== 'ALL') where.status = String(status);
    if (department && department !== 'ALL') where.department = String(department);

    if (req.user?.role === 'PATIENT' || mineOnly === 'true') {
      where.patientId = req.user!.id;
    }

    const tokens = await prisma.queueToken.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }]
    });

    // Sort priority properly so EMERGENCY & URGENT surface first while preserving FIFO inside priority tier
    const priorityRank: Record<string, number> = { EMERGENCY: 0, URGENT: 1, SENIOR_CITIZEN: 2, NORMAL: 3 };
    tokens.sort((a, b) => {
      const rankDiff = (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3);
      if (rankDiff !== 0) return rankDiff;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    res.json({ success: true, tokens });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to fetch queue tokens.' });
  }
});

// ==========================================
// 3. GENERATE SMART QUEUE TOKEN
// ==========================================
router.post('/generate', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const {
      hospitalId = req.user?.hospitalId || 'hosp-aims-hyd',
      queueType = 'OPD',
      department = 'General Medicine',
      patientName,
      patientPhone,
      priority = 'NORMAL',
      triageLevel,
      doctorId,
      counterNumber
    } = req.body;

    const isStaff = CLINICAL_TRIAGE_ROLES.includes(req.user!.role);

    // STRICT SAFETY RULE: Patients CANNOT manipulate emergency priority or emergency triage queues
    if (!isStaff && (priority === 'EMERGENCY' || priority === 'URGENT' || queueType === 'EMERGENCY_TRIAGE' || triageLevel)) {
      res.status(403).json({
        success: false,
        message: 'Emergency triage priority can only be assigned by authorized clinical staff.'
      });
      return;
    }

    const validTypes = Object.keys(QUEUE_PREFIX);
    if (!validTypes.includes(queueType)) {
      res.status(400).json({ success: false, message: `Invalid queue type. Allowed: ${validTypes.join(', ')}` });
      return;
    }

    const prefix = QUEUE_PREFIX[queueType];
    const existingCount = await prisma.queueToken.count({
      where: { hospitalId, queueType }
    });
    const waitingAhead = await prisma.queueToken.count({
      where: { hospitalId, queueType, status: { in: ['WAITING', 'CALLED'] } }
    });

    const tokenNumber = `${prefix}-${String(existingCount + 1).padStart(3, '0')}`;
    const position = priority === 'EMERGENCY' ? 1 : waitingAhead + 1;
    const perPerson = AVG_SERVICE_MINS[queueType] ?? 10;
    const estimatedWaitMins = priority === 'EMERGENCY' ? 0 : waitingAhead * perPerson;

    const token = await prisma.queueToken.create({
      data: {
        hospitalId,
        patientId: req.user!.role === 'PATIENT' ? req.user!.id : req.body.patientId || null,
        patientName: patientName || req.user!.fullName,
        patientPhone: patientPhone || null,
        queueType,
        department,
        doctorId: doctorId || null,
        tokenNumber,
        position,
        priority,
        triageLevel: isStaff ? triageLevel || (priority === 'EMERGENCY' ? 'RED' : null) : null,
        status: 'WAITING',
        estimatedWaitMins,
        counterNumber: counterNumber || `${prefix} Desk 1`
      }
    });

    res.status(201).json({
      success: true,
      message: `Token ${tokenNumber} generated (${queueType}). Estimated wait: ${estimatedWaitMins} mins.`,
      token
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to generate queue token.' });
  }
});

// ==========================================
// 4. CALL TOKEN (STAFF CONTROLLED)
// ==========================================
router.patch('/:id/call', authenticateToken, requireRole(CLINICAL_TRIAGE_ROLES), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { counterNumber } = req.body;

    const existing = await prisma.queueToken.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Queue token not found.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const called = await tx.queueToken.update({
        where: { id },
        data: {
          status: 'CALLED',
          calledBy: req.user!.fullName,
          counterNumber: counterNumber || existing.counterNumber || 'Counter 1',
          calledAt: new Date(),
          estimatedWaitMins: 0,
          position: 0
        }
      });

      // Recalculate remaining waiting queue positions and ETAs
      const remaining = await tx.queueToken.findMany({
        where: { hospitalId: existing.hospitalId, queueType: existing.queueType, status: 'WAITING' },
        orderBy: { createdAt: 'asc' }
      });

      const avg = AVG_SERVICE_MINS[existing.queueType] ?? 10;
      for (let i = 0; i < remaining.length; i++) {
        await tx.queueToken.update({
          where: { id: remaining[i].id },
          data: { position: i + 1, estimatedWaitMins: (i + 1) * avg }
        });
      }

      if (existing.patientId) {
        await tx.notification.create({
          data: {
            userId: existing.patientId,
            title: `Token ${existing.tokenNumber} Called`,
            message: `Please proceed to ${counterNumber || existing.counterNumber || 'Desk 1'} (${existing.department}).`,
            category: 'appointment'
          }
        });
      }

      return called;
    });

    res.json({ success: true, message: `Token ${updated.tokenNumber} called.`, token: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to call queue token.' });
  }
});

// ==========================================
// 5. UPDATE TOKEN STATUS / MISSED-TOKEN REQUEUE
// ==========================================
router.patch('/:id/status', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, priority, triageLevel } = req.body;

    const existing = await prisma.queueToken.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Queue token not found.' });
      return;
    }

    const isStaff = CLINICAL_TRIAGE_ROLES.includes(req.user!.role);

    if (!isStaff) {
      // Patients can only cancel their own waiting token
      if (existing.patientId !== req.user!.id || status !== 'CANCELLED') {
        res.status(403).json({ success: false, message: 'Only clinical staff can advance or modify queue priorities.' });
        return;
      }
    }

    const nextStatus = status === 'REQUEUE' ? 'WAITING' : status;
    const updated = await prisma.queueToken.update({
      where: { id },
      data: {
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(isStaff && priority ? { priority } : {}),
        ...(isStaff && triageLevel ? { triageLevel } : {}),
        ...(nextStatus === 'COMPLETED' ? { completedAt: new Date() } : {})
      }
    });

    res.json({ success: true, token: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update token status.' });
  }
});

// ==========================================
// 6. QUEUE ANALYTICS
// ==========================================
router.get('/analytics', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const hospitalId = (req.query.hospitalId as string) || req.user?.hospitalId || 'hosp-aims-hyd';
    const tokens = await prisma.queueToken.findMany({ where: { hospitalId } });

    const byType: Record<string, { waiting: number; called: number; completed: number; missed: number }> = {};
    for (const type of Object.keys(QUEUE_PREFIX)) {
      byType[type] = { waiting: 0, called: 0, completed: 0, missed: 0 };
    }

    let totalWait = 0;
    let waitingCount = 0;
    tokens.forEach(t => {
      if (!byType[t.queueType]) byType[t.queueType] = { waiting: 0, called: 0, completed: 0, missed: 0 };
      if (t.status === 'WAITING') {
        byType[t.queueType].waiting += 1;
        totalWait += t.estimatedWaitMins;
        waitingCount += 1;
      } else if (t.status === 'CALLED' || t.status === 'IN_SERVICE') {
        byType[t.queueType].called += 1;
      } else if (t.status === 'COMPLETED') {
        byType[t.queueType].completed += 1;
      } else if (t.status === 'MISSED') {
        byType[t.queueType].missed += 1;
      }
    });

    res.json({
      success: true,
      analytics: {
        totalTokens: tokens.length,
        waitingCount,
        avgEstimatedWaitMins: waitingCount > 0 ? Math.round(totalWait / waitingCount) : 0,
        completedCount: tokens.filter(t => t.status === 'COMPLETED').length,
        missedCount: tokens.filter(t => t.status === 'MISSED').length,
        byType
      }
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to compute queue analytics.' });
  }
});

export default router;
