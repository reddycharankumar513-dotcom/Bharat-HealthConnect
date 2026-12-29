import { Router, Response } from 'express';
import { db, sendRouteError } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import {
  findIdempotencyRecordInTx,
  generateNextUniqueIdInTx,
  saveIdempotencyRecordInTx,
} from '../services/uniqueIdService.js';
import { createMultilingualNotificationInTx } from '../services/notificationService.js';

const router = Router();

// GET /api/pharmacy/inventory - Paginated inventory with parallel batch/pharmacy join (avoids N+1 Firestore scans)
router.get('/inventory', async (req, res): Promise<void> => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));

    const [allMedicines, allInventories, allBatches, allPharmacies] = await Promise.all([
      db.medicine.findMany({ orderBy: { name: 'asc' } }),
      db.inventory.findMany(),
      db.medicineBatch.findMany({ orderBy: { expiryDate: 'asc' } }),
      db.pharmacy.findMany(),
    ]);

    const pharmacyById = new Map(allPharmacies.map((p: any) => [p.id, p]));
    const invByMed = new Map<string, any[]>();
    for (const inv of allInventories) {
      const enriched = { ...inv, pharmacy: pharmacyById.get(inv.pharmacyId) || null };
      const list = invByMed.get(inv.medicineId) || [];
      list.push(enriched);
      invByMed.set(inv.medicineId, list);
    }

    const batchByMed = new Map<string, any[]>();
    for (const b of allBatches) {
      const list = batchByMed.get(b.medicineId) || [];
      list.push(b);
      batchByMed.set(b.medicineId, list);
    }

    const total = allMedicines.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = allMedicines.slice((page - 1) * limit, page * limit).map((m: any) => ({
      ...m,
      inventories: invByMed.get(m.id) || [],
      batches: batchByMed.get(m.id) || [],
    }));

    res.json({ success: true, medicines: paged, total, page, totalPages });
  } catch (error) {
    sendRouteError(res, error, 'Failed to fetch inventory.');
  }
});

// GET /api/pharmacy/qr/lookup - Scan QR Code or manual barcode lookup
router.get('/qr/lookup', async (req, res): Promise<void> => {
  const { code } = req.query;

  if (!code || typeof code !== 'string') {
    res.status(400).json({ success: false, message: 'Valid QR code or barcode identifier is required.' });
    return;
  }

  const cleanCode = code.trim();

  try {
    // 1. First search by exact QR code value
    let batch = await db.medicineBatch.findUnique({
      where: { qrCodeValue: cleanCode },
      include: {
        medicine: true,
        pharmacy: true
      }
    });

    // 2. Fallback to SKU or Batch Number search
    if (!batch) {
      batch = await db.medicineBatch.findFirst({
        where: {
          OR: [
            { batchNumber: cleanCode },
            { sku: cleanCode }
          ]
        },
        include: {
          medicine: true,
          pharmacy: true
        }
      });
    }

    if (!batch) {
      res.status(404).json({
        success: false,
        message: `No medicine batch found matching code "${cleanCode}". Please verify code or enter manually.`
      });
      return;
    }

    // Check expiry
    const today = new Date().toISOString().split('T')[0];
    const isExpired = batch.expiryDate < today;

    res.json({
      success: true,
      data: {
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        qrCodeValue: batch.qrCodeValue,
        sku: batch.sku,
        medicineId: batch.medicine.id,
        name: batch.medicine.name,
        genericName: batch.medicine.genericName,
        category: batch.medicine.category,
        dosageForm: batch.medicine.dosageForm,
        requiresPrescription: batch.medicine.requiresPrescription,
        unitPrice: batch.unitPrice,
        availableQuantity: batch.quantity,
        expiryDate: batch.expiryDate,
        isExpired,
        isRecalled: batch.isRecalled,
        pharmacyName: batch.pharmacy.name
      }
    });
  } catch (error) {
    console.error('QR lookup error:', error);
    res.status(500).json({ success: false, message: 'Failed to process QR code lookup.' });
  }
});

// POST /api/pharmacy/sale - Concurrency-Safe QR Medicine Sale & Stock Deduction
router.post('/sale', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'HOSPITAL_STAFF', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { batchId, quantitySold, paymentMode, customerName, customerPhone, prescriptionVerified } = req.body;

  if (!batchId || !quantitySold || quantitySold <= 0) {
    res.status(400).json({ success: false, message: 'Valid batch ID and positive sale quantity are required.' });
    return;
  }

  const pharmacistId = req.user!.id;
  const qty = parseInt(quantitySold, 10);

  try {
    // Run atomic concurrency-safe transaction
    const result = await db.$transaction(async (tx) => {
      // 1. Fetch batch with lock/fresh state
      const batch = await tx.medicineBatch.findUnique({
        where: { id: batchId },
        include: {
          medicine: true,
          pharmacy: true,
          inventory: true
        }
      });

      if (!batch) {
        throw new Error('Batch not found.');
      }

      if (batch.isRecalled) {
        throw new Error(`Batch ${batch.batchNumber} has been recalled by manufacturer. Dispensing is strictly prohibited.`);
      }

      const today = new Date().toISOString().split('T')[0];
      if (batch.expiryDate < today) {
        throw new Error(`Batch ${batch.batchNumber} expired on ${batch.expiryDate}. Dispensing expired medication is blocked.`);
      }

      if (batch.medicine.requiresPrescription && !prescriptionVerified) {
        throw new Error(`${batch.medicine.name} is a Schedule H/X prescription medicine. Pharmacist prescription verification is required.`);
      }

      if (batch.quantity < qty) {
        throw new Error(`Insufficient stock. Requested: ${qty}, Available in Batch: ${batch.quantity}`);
      }

      const qtyBefore = batch.quantity;
      const qtyAfter = qtyBefore - qty;
      const totalAmount = qty * batch.unitPrice;

      // 2. Deduct from batch
      const updatedBatch = await tx.medicineBatch.update({
        where: { id: batch.id },
        data: { quantity: qtyAfter }
      });

      // 3. Update inventory total quantity
      let isLowStock = false;
      if (batch.inventoryId) {
        const inv = await tx.inventory.findUnique({ where: { id: batch.inventoryId } });
        if (inv) {
          const newTotal = Math.max(0, inv.totalQuantity - qty);
          isLowStock = newTotal <= inv.lowStockThreshold;

          await tx.inventory.update({
            where: { id: inv.id },
            data: {
              totalQuantity: newTotal,
              status: newTotal === 0 ? 'OUT_OF_STOCK' : (isLowStock ? 'LOW_STOCK' : 'IN_STOCK')
            }
          });
        }
      }

      // 4. Create unique sale record
      const saleRef = `SALE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const sale = await tx.sale.create({
        data: {
          saleRef,
          pharmacyId: batch.pharmacyId,
          batchId: batch.id,
          pharmacistId,
          quantitySold: qty,
          unitPrice: batch.unitPrice,
          totalAmount,
          paymentMode: paymentMode || 'UPI',
          customerName: customerName || 'Walk-in Patient',
          customerPhone: customerPhone || ''
        }
      });

      // 5. Record in Inventory Transaction Ledger
      const txRef = `TX-QR-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      await tx.inventoryTransaction.create({
        data: {
          transactionRef: txRef,
          pharmacyId: batch.pharmacyId,
          medicineName: batch.medicine.name,
          batchNumber: batch.batchNumber,
          batchId: batch.id,
          quantityBefore: qtyBefore,
          quantityChange: -qty,
          quantityAfter: qtyAfter,
          source: 'QR_SALE',
          staffId: pharmacistId,
          staffName: req.user!.fullName,
          status: 'COMPLETED',
          notes: `QR Sale Ref: ${saleRef} to ${customerName || 'Walk-in Customer'}`
        }
      });

      // 6. Trigger low-stock alert if threshold reached
      if (isLowStock) {
        await tx.notification.create({
          data: {
            userId: pharmacistId,
            targetRole: 'PHARMACIST',
            title: `Low Stock Alert: ${batch.medicine.name}`,
            message: `Available stock for ${batch.medicine.name} has dropped below threshold. Batch ${batch.batchNumber} remaining: ${qtyAfter} units. Suggested reorder: ${batch.medicine.suggestedReorderQty} units.`,
            category: 'pharmacy',
            actionUrl: '/pharmacy/inventory'
          }
        });
      }

      return {
        sale,
        updatedBatch,
        isLowStock,
        medicineName: batch.medicine.name,
        suggestedReorderQty: batch.medicine.suggestedReorderQty
      };
    });

    res.json({
      success: true,
      message: `Sale confirmed successfully. Deducted ${quantitySold} units from batch ${result.updatedBatch.batchNumber}.`,
      data: {
        saleRef: result.sale.saleRef,
        totalAmount: result.sale.totalAmount,
        remainingStock: result.updatedBatch.quantity,
        isLowStock: result.isLowStock,
        suggestedReorderQty: result.suggestedReorderQty
      }
    });
  } catch (error: any) {
    console.error('Sale deduction error:', error);
    res.status(400).json({ success: false, message: error.message || 'Failed to process sale and stock deduction.' });
  }
});

// GET /api/pharmacy/transactions - Searchable transaction history ledger
router.get(
  '/transactions',
  authenticateToken,
  requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { searchTerm, source } = req.query;

  try {
    const transactions = await db.inventoryTransaction.findMany({
      where: {
        ...(source && typeof source === 'string' && source !== 'All' ? { source } : {}),
        ...(searchTerm && typeof searchTerm === 'string' ? {
          OR: [
            { medicineName: { contains: searchTerm } },
            { batchNumber: { contains: searchTerm } },
            { transactionRef: { contains: searchTerm } }
          ]
        } : {})
      },
      orderBy: { timestamp: 'desc' },
      take: 50
    });

    res.json({ success: true, transactions });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve transaction records.' });
  }
});

// POST /api/pharmacy/purchase-orders - Create purchase reorder request for medical supplier
router.post('/purchase-orders', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { medicineId, quantity, supplierId, notes } = req.body;

  if (!medicineId || !quantity || quantity <= 0) {
    res.status(400).json({ success: false, message: 'Medicine and valid reorder quantity are required.' });
    return;
  }

  try {
    const medicine = await db.medicine.findUnique({ where: { id: medicineId } });
    if (!medicine) {
      res.status(404).json({ success: false, message: 'Medicine not found.' });
      return;
    }

    const defaultSupplier = supplierId 
      ? await db.supplier.findUnique({ where: { id: supplierId } })
      : await db.supplier.findFirst();

    if (!defaultSupplier) {
      res.status(400).json({ success: false, message: 'No registered medical supplier found.' });
      return;
    }

    const pharmacy = req.user?.pharmacyId
      ? await db.pharmacy.findUnique({ where: { id: req.user.pharmacyId } })
      : await db.pharmacy.findFirst();
    if (!pharmacy) {
      res.status(400).json({ success: false, message: 'No registered pharmacy found.' });
      return;
    }

    const poNumber = `PO-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const totalAmount = quantity * (medicine.unitPrice * 0.78); // Wholesale discount

    const po = await db.purchaseOrder.create({
      data: {
        poNumber,
        pharmacyId: pharmacy.id,
        supplierId: defaultSupplier.id,
        medicineId: medicine.id,
        quantity: parseInt(quantity, 10),
        unitPrice: medicine.unitPrice * 0.78,
        totalAmount,
        status: 'PENDING_APPROVAL',
        estimatedDelivery: '2-3 Business Days',
        approvedBy: req.user!.fullName,
        notes: notes || 'Automated replenishment order triggered by low-stock threshold'
      },
      include: {
        medicine: true,
        supplier: true
      }
    });

    res.status(201).json({
      success: true,
      message: `Purchase order ${poNumber} created and routed to ${defaultSupplier.name}.`,
      order: po
    });
  } catch (error) {
    console.error('PO creation error:', error);
    res.status(500).json({ success: false, message: 'Failed to create purchase order.' });
  }
});

// PUT /api/pharmacy/purchase-orders/:id/receive - Simulated Goods-Received Confirmation & Stock Restocking
router.put('/purchase-orders/:id/receive', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;

  try {
    const po = await db.purchaseOrder.findUnique({
      where: { id },
      include: { medicine: true, pharmacy: true }
    });

    if (!po) {
      res.status(404).json({ success: false, message: 'Purchase order not found.' });
      return;
    }

    if (req.user?.role !== 'CENTRAL_ADMIN' && req.user?.pharmacyId && po.pharmacyId !== req.user.pharmacyId) {
      res.status(403).json({ success: false, message: 'Forbidden: Purchase order belongs to a different pharmacy.' });
      return;
    }

    if (po.status === 'RECEIVED') {
      res.status(409).json({ success: false, code: 'ALREADY_RECEIVED', message: 'Duplicate shipment receipt blocked: Goods have already been received and stock updated.' });
      return;
    }

    // Atomic restock transaction
    const receivedBatchNum = `REC-B${Date.now().toString().slice(-4)}`;
    const qrCode = `BHC-QR-${po.medicine.name.slice(0, 3).toUpperCase()}-${receivedBatchNum}`;

    await db.$transaction(async (tx) => {
      // 1. Mark PO received
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: 'RECEIVED',
          receivedAt: new Date(),
          receivedBatchNumber: receivedBatchNum,
          receivedExpiryDate: '2028-06-30'
        }
      });

      // 2. Create new batch
      const newBatch = await tx.medicineBatch.create({
        data: {
          pharmacyId: po.pharmacyId,
          medicineId: po.medicineId,
          batchNumber: receivedBatchNum,
          qrCodeValue: qrCode,
          sku: `SKU-${receivedBatchNum}`,
          quantity: po.quantity,
          unitPrice: po.medicine.unitPrice,
          expiryDate: '2028-06-30',
          supplierId: po.supplierId
        }
      });

      // 3. Update inventory total quantity
      const inv = await tx.inventory.findFirst({
        where: { pharmacyId: po.pharmacyId, medicineId: po.medicineId }
      });

      if (inv) {
        await tx.inventory.update({
          where: { id: inv.id },
          data: {
            totalQuantity: inv.totalQuantity + po.quantity,
            status: 'IN_STOCK'
          }
        });
      }

      // 4. Record in Transaction Ledger + mark Shipment Delivered
      await tx.shipmentRecord.updateMany({
        where: { purchaseOrderId: po.id },
        data: { status: 'DELIVERED' },
      });

      await tx.inventoryTransaction.create({
        data: {
          transactionRef: `TX-REC-${Date.now()}`,
          pharmacyId: po.pharmacyId,
          medicineName: po.medicine.name,
          batchNumber: receivedBatchNum,
          batchId: newBatch.id,
          quantityBefore: inv ? inv.totalQuantity : 0,
          quantityChange: po.quantity,
          quantityAfter: (inv ? inv.totalQuantity : 0) + po.quantity,
          source: 'SUPPLIER_RECEIPT',
          staffId: req.user!.id,
          staffName: req.user!.fullName,
          status: 'COMPLETED',
          notes: `Goods received for PO ${po.poNumber}`
        }
      });
    });

    res.json({
      success: true,
      message: `Stock successfully updated with ${po.quantity} units under batch ${receivedBatchNum}. Generated QR: ${qrCode}`
    });
  } catch (error) {
    console.error('Goods receipt error:', error);
    res.status(500).json({ success: false, message: 'Failed to process goods received.' });
  }
});

// List Purchase Orders for authenticated pharmacy (or all for CENTRAL_ADMIN)
router.get('/purchase-orders', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'SUPPLIER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user?.role !== 'CENTRAL_ADMIN') {
      if (req.user?.pharmacyId) where.pharmacyId = req.user.pharmacyId;
      if (req.user?.supplierId) where.supplierId = req.user.supplierId;
    }
    const orders = await db.purchaseOrder.findMany({
      where,
      include: {
        pharmacy: { select: { id: true, name: true, city: true } },
        supplier: { select: { id: true, name: true, city: true } },
        medicine: { select: { id: true, name: true, genericName: true, strength: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ purchaseOrders: orders });
  } catch (err) {
    console.error('Get purchase orders error:', err);
    res.status(500).json({ error: 'Failed to fetch purchase orders' });
  }
});

// Upload prescription metadata / file reference validation
router.post('/batches/qr-generate', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'SUPPLIER', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { batchId, batchNumber, medicineId, pharmacyId, expiryDate } = req.body;
    const effectivePharmacyId = req.user?.pharmacyId || pharmacyId;
    const qrPayload = JSON.stringify({
      type: 'BHC_MED_BATCH',
      batchId: batchId || undefined,
      batchNumber,
      medicineId,
      pharmacyId: effectivePharmacyId,
      expiryDate,
    });
    res.json({ qrCodeData: qrPayload });
  } catch (err) {
    console.error('QR generate error:', err);
    res.status(500).json({ error: 'Failed to generate QR payload' });
  }
});

// GET /api/pharmacy/prescriptions - Doctor-signed electronic prescriptions awaiting or completed verification (supports Rx ID & QR token lookup)
router.get('/prescriptions', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'DOCTOR', 'PATIENT', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { rxNumber, search, token } = req.query;
    const where: Record<string, unknown> = {};
    if (req.user!.role === 'PATIENT') {
      const p = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
      if (!p) { res.json({ success: true, prescriptions: [] }); return; }
      where.patientId = p.id;
    } else if (req.user!.role === 'DOCTOR') {
      const d = await db.doctorProfile.findUnique({ where: { userId: req.user!.id } });
      if (!d) { res.json({ success: true, prescriptions: [] }); return; }
      where.doctorId = d.id;
    }
    const prescriptions = await db.prescription.findMany({
      where,
      include: {
        items: true,
        dispensings: true,
        patient: { include: { user: { select: { id: true, fullName: true, phone: true, abhaId: true } } } },
        doctor: { include: { user: { select: { fullName: true } }, hospital: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 60
    });

    const rawToken = String(token || '').trim();
    const extractedToken = rawToken.includes('/verify/') ? rawToken.split('/verify/').pop()?.split('?')[0] || rawToken : rawToken;
    const needle = String(rxNumber || search || '').trim().toLowerCase();

    const filtered = prescriptions.filter((rx: any) => {
      if (extractedToken) {
        return (
          String(rx.verificationToken || '').toLowerCase() === extractedToken.toLowerCase() ||
          String(rx.prescriptionNumber || '').toLowerCase() === extractedToken.toLowerCase()
        );
      }
      if (needle) {
        return (
          String(rx.prescriptionNumber || '').toLowerCase().includes(needle) ||
          String(rx.patient?.user?.fullName || '').toLowerCase().includes(needle) ||
          String(rx.patient?.patientCode || '').toLowerCase().includes(needle)
        );
      }
      return true;
    });

    res.json({ success: true, prescriptions: filtered });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve prescriptions for pharmacy review.');
  }
});

// GET /api/pharmacy/dispensings - Dispensing history and receipts
router.get('/dispensings', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'DOCTOR', 'PATIENT', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const where: Record<string, unknown> = {};
    if (req.user!.role === 'PATIENT') {
      const p = await db.patientProfile.findUnique({ where: { userId: req.user!.id } });
      if (!p) { res.json({ success: true, dispensings: [] }); return; }
      where.patientId = p.id;
    } else if (req.user!.pharmacyId && req.user!.role !== 'CENTRAL_ADMIN' && req.user!.role !== 'DOCTOR') {
      where.pharmacyId = req.user!.pharmacyId;
    }
    const dispensings = await db.dispensingRecord.findMany({
      where,
      include: {
        prescription: { select: { prescriptionNumber: true, status: true } },
        pharmacy: { select: { name: true, city: true } },
        patient: { include: { user: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    res.json({ success: true, dispensings });
  } catch (err) {
    sendRouteError(res, err, 'Failed to retrieve dispensing history.');
  }
});

// POST /api/pharmacy/prescriptions/:id/dispense - Atomic Rx verification, expiry check, partial/full FEFO stock deduction & double-dispense prevention
router.post('/prescriptions/:id/dispense', authenticateToken, requireRole(['PHARMACIST', 'PHARMACY_ADMIN', 'CENTRAL_ADMIN']), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { id } = req.params;
  const requestedQtyPerItem = Math.max(1, parseInt(String(req.body?.quantityPerItem || 1), 10) || 1);
  const isPartialFlag = req.body?.partial === true;
  const partialItemsReq: Array<{ medicineName: string; quantity: number }> | null = Array.isArray(req.body?.items)
    ? req.body.items
    : null;
  const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotencyKey || null;

  try {
    const today = new Date().toISOString().split('T')[0];

    const outcome = await db.$transaction(async (tx) => {
      const priorIdem = await findIdempotencyRecordInTx(tx, 'RX_DISPENSE', idempotencyKey);
      if (priorIdem?.responseJson) {
        return JSON.parse(priorIdem.responseJson);
      }

      const rx = await tx.prescription.findFirst({
        where: { OR: [{ id }, { prescriptionNumber: id }] },
        include: {
          items: true,
          patient: { include: { user: true } },
          doctor: { include: { user: true } }
        }
      });

      if (!rx) {
        throw Object.assign(new Error('Electronic prescription not found.'), { statusCode: 404 });
      }
      if (rx.status === 'DISPENSED' || rx.status === 'FULLY_DISPENSED') {
        throw Object.assign(new Error(`Prescription ${rx.prescriptionNumber} has already been fully dispensed. Double dispensing is blocked.`), { statusCode: 409 });
      }
      if (rx.status === 'CANCELLED') {
        throw Object.assign(new Error(`Prescription ${rx.prescriptionNumber} was cancelled and cannot be dispensed.`), { statusCode: 409 });
      }
      if (rx.status === 'EXPIRED' || (rx.expiresAt && new Date(rx.expiresAt) < new Date())) {
        throw Object.assign(new Error(`Prescription ${rx.prescriptionNumber} is expired.`), { statusCode: 409 });
      }
      if (!rx.items || rx.items.length === 0) {
        throw Object.assign(new Error('Prescription contains no medication line items.'), { statusCode: 400 });
      }

      const targetPharmacy = req.user!.pharmacyId
        ? await tx.pharmacy.findUnique({ where: { id: req.user!.pharmacyId } })
        : await tx.pharmacy.findFirst({ where: { verificationStatus: 'VERIFIED' } });

      if (!targetPharmacy) {
        throw Object.assign(new Error('No verified pharmacy entity associated with staff account.'), { statusCode: 400 });
      }

      const dispenseNumber = await generateNextUniqueIdInTx(tx, 'DISPENSING');
      const dispensedLines: Array<{
        medicineName: string;
        batchNumber: string;
        quantityDeducted: number;
        remainingBatchQty: number;
        unitPrice: number;
      }> = [];
      const allMeds = await tx.medicine.findMany();
      let allItemsSatisfied = true;

      for (const item of rx.items) {
        const reqOverride = partialItemsReq?.find(
          (p) => String(p.medicineName || '').toLowerCase() === String(item.medicineName || '').toLowerCase()
        );
        const prescribedQty = Math.max(1, Number(item.quantityPrescribed || requestedQtyPerItem));
        const alreadyDispensed = Number(item.quantityDispensed || 0);
        const remainingAllowed = Math.max(0, prescribedQty - alreadyDispensed);
        const qtyToDispense = partialItemsReq
          ? Math.min(remainingAllowed, Math.max(0, Number(reqOverride?.quantity || 0)))
          : isPartialFlag
            ? Math.min(remainingAllowed, requestedQtyPerItem)
            : Math.max(1, remainingAllowed || requestedQtyPerItem);

        if (qtyToDispense <= 0) {
          if (alreadyDispensed < prescribedQty) allItemsSatisfied = false;
          continue;
        }

        const needle = item.medicineName.toLowerCase().split(' ')[0];
        const matchedMed =
          allMeds.find((m) => m.name.toLowerCase() === item.medicineName.toLowerCase()) ||
          allMeds.find((m) => m.name.toLowerCase().includes(needle) || m.genericName.toLowerCase().includes(needle));

        if (!matchedMed) {
          throw Object.assign(new Error(`Medicine '${item.medicineName}' is not mapped in verified pharmacy formulary.`), { statusCode: 404 });
        }

        const candidateBatches = await tx.medicineBatch.findMany({
          where: {
            pharmacyId: targetPharmacy.id,
            medicineId: matchedMed.id,
            isRecalled: false
          },
          orderBy: { expiryDate: 'asc' }
        });

        const validBatch = candidateBatches.find((b) => b.expiryDate >= today && b.quantity >= qtyToDispense);
        if (!validBatch) {
          const onlyExpired = candidateBatches.length > 0 && candidateBatches.every((b) => b.expiryDate < today);
          throw Object.assign(
            new Error(
              onlyExpired
                ? `Cannot dispense ${matchedMed.name}: all batches at ${targetPharmacy.name} are expired.`
                : `Insufficient non-expired stock for ${matchedMed.name} at ${targetPharmacy.name}.`
            ),
            { statusCode: 409 }
          );
        }

        const qtyBefore = validBatch.quantity;
        const qtyAfter = qtyBefore - qtyToDispense;
        if (qtyAfter < 0) {
          throw Object.assign(new Error('Negative stock prevented.'), { statusCode: 409 });
        }

        await tx.medicineBatch.update({
          where: { id: validBatch.id },
          data: { quantity: qtyAfter }
        });

        if (validBatch.inventoryId) {
          const inv = await tx.inventory.findUnique({ where: { id: validBatch.inventoryId } });
          if (inv) {
            const newTotal = Math.max(0, inv.totalQuantity - qtyToDispense);
            const nextStatus = newTotal === 0 ? 'OUT_OF_STOCK' : newTotal <= inv.lowStockThreshold ? 'LOW_STOCK' : 'IN_STOCK';
            await tx.inventory.update({
              where: { id: inv.id },
              data: {
                totalQuantity: newTotal,
                status: nextStatus
              }
            });
          }
        }

        const nextDispensedForItem = alreadyDispensed + qtyToDispense;
        if (nextDispensedForItem < prescribedQty) allItemsSatisfied = false;
        await tx.prescriptionItem.update({
          where: { id: item.id },
          data: { quantityDispensed: nextDispensedForItem },
        });

        await tx.inventoryTransaction.create({
          data: {
            transactionRef: `${dispenseNumber}-${matchedMed.id.slice(0, 6)}`,
            pharmacyId: targetPharmacy.id,
            medicineName: matchedMed.name,
            batchNumber: validBatch.batchNumber,
            batchId: validBatch.id,
            quantityBefore: qtyBefore,
            quantityChange: -qtyToDispense,
            quantityAfter: qtyAfter,
            source: 'PRESCRIPTION_DISPENSE',
            staffId: req.user!.id,
            staffName: req.user!.fullName,
            status: 'COMPLETED',
            notes: `Dispensed (${dispenseNumber}) against Dr. ${rx.doctor?.user?.fullName || 'Clinician'} Rx ${rx.prescriptionNumber}`
          }
        });

        dispensedLines.push({
          medicineName: matchedMed.name,
          batchNumber: validBatch.batchNumber,
          quantityDeducted: qtyToDispense,
          remainingBatchQty: qtyAfter,
          unitPrice: Number(validBatch.unitPrice || matchedMed.unitPrice || 0),
        });
      }

      if (dispensedLines.length === 0) {
        throw Object.assign(new Error('No eligible medication quantities were provided to dispense.'), { statusCode: 400 });
      }

      const nextRxStatus = allItemsSatisfied ? 'FULLY_DISPENSED' : 'PARTIALLY_DISPENSED';
      const updatedRx = await tx.prescription.update({
        where: { id: rx.id },
        data: {
          status: nextRxStatus,
          dispensedPharmacyName: targetPharmacy.name,
          dispensedAt: new Date(),
          lastDispenseNumber: dispenseNumber,
        }
      });

      const totalAmount = dispensedLines.reduce((acc, l) => acc + l.unitPrice * l.quantityDeducted, 0);
      const dispensingRecord = await tx.dispensingRecord.create({
        data: {
          dispenseNumber,
          prescriptionId: rx.id,
          prescriptionNumber: rx.prescriptionNumber,
          pharmacyId: targetPharmacy.id,
          pharmacyName: targetPharmacy.name,
          pharmacistId: req.user!.id,
          pharmacistName: req.user!.fullName,
          patientId: rx.patientId,
          itemsJson: JSON.stringify(dispensedLines),
          totalAmount,
          status: nextRxStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          userRole: req.user!.role,
          action: 'PRESCRIPTION_DISPENSED',
          resource: 'Prescription',
          resourceId: rx.id,
          details: JSON.stringify({
            dispenseNumber,
            prescriptionNumber: rx.prescriptionNumber,
            pharmacyId: targetPharmacy.id,
            status: nextRxStatus,
            dispensedLines,
          })
        }
      });

      await createMultilingualNotificationInTx(tx, {
        userId: rx.patient.user.id,
        event: 'MEDICINE_DISPENSED',
        preferredLanguage: rx.patient.preferredLanguage,
        category: 'pharmacy',
        actionUrl: '/patient/records',
        vars: {
          ref: dispenseNumber,
          actor: targetPharmacy.name,
          subject: rx.prescriptionNumber,
        },
      });

      if (rx.doctor?.userId) {
        await createMultilingualNotificationInTx(tx, {
          userId: rx.doctor.userId,
          event: 'MEDICINE_DISPENSED',
          category: 'pharmacy',
          actionUrl: '/doctor/appointments',
          vars: {
            ref: dispenseNumber,
            actor: targetPharmacy.name,
            subject: rx.prescriptionNumber,
          },
        });
      }

      const out = {
        dispenseNumber,
        dispensingRecord,
        prescription: updatedRx,
        dispensedLines,
        pharmacyName: targetPharmacy.name,
        totalAmount,
      };
      await saveIdempotencyRecordInTx(tx, {
        scope: 'RX_DISPENSE',
        idempotencyKey,
        resourceId: dispensingRecord.id,
        referenceNumber: dispenseNumber,
        responsePayload: out,
      });
      return out;
    });

    res.json({
      success: true,
      message: `Prescription ${outcome.prescription.prescriptionNumber} verified & dispensed (${outcome.dispenseNumber}).`,
      ...outcome
    });
  } catch (error: any) {
    sendRouteError(res, error, error.message || 'Failed to dispense prescription.', error.statusCode || 400);
  }
});

export default router;
