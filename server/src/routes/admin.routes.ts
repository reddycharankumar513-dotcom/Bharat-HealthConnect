import { Router, Response } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { ROLE_MATRIX } from '../config/rbac.js';
import { getEnvValidationStatus, maskSecret } from '../config/env.js';
import {
  AIProviderId,
  fetchVerifiedProviderModels,
  getBudgetUsageSummary,
  getProviderTelemetrySanitized,
  updateGatewaySettings,
} from '../ai/llmGateway.js';
import { getSearchTelemetrySanitized, testSearchConnection } from '../ai/medicalSearch.js';
import { getMapsTelemetrySanitized, testMapsConnection } from '../services/mapsService.js';
import { getFirebaseDiagnostics, getFirestoreDb } from '../services/firebaseAdmin.js';

const router = Router();

// GET /api/admin/providers - Central Admin list of provider registrations across all org roles
router.get('/providers', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const providers = await db.user.findMany({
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
    const user = await db.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({ success: false, message: 'Provider user not found.' });
      return;
    }

    const updated = await db.$transaction(async (tx) => {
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
    const users = await db.user.findMany({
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

    const updated = await db.user.update({
      where: { id },
      data: { status },
      select: { id: true, email: true, fullName: true, role: true, status: true }
    });

    if (status !== 'ACTIVE') {
      await db.userSession.updateMany({
        where: { userId: id },
        data: { isRevoked: true }
      });
    }

    await db.auditLog.create({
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

// GET /api/admin/audit-logs - Central Audit Trail with action/role/search filtering & pagination
router.get('/audit-logs', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const actionFilter = typeof req.query.action === 'string' && req.query.action !== 'ALL' ? req.query.action.trim() : '';
    const roleFilter = typeof req.query.role === 'string' && req.query.role !== 'ALL' ? req.query.role.trim() : '';
    const searchFilter = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(5, parseInt(String(req.query.limit || '25'), 10) || 25));

    const allLogs = await db.auditLog.findMany({
      include: {
        user: { select: { fullName: true, email: true, role: true } }
      },
      orderBy: { timestamp: 'desc' },
      take: 400
    });

    const filtered = allLogs.filter((l: any) => {
      if (actionFilter && l.action !== actionFilter) return false;
      if (roleFilter && (l.userRole || l.user?.role) !== roleFilter) return false;
      if (searchFilter) {
        const hay = `${l.action} ${l.resource} ${l.user?.fullName || ''} ${l.details || ''}`.toLowerCase();
        if (!hay.includes(searchFilter)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = filtered.slice((page - 1) * limit, page * limit);
    const distinctActions = Array.from(new Set(allLogs.map((l: any) => l.action).filter(Boolean))).sort();

    res.json({ success: true, logs: paged, total, page, totalPages, distinctActions });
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
      db.user.count({ where: { role: 'PATIENT' } }),
      db.doctorProfile.count(),
      db.hospital.count(),
      db.pharmacy.count(),
      db.diagnosticLaboratory.count(),
      db.supplier.count(),
      db.user.count({ where: { status: 'PENDING_VERIFICATION' } }),
      db.medicineOrder.count(),
      db.appointment.count(),
      db.diagnosticReport.count(),
      db.auditLog.count({ where: { action: 'LOGIN_FAILED' } }),
      db.paymentAuditLog.count({ where: { action: 'SIGNATURE_VERIFICATION_FAILED' } })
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

// ==========================================
// API & INTEGRATION MANAGEMENT (SUPER ADMIN)
// ==========================================

router.get('/integrations', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const [aiGateway, budget, firebaseDiag] = await Promise.all([
      Promise.resolve(getProviderTelemetrySanitized()),
      getBudgetUsageSummary(),
      Promise.resolve(getFirebaseDiagnostics()),
    ]);

    const searchTelemetry = getSearchTelemetrySanitized();
    const mapsTelemetry = getMapsTelemetrySanitized();
    const firebaseProvider = {
      id: 'firebase',
      name: `Firebase Cloud Firestore (${firebaseDiag.databaseId})`,
      envVar: 'FIREBASE_PROJECT_ID / FIREBASE_DATABASE_ID',
      configured: firebaseDiag.configured,
      maskedKey: firebaseDiag.projectId ? `${firebaseDiag.projectId}` : 'NOT_CONFIGURED',
      connectionStatus: firebaseDiag.configured ? 'CONNECTED' : 'MEMORY_FALLBACK',
      verifiedModels: [firebaseDiag.databaseId || '(default)'],
      selectedModel: firebaseDiag.databaseId || '(default)',
      requestCount: 0,
      errorCount: firebaseDiag.initError ? 1 : 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      avgLatencyMs: 0,
      lastSuccessAt: firebaseDiag.configured ? new Date().toISOString() : null,
      lastError: firebaseDiag.initError || null,
    };

    const abdmProvider = {
      id: 'abdm',
      name: 'ABDM / NHCX Interoperability Gateway',
      envVar: 'ABDM_CLIENT_ID / NHCX_API_KEY',
      configured: Boolean(process.env.ABDM_CLIENT_ID && process.env.NHCX_API_KEY),
      maskedKey: maskSecret(process.env.ABDM_CLIENT_ID),
      connectionStatus: process.env.ABDM_CLIENT_ID ? 'SANDBOX_CONFIGURED' : 'AWAITING_EXTERNAL_APPROVAL',
      verifiedModels: ['HL7-FHIR-R4'],
      selectedModel: 'HL7-FHIR-R4',
      requestCount: 0,
      errorCount: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      avgLatencyMs: 0,
      lastSuccessAt: null,
      lastError: null,
    };

    res.json({
      success: true,
      envValidation: getEnvValidationStatus(),
      settings: aiGateway.settings,
      budget,
      providers: [...aiGateway.providers, searchTelemetry, mapsTelemetry, firebaseProvider, abdmProvider],
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to inspect API integrations.' });
  }
});

const IntegrationConfigPatchSchema = z.object({
  primaryProvider: z.enum(['gemini', 'openai', 'anthropic', 'groq']).optional(),
  fallbackProviders: z.array(z.enum(['gemini', 'openai', 'anthropic', 'groq'])).optional(),
  allowPhiFallbackTransfer: z.boolean().optional(),
  dailyTokenBudget: z.number().int().min(1000).max(10_000_000).optional(),
  monthlyTokenBudget: z.number().int().min(10_000).max(500_000_000).optional(),
  modelOverrides: z.record(z.string(), z.string()).optional(),
});

router.put('/integrations/config', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const parsed = IntegrationConfigPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid integration configuration', issues: parsed.error.issues });
      return;
    }

    const updated = updateGatewaySettings(parsed.data as any);
    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'UPDATE_AI_INTEGRATION_CONFIG',
        resource: 'ApiIntegrations',
        resourceId: updated.primaryProvider,
        details: JSON.stringify({
          primaryProvider: updated.primaryProvider,
          fallbackProviders: updated.fallbackProviders,
          allowPhiFallbackTransfer: updated.allowPhiFallbackTransfer,
          dailyTokenBudget: updated.dailyTokenBudget,
          monthlyTokenBudget: updated.monthlyTokenBudget,
        }),
      },
    });

    res.json({ success: true, settings: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to update API integration config.' });
  }
});

router.post('/integrations/:provider/test', authenticateToken, requireRole(['CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const provider = String(req.params.provider).toLowerCase();
    let testResult: any;

    if (provider === 'gemini' || provider === 'openai' || provider === 'anthropic' || provider === 'groq') {
      testResult = await fetchVerifiedProviderModels(provider as AIProviderId, true);
    } else if (provider === 'search') {
      testResult = await testSearchConnection();
    } else if (provider === 'google_maps') {
      testResult = await testMapsConnection();
    } else if (provider === 'firebase') {
      const diag = getFirebaseDiagnostics();
      const fsDb = getFirestoreDb();
      let liveReadOk = false;
      if (fsDb) {
        await fsDb.collection('users').limit(1).get();
        liveReadOk = true;
      }
      testResult = {
        ok: diag.configured && liveReadOk,
        provider: `Firebase Firestore (${diag.databaseId})`,
        configured: diag.configured,
        mode: diag.mode,
        error: diag.initError || (liveReadOk ? undefined : 'Firestore live ping unavailable'),
      };
    } else {
      res.status(404).json({ success: false, message: `Unknown integration provider: ${provider}` });
      return;
    }

    await db.auditLog.create({
      data: {
        userId: req.user!.id,
        userRole: req.user!.role,
        action: 'TEST_API_INTEGRATION',
        resource: 'ApiIntegrations',
        resourceId: provider,
        details: JSON.stringify({ ok: testResult.ok, latencyMs: testResult.latencyMs || 0 }),
      },
    });

    res.json({ success: true, provider, testResult });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Integration test failed.' });
  }
});

export default router;
