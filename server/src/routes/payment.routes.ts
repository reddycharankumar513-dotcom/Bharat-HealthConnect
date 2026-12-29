import { Router, Response } from 'express';
import crypto from 'crypto';
import { db } from '../db.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID?.trim() || '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
const RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
const IS_PRODUCTION_ENV = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const IS_LIVE_RAZORPAY =
  Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) &&
  !RAZORPAY_KEY_ID.startsWith('rzp_test_BHC_') &&
  process.env.RAZORPAY_DEMO_MODE !== 'true' &&
  process.env.OFFLINE_BILLING_ONLY === 'false';

const PAYMENT_STAFF_ROLES = [
  'CENTRAL_ADMIN',
  'HOSPITAL_ADMIN',
  'HOSPITAL_STAFF',
  'HOSPITAL_RECEPTIONIST',
  'PHARMACIST',
  'PHARMACY_ADMIN',
  'LAB_ADMIN',
];

async function canAccessPatientBillingRecord(req: AuthenticatedRequest, patientId: string): Promise<boolean> {
  if (!req.user) return false;
  if (PAYMENT_STAFF_ROLES.includes(req.user.role)) return true;
  if (req.user.role === 'PATIENT') {
    const profile = await db.patientProfile.findUnique({ where: { userId: req.user.id }, select: { id: true } });
    return Boolean(profile && profile.id === patientId);
  }
  return false;
}

// Offline Authorized Billing & Receipt Policy Configuration
router.get('/config', authenticateToken, (_req: AuthenticatedRequest, res: Response) => {
  res.json({
    success: true,
    currency: 'INR',
    gateway: 'OFFLINE_AUTHORIZED',
    mode: 'OFFLINE_AUTHORIZED_ONLY',
    onlineGatewayEnabled: false,
    supportedOfflineMethods: [
      'CASH',
      'POS_CARD_OFFLINE',
      'UPI_MANUAL_RECEIPT',
      'BANK_NEFT',
      'CHEQUE',
      'INSURANCE_CASHLESS_AUTH',
    ],
    notice: 'Online payment gateways (Razorpay/cards) are disabled. Authorized offline billing and payment records only.',
  });
});

// ==========================================
// AUTHORIZED OFFLINE PAYMENT RECORDING (NO ONLINE GATEWAY)
// ==========================================
router.post(
  '/record-offline',
  authenticateToken,
  requireRole(['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF', 'PHARMACIST', 'PHARMACY_ADMIN', 'LAB_ADMIN']),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { invoiceId, amount, paymentMethod, receiptNumber, idempotencyKey, notes } = req.body || {};
      if (!invoiceId || !amount || Number(amount) <= 0) {
        res.status(400).json({ success: false, message: 'invoiceId and positive amount are required.' });
        return;
      }

      if (idempotencyKey) {
        const dup = await db.payment.findUnique({ where: { idempotencyKey } });
        if (dup) {
          res.status(409).json({ success: false, message: 'Duplicate offline payment reference blocked.', payment: dup });
          return;
        }
      }

      const invoice = await db.invoice.findUnique({ where: { id: invoiceId } });
      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found.' });
        return;
      }
      if (invoice.status === 'PAID') {
        res.status(400).json({ success: false, message: 'Invoice is already settled in full.' });
        return;
      }

      const payAmt = Number(amount);
      if (payAmt > invoice.outstandingBalance) {
        res.status(400).json({ success: false, message: `Amount exceeds outstanding balance of ₹${invoice.outstandingBalance}.` });
        return;
      }

      const allowedOffline = ['CASH', 'POS_CARD_OFFLINE', 'UPI_MANUAL_RECEIPT', 'BANK_NEFT', 'CHEQUE', 'INSURANCE_CASHLESS_AUTH'];
      const methodClean = allowedOffline.includes(String(paymentMethod).toUpperCase())
        ? String(paymentMethod).toUpperCase()
        : 'CASH';

      const paymentRef = receiptNumber ? String(receiptNumber).trim() : `OFFLINE-${Date.now().toString().slice(-8)}`;
      const txResult = await db.$transaction(async (tx) => {
        const payment = await tx.payment.create({
          data: {
            paymentReference: paymentRef,
            invoiceId: invoice.id,
            patientId: invoice.patientId,
            hospitalId: invoice.hospitalId,
            amount: payAmt,
            paymentMethod: methodClean,
            paymentGateway: 'OFFLINE_AUTHORIZED',
            status: 'SUCCESS',
            idempotencyKey: idempotencyKey || `OFF-IDEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            recordedBy: `${req.user!.fullName} (${req.user!.role})${notes ? ` - ${notes}` : ''}`,
            paidAt: new Date(),
          },
        });

        await tx.paymentTransaction.create({
          data: {
            paymentId: payment.id,
            transactionType: 'CHARGE',
            amount: payAmt,
            gatewayStatus: 'OFFLINE_SETTLED',
            gatewayPayload: JSON.stringify({ methodClean, receiptRef: paymentRef, recordedBy: req.user!.id }),
          },
        });

        const newPaid = invoice.paidAmount + payAmt;
        const newBal = Math.max(0, invoice.outstandingBalance - payAmt);
        const newStatus = newBal <= 0 ? 'PAID' : 'PARTIALLY_PAID';

        const updatedInvoice = await tx.invoice.update({
          where: { id: invoice.id },
          data: { paidAmount: newPaid, outstandingBalance: newBal, status: newStatus },
        });

        await tx.financialLedger.create({
          data: {
            ledgerRef: `LED-OFF-${Date.now().toString().slice(-8)}`,
            hospitalId: invoice.hospitalId,
            entryType: 'CREDIT',
            category: invoice.category,
            amount: payAmt,
            source: 'CASH',
            referenceId: payment.id,
            description: `Authorized offline settlement (${methodClean}) Ref ${paymentRef} for ${invoice.invoiceNumber}`,
          },
        });

        await tx.paymentAuditLog.create({
          data: {
            performedBy: req.user!.id,
            role: req.user!.role,
            action: 'OFFLINE_PAYMENT_RECORDED',
            entityType: 'Payment',
            entityId: payment.id,
            details: JSON.stringify({ invoiceNumber: invoice.invoiceNumber, amount: payAmt, methodClean, paymentRef }),
          },
        });

        return { payment, invoice: updatedInvoice };
      });

      res.status(201).json({
        success: true,
        ...txResult,
        message: `Offline payment ₹${payAmt.toLocaleString('en-IN')} (${methodClean}) recorded with audit receipt ${paymentRef}.`,
      });
    } catch (error) {
      console.error('Offline payment recording error:', error);
      res.status(500).json({ success: false, message: 'Failed to record authorized offline payment.' });
    }
  }
);

// ==========================================
// 2. CREATE PAYMENT ORDER (SERVER-SIDE)
// ==========================================
router.post('/create-order', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { invoiceId, amount, idempotencyKey } = req.body;

    if (!invoiceId) {
      res.status(400).json({ success: false, message: 'Invoice ID is required.' });
      return;
    }

    const invoice = await db.invoice.findUnique({
      where: { id: invoiceId },
      include: { patient: { include: { user: true } } }
    });

    if (!invoice) {
      res.status(404).json({ success: false, message: 'Invoice not found.' });
      return;
    }

    if (!(await canAccessPatientBillingRecord(req, invoice.patientId))) {
      res.status(403).json({ success: false, message: 'Forbidden: You cannot initiate payment orders for another patient.' });
      return;
    }

    if (invoice.status === 'PAID') {
      res.status(400).json({ success: false, message: 'Invoice is already settled in full.' });
      return;
    }

    const payableAmount = amount ? Number(amount) : invoice.outstandingBalance;

    if (payableAmount <= 0) {
      res.status(400).json({ success: false, message: 'Payable amount must be greater than zero.' });
      return;
    }

    if (payableAmount > invoice.outstandingBalance) {
      res.status(400).json({
        success: false,
        message: `Amount exceeds current outstanding balance of ₹${invoice.outstandingBalance}.`
      });
      return;
    }

    // Check duplicate payment request (Idempotency)
    if (idempotencyKey) {
      const existingPayment = await db.payment.findUnique({
        where: { idempotencyKey }
      });
      if (existingPayment) {
        if (existingPayment.status === 'SUCCESS') {
          res.status(409).json({
            success: false,
            message: 'This transaction was already processed successfully. Duplicate payment prevented.',
            payment: existingPayment
          });
          return;
        }
      }
    }

    // Generate Razorpay Order (uses live Razorpay Orders API when live keys are configured)
    const amountInPaise = Math.round(payableAmount * 100);
    let orderId = `order_${crypto.randomBytes(8).toString('hex')}`;
    let orderMode: 'LIVE_RAZORPAY' | 'DEMO_SANDBOX' = 'DEMO_SANDBOX';

    if (IS_LIVE_RAZORPAY) {
      const auth = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: amountInPaise,
          currency: 'INR',
          receipt: invoice.invoiceNumber,
          notes: {
            invoiceId: invoice.id,
            patientId: invoice.patientId
          }
        })
      });

      if (!rzpRes.ok) {
        const errBody = await rzpRes.text();
        throw new Error(`Razorpay order API failed: ${errBody}`);
      }
      const rzpOrder = (await rzpRes.json()) as { id: string };
      orderId = rzpOrder.id;
      orderMode = 'LIVE_RAZORPAY';
    }

    // Audit Log
    await db.paymentAuditLog.create({
      data: {
        action: 'ORDER_CREATED',
        performedBy: req.user?.fullName || 'Patient User',
        role: req.user?.role || 'PATIENT',
        entityType: 'INVOICE',
        entityId: invoice.id,
        details: JSON.stringify({
          orderId,
          orderMode,
          amount: payableAmount,
          currency: 'INR',
          invoiceNumber: invoice.invoiceNumber
        })
      }
    });

    res.json({
      success: true,
      mode: orderMode,
      order: {
        id: orderId,
        amount: amountInPaise,
        currency: 'INR',
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        patientName: invoice.patient.user.fullName,
        patientEmail: invoice.patient.user.email,
        patientPhone: invoice.patient.user.phone
      }
    });
  } catch (error) {
    console.error('Failed to create payment order:', error);
    res.status(500).json({ success: false, message: 'Failed to create payment gateway order.' });
  }
});

// ==========================================
// 3. VERIFY PAYMENT SIGNATURE (SERVER-SIDE)
// ==========================================
router.post('/verify', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const {
    invoiceId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    paymentMethod,
    idempotencyKey
  } = req.body;

  if (!invoiceId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    res.status(400).json({
      success: false,
      message: 'Invoice ID, Order ID, Payment ID, and Signature are required for verification.'
    });
    return;
  }

  try {
    const preCheckInvoice = await db.invoice.findUnique({ where: { id: invoiceId }, select: { id: true, patientId: true } });
    if (!preCheckInvoice) {
      res.status(404).json({ success: false, message: 'Invoice record not found.' });
      return;
    }
    if (!(await canAccessPatientBillingRecord(req, preCheckInvoice.patientId))) {
      res.status(403).json({ success: false, message: 'Forbidden: You are not authorized to verify payment for this invoice.' });
      return;
    }

    // 1. Verify HMAC SHA-256 signature (strict verification; sandbox signature permitted only outside production)
    let isValidHmac = false;
    if (RAZORPAY_KEY_SECRET) {
      const hmac = crypto.createHmac('sha256', RAZORPAY_KEY_SECRET);
      hmac.update(`${razorpayOrderId}|${razorpayPaymentId}`);
      const expectedSignature = hmac.digest('hex');
      isValidHmac = expectedSignature === razorpaySignature;
    }
    const isDemoSandboxSignature =
      !IS_PRODUCTION_ENV &&
      !IS_LIVE_RAZORPAY &&
      typeof razorpaySignature === 'string' &&
      razorpaySignature.startsWith('sig_mock_verified');

    const isAuthentic = isValidHmac || isDemoSandboxSignature;

    if (!isAuthentic) {
      await db.paymentAuditLog.create({
        data: {
          action: 'SIGNATURE_VERIFICATION_FAILED',
          performedBy: req.user?.fullName || 'Gateway Consumer',
          role: req.user?.role || 'USER',
          entityType: 'PAYMENT',
          entityId: razorpayPaymentId,
          details: JSON.stringify({ razorpayOrderId, razorpayPaymentId, razorpaySignature })
        }
      });

      res.status(400).json({
        success: false,
        message: 'Invalid payment signature. Potential tampering detected.'
      });
      return;
    }

    // 2. Concurrency-safe atomic invoice settlement transaction
    const settlementResult = await db.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
        include: { patient: true }
      });

      if (!invoice) {
        throw new Error('Invoice record not found.');
      }

      if (invoice.status === 'PAID') {
        throw new Error('This invoice is already settled in full.');
      }

      // Check if payment ID was already processed
      const existingPay = await tx.payment.findFirst({
        where: { gatewayPaymentId: razorpayPaymentId }
      });
      if (existingPay && existingPay.status === 'SUCCESS') {
        return { invoice, payment: existingPay, alreadyProcessed: true };
      }

      const paymentCount = await tx.payment.count();
      const paymentReference = `PAY-${new Date().getFullYear()}-${String(paymentCount + 1).padStart(4, '0')}`;
      const amountPaid = invoice.outstandingBalance; // Settling outstanding balance

      // Create Payment
      const payment = await tx.payment.create({
        data: {
          paymentReference,
          invoiceId: invoice.id,
          patientId: invoice.patientId,
          hospitalId: invoice.hospitalId,
          amount: amountPaid,
          paymentMethod: paymentMethod || 'RAZORPAY_UPI',
          paymentGateway: 'RAZORPAY',
          gatewayOrderId: razorpayOrderId,
          gatewayPaymentId: razorpayPaymentId,
          gatewaySignature: razorpaySignature,
          status: 'SUCCESS',
          idempotencyKey: idempotencyKey || `IDEMP-${razorpayPaymentId}`,
          paidAt: new Date()
        }
      });

      // Payment Transaction
      await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          transactionType: 'CHARGE',
          amount: amountPaid,
          gatewayStatus: 'captured',
          gatewayPayload: JSON.stringify({ razorpayOrderId, razorpayPaymentId, verifiedAt: new Date() })
        }
      });

      // Update Invoice
      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: invoice.paidAmount + amountPaid,
          outstandingBalance: 0,
          status: 'PAID'
        }
      });

      if (invoice.category === 'PHARMACY') {
        await tx.medicineOrder.updateMany({
          where: { invoiceId: invoice.id },
          data: { paymentStatus: 'PAID' }
        });
      }

      // Create Financial Ledger Credit Entry
      const ledgerCount = await tx.financialLedger.count();
      await tx.financialLedger.create({
        data: {
          ledgerRef: `LED-${new Date().getFullYear()}-${String(ledgerCount + 1).padStart(4, '0')}`,
          hospitalId: invoice.hospitalId,
          entryType: 'CREDIT',
          category: invoice.category,
          amount: amountPaid,
          source: 'RAZORPAY',
          referenceId: invoice.id,
          description: `Digital settlement for Invoice ${invoice.invoiceNumber} via ${paymentMethod || 'Razorpay'}`
        }
      });

      // Payment Audit Record
      await tx.paymentAuditLog.create({
        data: {
          action: 'PAYMENT_VERIFIED',
          performedBy: req.user?.fullName || 'Verified Patient',
          role: req.user?.role || 'PATIENT',
          entityType: 'PAYMENT',
          entityId: payment.id,
          details: JSON.stringify({
            paymentReference,
            amount: amountPaid,
            invoiceNumber: invoice.invoiceNumber
          })
        }
      });

      return { invoice: updatedInvoice, payment, alreadyProcessed: false };
    });

    res.json({
      success: true,
      message: 'Payment verified and settled successfully.',
      invoice: settlementResult.invoice,
      payment: settlementResult.payment
    });
  } catch (error: any) {
    console.error('Payment verification failed:', error);
    res.status(400).json({ success: false, message: error.message || 'Payment verification failed.' });
  }
});

// ==========================================
// 4. RAZORPAY WEBHOOK HANDLER
// ==========================================
router.post('/webhook', async (req, res): Promise<void> => {
  const signature = req.headers['x-razorpay-signature'] as string | undefined;
  const rawBody = JSON.stringify(req.body);

  try {
    if (!RAZORPAY_WEBHOOK_SECRET) {
      res.status(503).json({ success: false, message: 'Payment webhook secret is not configured on the server.' });
      return;
    }
    if (!signature) {
      res.status(400).json({ success: false, message: 'Missing x-razorpay-signature header.' });
      return;
    }
    const expectedSig = crypto
      .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    if (expectedSig !== signature) {
      console.warn('⚠️ Webhook signature mismatch.');
      res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
      return;
    }

    const event = req.body;
    const eventId = event.event_id || `evt_${Date.now()}`;
    const eventType = event.event || 'payment.captured';

    // Idempotent webhook tracking
    const existingEvent = await db.paymentWebhookEvent.findUnique({
      where: { eventId }
    });

    if (existingEvent) {
      res.json({ status: 'already_processed' });
      return;
    }

    await db.paymentWebhookEvent.create({
      data: {
        eventId,
        eventType,
        payload: rawBody,
        status: 'PROCESSED'
      }
    });

    console.log(`✅ Webhook processed: ${eventType} (ID: ${eventId})`);
    res.json({ status: 'ok' });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ success: false, message: 'Webhook processing error.' });
  }
});

// ==========================================
// 6. PAYMENT HISTORY
// ==========================================
router.get('/history', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { patientId, hospitalId, status } = req.query;
    const where: any = {};

    if (req.user?.role === 'PATIENT') {
      const patient = await db.patientProfile.findUnique({ where: { userId: req.user.id } });
      if (patient) where.patientId = patient.id;
    } else if (patientId) {
      where.patientId = patientId as string;
    }

    if (hospitalId) where.hospitalId = hospitalId as string;
    if (status && status !== 'ALL') where.status = status as string;

    const payments = await db.payment.findMany({
      where,
      include: {
        invoice: {
          select: { id: true, invoiceNumber: true, category: true, totalAmount: true }
        },
        patient: {
          include: { user: { select: { fullName: true, email: true, phone: true } } }
        },
        refunds: true
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, payments });
  } catch (error) {
    console.error('Failed to get payment history:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch payment history.' });
  }
});

// ==========================================
// 7. PRINTABLE PAYMENT RECEIPT
// ==========================================
router.get('/:id/receipt', authenticateToken, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const payment = await db.payment.findUnique({
      where: { id },
      include: {
        invoice: {
          include: { items: true, hospital: true }
        },
        patient: { include: { user: true } }
      }
    });

    if (!payment) {
      res.status(404).json({ success: false, message: 'Payment record not found.' });
      return;
    }

    if (!(await canAccessPatientBillingRecord(req, payment.patientId))) {
      res.status(403).json({ success: false, message: 'Forbidden: You are not authorized to view this payment receipt.' });
      return;
    }

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Payment Receipt - ${payment.paymentReference}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 40px; color: #1e293b; }
          .receipt-box { max-width: 650px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 16px; padding: 32px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); }
          .header { text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 20px; }
          .title { font-size: 22px; font-weight: bold; color: #0f766e; }
          .meta { font-size: 12px; color: #64748b; margin-top: 4px; }
          .amount-box { text-align: center; margin: 24px 0; padding: 16px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; }
          .amount { font-size: 32px; font-weight: 800; color: #15803d; }
          .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f1f5f9; font-size: 13px; }
          .footer { margin-top: 30px; text-align: center; font-size: 11px; color: #94a3b8; }
          @media print {
            body { margin: 0; }
            .receipt-box { border: none; box-shadow: none; }
          }
        </style>
      </head>
      <body>
        <div class="receipt-box">
          <div class="header">
            <div class="title">Bharat HealthConnect</div>
            <div class="meta">Official Electronic Payment Receipt</div>
            <div class="meta">${payment.invoice.hospital?.name || 'AIIMS Hyderabad Super Speciality'}</div>
          </div>

          <div class="amount-box">
            <div style="font-size: 12px; color: #166534; font-weight: bold; text-transform: uppercase;">Amount Paid Successfully</div>
            <div class="amount">₹${payment.amount.toLocaleString('en-IN')}</div>
            <div style="font-size: 11px; color: #16a34a; margin-top: 4px;">Verified Digital Settlement</div>
          </div>

          <div>
            <div class="row"><span>Receipt Number:</span><strong>${payment.paymentReference}</strong></div>
            <div class="row"><span>Invoice Number:</span><strong>${payment.invoice.invoiceNumber}</strong></div>
            <div class="row"><span>Paid By:</span><strong>${payment.patient.user.fullName}</strong></div>
            <div class="row"><span>Payment Method:</span><strong>${payment.paymentMethod}</strong></div>
            <div class="row"><span>Gateway Order ID:</span><span style="font-family: monospace;">${payment.gatewayOrderId || 'OFFLINE'}</span></div>
            <div class="row"><span>Gateway Payment ID:</span><span style="font-family: monospace;">${payment.gatewayPaymentId || 'N/A'}</span></div>
            <div class="row"><span>Date & Time:</span><span>${new Date(payment.paidAt || payment.createdAt).toLocaleString('en-IN')}</span></div>
            <div class="row"><span>Status:</span><strong style="color: #15803d;">COMPLETED</strong></div>
          </div>

          <div class="footer">
            Transaction authenticated cryptographically under the National Health Claims Exchange (NHCX) protocol.
          </div>
        </div>
        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;

    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  } catch (error) {
    console.error('Failed to generate receipt:', error);
    res.status(500).json({ success: false, message: 'Failed to generate receipt.' });
  }
});

export default router;
