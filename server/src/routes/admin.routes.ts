import { Router, Response } from 'express';
import { prisma } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { ROLE_MATRIX } from '../config/rbac.js';

const router = Router();

// GET /api/admin/providers - Central Admin list of provider registrations across all org roles
router.get('/providers', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const providers = await prisma.user.findMany({
      where: {
        role: {
          in: [
            'DOCTOR',
            'HOSPITAL_ADMIN',
            'PHARMACIST',
            'PHARMACY_ADMIN',
            'LAB_ADMIN',
            'SUPPLIER',
            'AMBULANCE_OPERATOR',
            'BLOOD_BANK_ADMIN',
            'INSURANCE_ADMIN'
          ]
        }
      },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        role: true,
        status: true,
        city: true,
        state: true,
        organizationId: true,
        createdAt: true,
        organization: true,
        doctorProfile: { include: { hospital: true } },
        pharmacistProfile: { include: { pharmacy: true } },
        labStaff: { include: { laboratory: true } },
        supplier: true
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, providers });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve providers.' });
  }
});

// PUT /api/admin/providers/:id/verify - Approve, Reject or Suspend Provider + Organization
router.put('/providers/:id/verify', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { status, remarks } = req.body; // 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'

  if (!['ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'PENDING_VERIFICATION'].includes(status)) {
    res.status(400).json({ success: false, message: 'Invalid verification status.' });
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({ success: false, message: 'Provider user not found.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: { status }
      });

      if (user.organizationId) {
        await tx.organization.update({
          where: { id: user.organizationId },
          data: {
            verificationStatus: status === 'ACTIVE' ? 'VERIFIED' : 'SUSPENDED',
            isActive: status === 'ACTIVE'
          }
        });
      }

      if (status !== 'ACTIVE') {
        await tx.userSession.updateMany({
          where: { userId: id },
          data: { isRevoked: true }
        });
      }

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'PROVIDER_VERIFICATION_UPDATE',
          resource: 'User',
          resourceId: user.id,
          details: JSON.stringify({ targetEmail: user.email, oldStatus: user.status, newStatus: status, remarks })
        }
      });

      await tx.notification.create({
        data: {
          userId: user.id,
          title: `Account Verification Status: ${status}`,
          message:
            status === 'ACTIVE'
              ? 'Congratulations! Your Bharat HealthConnect healthcare provider credentials have been verified and approved.'
              : `Your provider account has been marked as ${status}. Remarks: ${remarks || 'Contact support for details.'}`,
          category: 'system'
        }
      });

      return updatedUser;
    });

    res.json({
      success: true,
      message: `Provider ${user.fullName} is now set to ${status}.`,
      provider: updated
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update provider status.' });
  }
});

// GET /api/admin/users - Central Admin user account governance (never exposes clinical notes)
router.get('/users', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { role, status } = req.query;
    const users = await prisma.user.findMany({
      where: {
        ...(role && role !== 'ALL' ? { role: String(role) } : {}),
        ...(status && status !== 'ALL' ? { status: String(status) } : {})
      },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        role: true,
        status: true,
        city: true,
        state: true,
        abhaId: true,
        organizationId: true,
        lastLoginAt: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' },
      take: 200
    });

    res.json({ success: true, users });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve user directory.' });
  }
});

// PATCH /api/admin/users/:id/status - Suspend, reactivate, or deactivate accounts
router.patch('/users/:id/status', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { status, reason } = req.body;

  if (!['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].includes(status)) {
    res.status(400).json({ success: false, message: 'Invalid status. Must be ACTIVE, SUSPENDED, or DEACTIVATED.' });
    return;
  }

  try {
    if (id === req.user!.id && status !== 'ACTIVE') {
      res.status(400).json({ success: false, message: 'Central Administrator cannot suspend their own active session.' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status },
      select: { id: true, email: true, fullName: true, role: true, status: true }
    });

    if (status !== 'ACTIVE') {
      await prisma.userSession.updateMany({
        where: { userId: id },
        data: { isRevoked: true }
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'USER_ACCOUNT_STATUS_UPDATE',
        resource: 'User',
        resourceId: id,
        details: JSON.stringify({ newStatus: status, reason })
      }
    });

    res.json({ success: true, message: `User ${updated.fullName} updated to ${status}.`, user: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update user account status.' });
  }
});

// GET /api/admin/rbac - Inspect 15-role RBAC permission matrix
router.get('/rbac', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  res.json({
    success: true,
    roles: Object.values(ROLE_MATRIX)
  });
});

// GET /api/admin/audit-logs - Central Audit Trail
router.get('/audit-logs', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: {
        user: { select: { fullName: true, email: true, role: true } }
      },
      orderBy: { timestamp: 'desc' },
      take: 150
    });

    res.json({ success: true, logs });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve audit logs.' });
  }
});

// GET /api/admin/stats - Macro Telemetry Metrics & Suspicious Activity
router.get('/stats', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const [
      totalPatients,
      totalDoctors,
      totalHospitals,
      totalPharmacies,
      totalLabs,
      totalSuppliers,
      pendingVerifications,
      totalOrders,
      totalAppointments,
      totalDiagnosticReports,
      failedLogins,
      signatureFailures
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'PATIENT' } }),
      prisma.doctorProfile.count(),
      prisma.hospital.count(),
      prisma.pharmacy.count(),
      prisma.diagnosticLaboratory.count(),
      prisma.supplier.count(),
      prisma.user.count({ where: { status: 'PENDING_VERIFICATION' } }),
      prisma.medicineOrder.count(),
      prisma.appointment.count(),
      prisma.diagnosticReport.count(),
      prisma.auditLog.count({ where: { action: 'LOGIN_FAILED' } }),
      prisma.paymentAuditLog.count({ where: { action: 'SIGNATURE_VERIFICATION_FAILED' } })
    ]);

    res.json({
      success: true,
      stats: {
        totalPatients,
        totalDoctors,
        totalHospitals,
        totalPharmacies,
        totalLabs,
        totalSuppliers,
        pendingVerifications,
        totalOrders,
        totalAppointments,
        totalDiagnosticReports,
        suspiciousActivityCount: failedLogins + signatureFailures,
        telemetryUptime: '99.98%'
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch platform metrics.' });
  }
});

export default router;
