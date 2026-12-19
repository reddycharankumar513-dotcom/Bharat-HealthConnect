import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// GET /api/supplier/orders - List purchase orders assigned to suppliers
router.get('/orders', authenticateToken, requireRole(['SUPPLIER', 'PHARMACY_ADMIN', 'PHARMACIST', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user?.role === 'SUPPLIER' && req.user.supplierId) {
      where.supplierId = req.user.supplierId;
    } else if (['PHARMACIST', 'PHARMACY_ADMIN'].includes(req.user?.role || '') && req.user?.pharmacyId) {
      where.pharmacyId = req.user.pharmacyId;
    }

    const orders = await db.purchaseOrder.findMany({
      where,
      include: {
        medicine: true,
        pharmacy: true,
        supplier: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json({ success: true, orders });
  } catch (error) {
    sendRouteError(res, error, 'Failed to retrieve supplier purchase orders.');
  }
});

// GET /api/supplier/catalog - Wholesale product catalog from Firestore
router.get('/catalog', authenticateToken, requireRole(['SUPPLIER', 'PHARMACY_ADMIN', 'PHARMACIST', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user?.role === 'SUPPLIER' && req.user.supplierId) {
      where.supplierId = req.user.supplierId;
    }
    const products = await db.supplierProduct.findMany({
      where,
      include: {
        supplier: { select: { id: true, name: true, city: true, leadTimeDays: true } },
        medicine: { select: { id: true, name: true, genericName: true, category: true, dosageForm: true } },
      },
      take: 120,
    });
    res.json({ success: true, products });
  } catch (error) {
    sendRouteError(res, error, 'Failed to retrieve supplier catalog.');
  }
});

// GET /api/supplier/shipments - Dispatch and shipment history
router.get('/shipments', authenticateToken, requireRole(['SUPPLIER', 'PHARMACY_ADMIN', 'PHARMACIST', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user?.role === 'SUPPLIER' && req.user.supplierId) {
      where.supplierId = req.user.supplierId;
    } else if (['PHARMACIST', 'PHARMACY_ADMIN'].includes(req.user?.role || '') && req.user?.pharmacyId) {
      where.pharmacyId = req.user.pharmacyId;
    }
    const shipments = await db.shipmentRecord.findMany({
      where,
      include: {
        purchaseOrder: { select: { id: true, poNumber: true, quantity: true, totalAmount: true, status: true } },
        pharmacy: { select: { id: true, name: true, city: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, shipments });
  } catch (error) {
    sendRouteError(res, error, 'Failed to retrieve shipments.');
  }
});

// GET /api/supplier/analytics - Live supplier revenue & fulfillment metrics
router.get('/analytics', authenticateToken, requireRole(['SUPPLIER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user?.role === 'SUPPLIER' && req.user.supplierId) {
      where.supplierId = req.user.supplierId;
    }
    const [orders, shipments, catalogCount] = await Promise.all([
      db.purchaseOrder.findMany({ where, select: { id: true, status: true, totalAmount: true, quantity: true } }),
      db.shipmentRecord.findMany({ where, select: { id: true, status: true } }),
      db.supplierProduct.count({ where }),
    ]);

    const totalRevenue = orders
      .filter((o: any) => o.status !== 'CANCELLED')
      .reduce((sum: number, o: any) => sum + Number(o.totalAmount || 0), 0);
    const fulfilledCount = orders.filter((o: any) => o.status === 'RECEIVED' || o.status === 'DISPATCHED').length;

    res.json({
      success: true,
      analytics: {
        totalOrders: orders.length,
        pendingOrders: orders.filter((o: any) => o.status === 'PENDING_APPROVAL').length,
        dispatchedShipments: shipments.length,
        deliveredShipments: shipments.filter((s: any) => s.status === 'DELIVERED').length,
        fulfilledCount,
        totalRevenue: Number(totalRevenue.toFixed(2)),
        catalogCount,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'Failed to compute supplier analytics.');
  }
});

// POST /api/supplier/orders/:id/dispatch - Create shipment record & dispatch PO atomically
router.post('/orders/:id/dispatch', authenticateToken, requireRole(['SUPPLIER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const carrierName = String(req.body?.carrierName || 'ColdChain MedExpress (Demo)').trim();
    const order = await db.purchaseOrder.findUnique({ where: { id }, include: { pharmacy: true, medicine: true } });
    if (!order) {
      res.status(404).json({ success: false, message: 'Purchase order not found.' });
      return;
    }
    if (order.status === 'CANCELLED' || order.status === 'RECEIVED') {
      res.status(409).json({ success: false, message: `Purchase order ${order.poNumber} in status ${order.status} cannot be dispatched.` });
      return;
    }

    const shipmentNumber = `SHP-${Date.now().toString().slice(-6)}`;
    const trackingCode = `TRK-${Date.now().toString().slice(-5)}`;

    const outcome = await db.$transaction(async (tx) => {
      const updatedOrder = await tx.purchaseOrder.update({
        where: { id: order.id },
        data: { status: 'DISPATCHED' },
      });
      const shipment = await tx.shipmentRecord.create({
        data: {
          shipmentNumber,
          purchaseOrderId: order.id,
          supplierId: order.supplierId,
          pharmacyId: order.pharmacyId,
          carrierName,
          trackingCode,
          status: 'IN_TRANSIT',
          dispatchedAt: new Date(),
          expectedDeliveryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'SUPPLIER_PO_DISPATCHED',
          resource: 'PurchaseOrder',
          resourceId: order.id,
          details: JSON.stringify({ poNumber: order.poNumber, shipmentNumber, trackingCode }),
        },
      });
      return { updatedOrder, shipment };
    });

    res.status(201).json({
      success: true,
      message: `Dispatched PO ${order.poNumber} (${shipmentNumber}).`,
      order: outcome.updatedOrder,
      shipment: outcome.shipment,
    });
  } catch (error) {
    sendRouteError(res, error, 'Failed to dispatch purchase order.');
  }
});

// PUT /api/supplier/orders/:id/status - Update supplier dispatch status
router.put('/orders/:id/status', authenticateToken, requireRole(['SUPPLIER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { status, notes } = req.body;
  const allowed = ['APPROVED', 'PACKED', 'DISPATCHED', 'IN_TRANSIT', 'CANCELLED', 'REJECTED'];
  if (!allowed.includes(status)) {
    res.status(400).json({ success: false, message: `Invalid supplier order status. Allowed: ${allowed.join(', ')}` });
    return;
  }

  try {
    const order = await db.purchaseOrder.findUnique({
      where: { id },
      include: { pharmacy: true, medicine: true },
    });

    if (!order) {
      res.status(404).json({ success: false, message: 'Order not found.' });
      return;
    }

    const updated = await db.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id },
        data: {
          status,
          ...(notes ? { notes } : {}),
        },
      });

      if (status === 'DISPATCHED' || status === 'IN_TRANSIT') {
        const existingShip = await tx.shipmentRecord.findFirst({ where: { purchaseOrderId: id } });
        if (!existingShip) {
          await tx.shipmentRecord.create({
            data: {
              shipmentNumber: `SHP-${Date.now().toString().slice(-6)}`,
              purchaseOrderId: id,
              supplierId: order.supplierId,
              pharmacyId: order.pharmacyId,
              carrierName: 'ColdChain MedExpress (Demo)',
              trackingCode: `TRK-${Date.now().toString().slice(-5)}`,
              status: 'IN_TRANSIT',
              dispatchedAt: new Date(),
              expectedDeliveryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'SUPPLIER_ORDER_STATUS_UPDATE',
          resource: 'PurchaseOrder',
          resourceId: id,
          details: JSON.stringify({ poNumber: order.poNumber, status }),
        },
      });
      return next;
    });

    res.json({
      success: true,
      message: `Purchase Order ${order.poNumber} status updated to ${status}.`,
      order: updated,
    });
  } catch (error) {
    sendRouteError(res, error, 'Failed to update order status.');
  }
});

export default router;
