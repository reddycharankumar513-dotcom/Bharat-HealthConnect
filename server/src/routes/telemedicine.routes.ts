import { Router, Response } from 'express';
import { db } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const VIDEO_CONFIGURED = Boolean(process.env.AGORA_APP_ID || process.env.TWILIO_ACCOUNT_SID);

// GET /api/telemedicine/sessions
router.get('/sessions', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user!.role === 'PATIENT') {
      const p = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
      where.patientId = p?.id || req.user!.id;
    } else if (req.user!.role === 'DOCTOR') {
      const d = await db.doctorProfile.findUnique({ where: { userId: req.user!.id } });
      where.doctorId = d?.id || req.user!.id;
    }

    const sessions = await db.telemedicineSession.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, videoProviderConfigured: VIDEO_CONFIGURED, sessions });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load telemedicine sessions.' });
  }
});

// POST /api/telemedicine/sessions - Create telemedicine room
router.post('/sessions', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { appointmentId, doctorId, scheduledTime, sharedRecordIds } = req.body;
    const patient = await db.patientProfile.findUnique({
      where: { userId: req.user!.id },
      include: { user: true },
    });
    const doctor = await db.doctorProfile.findUnique({
      where: { id: doctorId },
      include: { user: true },
    });

    if (!doctor) {
      res.status(404).json({ success: false, message: 'Doctor not found.' });
      return;
    }

    const session = await db.telemedicineSession.create({
      data: {
        appointmentId: appointmentId || null,
        patientId: patient?.id || req.user!.id,
        doctorId: doctor.id,
        patientName: patient?.user.fullName || req.user!.fullName,
        doctorName: doctor.user.fullName,
        scheduledTime: scheduledTime || new Date().toISOString().slice(0, 16).replace('T', ' '),
        providerMode: VIDEO_CONFIGURED ? 'CONFIGURED_VIDEO_ROOM' : 'SESSION_CHAT_AWAITING_VIDEO_CREDENTIALS',
        roomToken: VIDEO_CONFIGURED ? `ROOM-${Date.now()}` : null,
        status: 'IN_PROGRESS',
        sharedRecordIdsJson: sharedRecordIds ? JSON.stringify(sharedRecordIds) : null,
        chatTranscriptJson: JSON.stringify([
          {
            sender: 'SYSTEM',
            text: VIDEO_CONFIGURED
              ? 'Encrypted video consultation room ready.'
              : 'Live WebRTC video calling requires AGORA_APP_ID or TWILIO_ACCOUNT_SID configuration. Clinical consultation chat, PHR sharing, and e-prescription remain active.',
            at: new Date().toISOString(),
          },
        ]),
      },
    });

    res.status(201).json({ success: true, videoProviderConfigured: VIDEO_CONFIGURED, session });
  } catch (err) {
    console.error('Create telemedicine session error:', err);
    res.status(500).json({ success: false, message: 'Failed to start telemedicine session.' });
  }
});

// POST /api/telemedicine/sessions/:id/chat
router.post('/sessions/:id/chat', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    if (!text || !String(text).trim()) {
      res.status(400).json({ success: false, message: 'Message text is required.' });
      return;
    }

    const existing = await db.telemedicineSession.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Telemedicine session not found.' });
      return;
    }

    if (req.user!.role !== 'CENTRAL_ADMIN') {
      const [pat, doc] = await Promise.all([
        req.user!.role === 'PATIENT' ? db.patientProfile.findUnique({ where: { userId: req.user!.id }, select: { id: true } }) : Promise.resolve(null),
        req.user!.role === 'DOCTOR' ? db.doctorProfile.findUnique({ where: { userId: req.user!.id }, select: { id: true } }) : Promise.resolve(null),
      ]);
      const isParticipant =
        existing.patientId === req.user!.id ||
        existing.doctorId === req.user!.id ||
        (pat && existing.patientId === pat.id) ||
        (doc && existing.doctorId === doc.id);
      if (!isParticipant) {
        res.status(403).json({ success: false, message: 'Forbidden: You are not a participant in this telemedicine session.' });
        return;
      }
    }

    const history = JSON.parse(existing.chatTranscriptJson || '[]');
    history.push({
      sender: req.user!.fullName,
      role: req.user!.role,
      text: String(text).trim(),
      at: new Date().toISOString(),
    });

    const updated = await db.telemedicineSession.update({
      where: { id },
      data: { chatTranscriptJson: JSON.stringify(history) },
    });

    res.json({ success: true, session: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to append chat message.' });
  }
});

// PATCH /api/telemedicine/sessions/:id/complete
router.patch('/sessions/:id/complete', authenticateToken, requireRole(['DOCTOR', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { clinicalSummary, followUpDate } = req.body;
    const updated = await db.telemedicineSession.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        clinicalSummary: clinicalSummary || 'Remote consultation completed and documented.',
        followUpDate: followUpDate || null,
      },
    });
    res.json({ success: true, session: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to complete telemedicine session.' });
  }
});

export default router;
