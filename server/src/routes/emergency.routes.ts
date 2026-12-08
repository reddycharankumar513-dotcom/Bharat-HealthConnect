import { Router, Response } from 'express';
import { prisma } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
};

// GET /api/emergency/nearby - Public nearest 24x7 emergency hospitals + available ambulances
router.get('/nearby', async (req, res): Promise<void> => {
  try {
    const lat = req.query.lat ? parseFloat(String(req.query.lat)) : 17.4156;
    const lng = req.query.lng ? parseFloat(String(req.query.lng)) : 78.4347;

    const [hospitals, ambulances] = await Promise.all([
      prisma.hospital.findMany({ where: { emergencyAvailable: true } }),
      prisma.ambulance.findMany({ where: { status: 'AVAILABLE' } }),
    ]);

    const sortedHospitals = hospitals
      .map((h) => ({
        ...h,
        distanceKm: h.lat != null && h.lng != null ? haversineKm(lat, lng, h.lat, h.lng) : null,
      }))
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

    const sortedAmbulances = ambulances
      .map((a) => ({
        ...a,
        distanceKm: haversineKm(lat, lng, a.lat, a.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({ success: true, hospitals: sortedHospitals, availableAmbulances: sortedAmbulances });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to retrieve nearby emergency resources.' });
  }
});

// POST /api/emergency/sos - ZERO payment or login block SOS Dispatch!
router.post('/sos', async (req, res): Promise<void> => {
  try {
    const { callerName, callerPhone, pickupAddress, lat, lng, severity, notes } = req.body;
    if (!callerPhone || !pickupAddress) {
      res.status(400).json({ success: false, message: 'Caller phone and pickup address are required.' });
      return;
    }

    const userLat = lat ? parseFloat(String(lat)) : 17.4156;
    const userLng = lng ? parseFloat(String(lng)) : 78.4347;

    const result = await prisma.$transaction(async (tx) => {
      const available = await tx.ambulance.findMany({ where: { status: 'AVAILABLE' } });
      let chosen = available[0] || null;
      if (available.length > 1) {
        available.sort((a, b) => haversineKm(userLat, userLng, a.lat, a.lng) - haversineKm(userLat, userLng, b.lat, b.lng));
        chosen = available[0];
      }

      if (chosen) {
        await tx.ambulance.update({ where: { id: chosen.id }, data: { status: 'EN_ROUTE' } });
      }

      const sosRef = `SOS-108-${Date.now().toString().slice(-6)}`;
      const reqRecord = await tx.emergencyRequest.create({
        data: {
          sosRef,
          callerName: callerName || 'Emergency Citizen',
          callerPhone,
          pickupAddress,
          lat: userLat,
          lng: userLng,
          severity: severity || 'CRITICAL',
          notes: notes || 'Rapid SOS Emergency Dispatch (No payment gate)',
          ambulanceId: chosen?.id || null,
          hospitalId: chosen?.hospitalId || null,
          status: chosen ? 'DISPATCHED' : 'EN_ROUTE',
          paymentBlocked: false,
        },
        include: { ambulance: true },
      });

      return reqRecord;
    });

    res.status(201).json({
      success: true,
      message: result.ambulance
        ? `Ambulance ${result.ambulance.vehicleNumber} (${result.ambulance.vehicleType}) dispatched immediately! Ref: ${result.sosRef}`
        : `Emergency SOS ${result.sosRef} logged with 108/112 priority queue. Zero payment gate enforced.`,
      request: result,
    });
  } catch (err) {
    console.error('Emergency SOS dispatch error:', err);
    res.status(500).json({ success: false, message: 'Failed to dispatch emergency SOS.' });
  }
});

// Authenticated Ambulance Operator Fleet & Dispatch Management
router.get('/ambulances', authenticateToken, requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']), async (_req, res): Promise<void> => {
  const ambulances = await prisma.ambulance.findMany({ orderBy: { vehicleNumber: 'asc' } });
  const requests = await prisma.emergencyRequest.findMany({
    include: { ambulance: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ success: true, ambulances, requests });
});

router.patch('/ambulances/:id/status', authenticateToken, requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']), async (req, res): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, lat, lng } = req.body;
    const updated = await prisma.ambulance.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(lat != null ? { lat: Number(lat) } : {}),
        ...(lng != null ? { lng: Number(lng) } : {}),
      },
    });
    res.json({ success: true, ambulance: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update ambulance status.' });
  }
});

router.patch('/requests/:id/status', authenticateToken, requireRole(['AMBULANCE_OPERATOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']), async (req, res): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const existing = await prisma.emergencyRequest.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'SOS request not found.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const reqUpd = await tx.emergencyRequest.update({ where: { id }, data: { status } });
      if (status === 'COMPLETED' && existing.ambulanceId) {
        await tx.ambulance.update({ where: { id: existing.ambulanceId }, data: { status: 'AVAILABLE' } });
      }
      return reqUpd;
    });
    res.json({ success: true, request: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update SOS request status.' });
  }
});

export default router;
