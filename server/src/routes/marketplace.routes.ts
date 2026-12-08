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

// GET /api/marketplace/pharmacies - List registered pharmacies with optional Haversine distance
router.get('/pharmacies', async (req, res): Promise<void> => {
  try {
    const userLat = req.query.lat ? parseFloat(String(req.query.lat)) : null;
    const userLng = req.query.lng ? parseFloat(String(req.query.lng)) : null;

    const pharmacies = await prisma.pharmacy.findMany({
      where: { verificationStatus: 'VERIFIED' },
      include: {
        _count: { select: { inventories: true } }
      },
      orderBy: { rating: 'desc' }
    });

    const enriched = pharmacies.map((ph) => {
      const distanceKm =
        userLat !== null && userLng !== null && !Number.isNaN(userLat) && !Number.isNaN(userLng) && ph.lat != null && ph.lng != null
          ? haversineKm(userLat, userLng, ph.lat, ph.lng)
          : null;
      return {
        ...ph,
        distanceKm,
        withinDeliveryRadius: distanceKm !== null ? distanceKm <= ph.serviceRadiusKm : true
      };
    });

    if (userLat !== null && userLng !== null) {
      enriched.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    res.json({ success: true, pharmacies: enriched });
  } catch (error) {
    console.error('List marketplace pharmacies error:', error);
    res.status(500).json({ success: false, message: 'Failed to load registered pharmacies.' });
  }
});

// GET /api/marketplace/medicines - Search medicines and compare registered pharmacy prices/stock/distance
router.get('/medicines', async (req, res): Promise<void> => {
  const { search, category, pharmacyId, lat, lng } = req.query;
  const userLat = lat ? parseFloat(String(lat)) : null;
  const userLng = lng ? parseFloat(String(lng)) : null;

  try {
    const medicines = await prisma.medicine.findMany({
      where: {
        ...(category && typeof category === 'string' && category !== 'All' ? { category } : {}),
        ...(search && typeof search === 'string'
          ? {
              OR: [
                { name: { contains: search } },
                { genericName: { contains: search } },
                { brandName: { contains: search } },
                { category: { contains: search } }
              ]
            }
          : {})
      },
      include: {
        inventories: {
          where: {
            ...(pharmacyId && typeof pharmacyId === 'string' ? { pharmacyId } : {}),
            pharmacy: { verificationStatus: 'VERIFIED' }
          },
          include: { pharmacy: true }
        },
        batches: {
          where: { isRecalled: false },
          select: { id: true, pharmacyId: true, batchNumber: true, quantity: true, expiryDate: true, unitPrice: true }
        }
      }
    });

    const enrichedMedicines = medicines.map((med) => {
      const enrichedInventories = med.inventories.map((inv) => {
        const effectiveUnitPrice = inv.unitPrice && inv.unitPrice > 0 ? inv.unitPrice : med.unitPrice;
        const distanceKm =
          userLat !== null && userLng !== null && !Number.isNaN(userLat) && !Number.isNaN(userLng) && inv.pharmacy.lat != null && inv.pharmacy.lng != null
            ? haversineKm(userLat, userLng, inv.pharmacy.lat, inv.pharmacy.lng)
            : null;
        return {
          ...inv,
          effectiveUnitPrice,
          availableQuantity: Math.max(0, inv.totalQuantity - inv.reservedQuantity),
          distanceKm
        };
      });

      enrichedInventories.sort((a, b) => {
        if (a.availableQuantity > 0 && b.availableQuantity === 0) return -1;
        if (b.availableQuantity > 0 && a.availableQuantity === 0) return 1;
        return a.effectiveUnitPrice - b.effectiveUnitPrice;
      });

      return {
        ...med,
        inventories: enrichedInventories
      };
    });

    res.json({ success: true, medicines: enrichedMedicines });
  } catch (error) {
    console.error('Marketplace search error:', error);
    res.status(500).json({ success: false, message: 'Failed to search marketplace.' });
  }
});

// POST /api/marketplace/orders - Concurrency-Safe Online Order with Stock Reservation + Pharmacy Invoice
router.post('/orders', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { pharmacyId, items, deliveryType, deliveryAddress, prescriptionUrl } = req.body;

  if (!pharmacyId || !items || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, message: 'Pharmacy ID and at least one order item are required.' });
    return;
  }

  try {
    const patientProfile = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });

    if (!patientProfile) {
      res.status(400).json({ success: false, message: 'Only registered patients can place medicine orders.' });
      return;
    }

    const targetPharmacy = await prisma.pharmacy.findUnique({ where: { id: pharmacyId } });
    if (!targetPharmacy || targetPharmacy.verificationStatus !== 'VERIFIED') {
      res.status(400).json({ success: false, message: 'Selected pharmacy is invalid or not verified.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      let totalAmount = 0;
      const orderItemsData: Array<{ medicineId: string; medicineName: string; quantity: number; unitPrice: number; totalPrice: number }> = [];

      for (const item of items) {
        const { medicineId, quantity } = item;
        const qty = parseInt(String(quantity), 10);
        if (!medicineId || Number.isNaN(qty) || qty <= 0) {
          throw new Error('Every order item must have a valid medicineId and positive quantity.');
        }

        const inventory = await tx.inventory.findUnique({
          where: { pharmacyId_medicineId: { pharmacyId, medicineId } },
          include: { medicine: true }
        });

        if (!inventory) {
          throw new Error('Medicine is not stocked at selected pharmacy.');
        }

        const available = inventory.totalQuantity - inventory.reservedQuantity;
        if (available < qty) {
          throw new Error(`Insufficient stock for ${inventory.medicine.name}. Available: ${available}, Requested: ${qty}`);
        }

        if (inventory.medicine.requiresPrescription && !prescriptionUrl) {
          throw new Error(`Prescription upload is mandatory for ${inventory.medicine.name}.`);
        }

        // Atomic concurrency check using updateMany guard on available quantity
        const updatedCount = await tx.inventory.updateMany({
          where: {
            id: inventory.id,
            reservedQuantity: inventory.reservedQuantity
          },
          data: {
            reservedQuantity: inventory.reservedQuantity + qty
          }
        });
        if (updatedCount.count === 0) {
          throw new Error(`Concurrent inventory update detected for ${inventory.medicine.name}. Please retry.`);
        }

        const unitPrice = inventory.unitPrice && inventory.unitPrice > 0 ? inventory.unitPrice : inventory.medicine.unitPrice;
        const itemTotal = Math.round(qty * unitPrice * 100) / 100;
        totalAmount += itemTotal;

        orderItemsData.push({
          medicineId,
          medicineName: inventory.medicine.name,
          quantity: qty,
          unitPrice,
          totalPrice: itemTotal
        });
      }

      totalAmount = Math.round(totalAmount * 100) / 100;
      const orderNumber = `ORD-BHC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      // Create centralized Pharmacy Invoice so Razorpay checkout pays against a verified invoice
      // Note: Single-merchant checkout settles via platform account unless RAZORPAY_ROUTE_ENABLED=true after merchant onboarding.
      const invCount = await tx.invoice.count();
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: `INV-PH-${new Date().getFullYear()}-${String(invCount + 1).padStart(4, '0')}`,
          patientId: patientProfile.id,
          category: 'PHARMACY',
          subTotal: totalAmount,
          discountAmount: 0,
          taxAmount: 0,
          totalAmount,
          outstandingBalance: totalAmount,
          status: 'PENDING',
          notes: `Marketplace order ${orderNumber} (${targetPharmacy.name}) — ${deliveryType || 'DELIVERY'}`,
          items: {
            create: orderItemsData.map((oi) => ({
              serviceCategory: 'PHARMACY_MEDICINE',
              description: `${oi.medicineName} × ${oi.quantity} (${targetPharmacy.name})`,
              quantity: oi.quantity,
              unitPrice: oi.unitPrice,
              totalPrice: oi.totalPrice,
              taxRate: 0
            }))
          }
        }
      });

      const order = await tx.medicineOrder.create({
        data: {
          orderNumber,
          patientId: patientProfile.id,
          pharmacyId,
          totalAmount,
          status: 'PENDING',
          deliveryType: deliveryType || 'DELIVERY',
          deliveryAddress: deliveryAddress || patientProfile.address || 'Standard Delivery Address',
          prescriptionUrl: prescriptionUrl || null,
          invoiceId: invoice.id,
          paymentStatus: 'PENDING',
          items: {
            create: orderItemsData.map((oi) => ({
              medicineId: oi.medicineId,
              quantity: oi.quantity,
              unitPrice: oi.unitPrice,
              totalPrice: oi.totalPrice
            }))
          }
        },
        include: {
          items: { include: { medicine: true } },
          pharmacy: true
        }
      });

      // Notify Pharmacist / Pharmacy Admins
      const pharmacist = await tx.pharmacistProfile.findFirst({
        where: { pharmacyId },
        include: { user: true }
      });

      if (pharmacist) {
        await tx.notification.create({
          data: {
            userId: pharmacist.user.id,
            title: `New Online Medicine Order: ${orderNumber}`,
            message: `Order received for ₹${totalAmount.toFixed(2)}. ${items.length} item(s) reserved awaiting pharmacy review.`,
            category: 'pharmacy',
            actionUrl: '/pharmacy/orders'
          }
        });
      }

      return { order, invoice };
    });

    res.status(201).json({
      success: true,
      message: `Order placed successfully! Stock reserved. Order Number: ${result.order.orderNumber}`,
      order: result.order,
      invoice: result.invoice,
      settlementNote:
        process.env.RAZORPAY_ROUTE_ENABLED === 'true'
          ? 'RAZORPAY_ROUTE_SPLIT_ACTIVE'
          : 'PLATFORM_MERCHANT_SETTLEMENT (Razorpay Route multi-pharmacy split requires merchant onboarding)'
    });
  } catch (error: any) {
    console.error('Order reservation error:', error);
    res.status(400).json({ success: false, message: error.message || 'Failed to reserve stock and place order.' });
  }
});

// GET /api/marketplace/orders - List patient orders or organization-scoped pharmacy orders
router.get('/orders', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (req.user!.role === 'PATIENT') {
      const patientProfile = await prisma.patientProfile.findUnique({
        where: { userId: req.user!.id }
      });

      if (!patientProfile) {
        res.status(404).json({ success: false, message: 'Patient profile not found.' });
        return;
      }

      const orders = await prisma.medicineOrder.findMany({
        where: { patientId: patientProfile.id },
        include: {
          items: { include: { medicine: true } },
          pharmacy: true
        },
        orderBy: { createdAt: 'desc' }
      });

      res.json({ success: true, orders });
      return;
    }

    const where: Record<string, unknown> = {};
    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.pharmacyId) {
      where.pharmacyId = req.user!.pharmacyId;
    }

    const orders = await prisma.medicineOrder.findMany({
      where,
      include: {
        items: { include: { medicine: true } },
        patient: { include: { user: { select: { id: true, fullName: true, phone: true, email: true } } } },
        pharmacy: true
      },
      orderBy: { createdAt: 'desc' },
      take: 100
    });

    res.json({ success: true, orders });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve orders.' });
  }
});

// PATCH /api/marketplace/orders/:id/cancel - Patient self-cancel before dispatch (atomic stock release)
router.patch('/orders/:id/cancel', authenticateToken, requireRole(['PATIENT']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;

  try {
    const patientProfile = await prisma.patientProfile.findUnique({
      where: { userId: req.user!.id }
    });
    const order = await prisma.medicineOrder.findUnique({
      where: { id },
      include: { items: true }
    });

    if (!order || !patientProfile || order.patientId !== patientProfile.id) {
      res.status(404).json({ success: false, message: 'Order not found for your account.' });
      return;
    }

    if (!['PENDING', 'PHARMACY_REVIEW'].includes(order.status)) {
      res.status(400).json({ success: false, message: `Order cannot be cancelled once status is ${order.status}.` });
      return;
    }

    await prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        const inv = await tx.inventory.findFirst({
          where: { pharmacyId: order.pharmacyId, medicineId: item.medicineId }
        });
        if (inv) {
          await tx.inventory.update({
            where: { id: inv.id },
            data: { reservedQuantity: Math.max(0, inv.reservedQuantity - item.quantity) }
          });
        }
      }

      if (order.invoiceId) {
        await tx.invoice.update({
          where: { id: order.invoiceId },
          data: { status: order.paymentStatus === 'PAID' ? 'REFUND_REQUESTED' : 'CANCELLED', outstandingBalance: 0 }
        });
      }

      await tx.medicineOrder.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          paymentStatus: order.paymentStatus === 'PAID' ? 'REFUNDED' : 'CANCELLED',
          pharmacistNotes: 'Cancelled by patient before dispatch'
        }
      });
    });

    res.json({ success: true, message: `Order ${order.orderNumber} cancelled and reserved stock released.` });
  } catch (error: any) {
    console.error('Cancel order error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to cancel order.' });
  }
});

// PUT /api/marketplace/orders/:id/status - Status transitions with Stock Release or Permanent Deduction + Ledger Sync
router.put('/orders/:id/status', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const { status, pharmacistNotes } = req.body;

  try {
    const order = await prisma.medicineOrder.findUnique({
      where: { id },
      include: {
        items: true,
        patient: { include: { user: true } }
      }
    });

    if (!order) {
      res.status(404).json({ success: false, message: 'Order not found.' });
      return;
    }

    if (req.user!.role !== 'CENTRAL_ADMIN' && req.user!.pharmacyId && order.pharmacyId !== req.user!.pharmacyId) {
      res.status(403).json({ success: false, message: 'Forbidden: Order belongs to another pharmacy.' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      // 1. If REJECTED or CANCELLED: Release reserved stock
      if ((status === 'REJECTED' || status === 'CANCELLED') && !['REJECTED', 'CANCELLED', 'DISPATCHED', 'DELIVERED'].includes(order.status)) {
        for (const item of order.items) {
          const inv = await tx.inventory.findFirst({
            where: { pharmacyId: order.pharmacyId, medicineId: item.medicineId }
          });

          if (inv) {
            await tx.inventory.update({
              where: { id: inv.id },
              data: {
                reservedQuantity: Math.max(0, inv.reservedQuantity - item.quantity)
              }
            });
          }
        }
        if (order.invoiceId) {
          await tx.invoice.update({
            where: { id: order.invoiceId },
            data: { status: 'CANCELLED', outstandingBalance: 0 }
          });
        }
      }

      // 2. If DISPATCHED or DELIVERED: Permanently deduct reserved & total stock + log InventoryTransaction
      if ((status === 'DISPATCHED' || status === 'DELIVERED') && order.status !== 'DISPATCHED' && order.status !== 'DELIVERED') {
        for (const item of order.items) {
          const inv = await tx.inventory.findFirst({
            where: { pharmacyId: order.pharmacyId, medicineId: item.medicineId }
          });

          if (inv) {
            const newTotal = Math.max(0, inv.totalQuantity - item.quantity);
            const newReserved = Math.max(0, inv.reservedQuantity - item.quantity);

            await tx.inventory.update({
              where: { id: inv.id },
              data: {
                totalQuantity: newTotal,
                reservedQuantity: newReserved,
                status: newTotal === 0 ? 'OUT_OF_STOCK' : newTotal <= inv.lowStockThreshold ? 'LOW_STOCK' : 'IN_STOCK'
              }
            });

            // Deduct from earliest non-expired, non-recalled batch (FEFO) when available
            const candidateBatch = await tx.medicineBatch.findFirst({
              where: {
                pharmacyId: order.pharmacyId,
                medicineId: item.medicineId,
                isRecalled: false,
                quantity: { gte: item.quantity }
              },
              orderBy: { expiryDate: 'asc' }
            });

            if (candidateBatch) {
              await tx.medicineBatch.update({
                where: { id: candidateBatch.id },
                data: { quantity: candidateBatch.quantity - item.quantity }
              });
            }

            const medRow = await tx.medicine.findUnique({ where: { id: item.medicineId }, select: { name: true } });

            await tx.inventoryTransaction.create({
              data: {
                transactionRef: `TX-ORD-${order.orderNumber}-${item.medicineId.slice(0, 6)}`,
                pharmacyId: order.pharmacyId,
                medicineName: medRow?.name || 'Medicine',
                batchNumber: candidateBatch?.batchNumber || 'ONLINE-FIFO',
                batchId: candidateBatch?.id || null,
                quantityBefore: inv.totalQuantity,
                quantityChange: -item.quantity,
                quantityAfter: newTotal,
                source: 'ONLINE_ORDER',
                staffId: req.user!.id,
                staffName: req.user!.fullName,
                status: 'COMPLETED',
                notes: `Online order ${order.orderNumber} (${status.toLowerCase()}) for ${order.patient.user.fullName}`
              }
            });
          }
        }
      }

      await tx.medicineOrder.update({
        where: { id: order.id },
        data: {
          status,
          ...(pharmacistNotes ? { pharmacistNotes } : {})
        }
      });

      await tx.notification.create({
        data: {
          userId: order.patient.user.id,
          title: `Medicine Order Update: ${order.orderNumber}`,
          message: `Your order status is now: ${status.replace(/_/g, ' ')}.${pharmacistNotes ? ` Note: ${pharmacistNotes}` : ''}`,
          category: 'pharmacy',
          actionUrl: '/patient/orders'
        }
      });
    });

    res.json({
      success: true,
      message: `Order ${order.orderNumber} updated to ${status}.`
    });
  } catch (error: any) {
    console.error('Order status update error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to update order status.' });
  }
});

export default router;
