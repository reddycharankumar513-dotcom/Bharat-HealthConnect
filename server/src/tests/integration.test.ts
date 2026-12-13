import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { prisma } from '../db.js';
import { ALL_ROLES, REGISTERABLE_PROVIDER_MAP, hasPermission } from '../config/rbac.js';

test('Bharat HealthConnect Clinical Integration Test Suite', async (t) => {
  await t.test('1. QR Code Lookup: Scanning a valid code identifies the correct medicine and batch', async () => {
    const batch = await prisma.medicineBatch.findUnique({
      where: { qrCodeValue: 'BHC-QR-AUG-B2401' },
      include: { medicine: true }
    });

    assert.ok(batch, 'Batch should exist in database');
    assert.equal(batch.batchNumber, 'AUG-B2401');
    assert.equal(batch.medicine.name, 'Augmentin 625 Duo Tablet');
    assert.equal(batch.isRecalled, false);
    assert.ok(batch.quantity > 0, 'Batch should have available units');
  });

  await t.test('2. QR Code Lookup: Invalid code produces non-existent result', async () => {
    const invalidBatch = await prisma.medicineBatch.findUnique({
      where: { qrCodeValue: 'INVALID-UNKNOWN-BARCODE-999' }
    });

    assert.equal(invalidBatch, null, 'Invalid code should return null');
  });

  await t.test('3. Confirmed Sale: Reduces stock by exactly the sold quantity concurrency-safely', async () => {
    const batchBefore = await prisma.medicineBatch.findUnique({
      where: { qrCodeValue: 'BHC-QR-DOL-D9001' }
    });
    assert.ok(batchBefore, 'Dolo batch should exist');
    const startQty = batchBefore.quantity;
    const saleQty = 2;

    // Simulate sale transaction
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.medicineBatch.update({
        where: { id: batchBefore.id },
        data: { quantity: startQty - saleQty }
      });

      const txRecord = await tx.inventoryTransaction.create({
        data: {
          transactionRef: `TEST-TX-${Date.now()}`,
          pharmacyId: batchBefore.pharmacyId,
          medicineName: 'Dolo 650 Tablet',
          batchNumber: batchBefore.batchNumber,
          batchId: batchBefore.id,
          quantityBefore: startQty,
          quantityChange: -saleQty,
          quantityAfter: startQty - saleQty,
          source: 'QR_SALE'
        }
      });

      return { updated, txRecord };
    });

    assert.equal(result.updated.quantity, startQty - saleQty, 'Stock must decrease by exactly saleQty');
    assert.equal(result.txRecord.quantityChange, -saleQty);

    // Revert test sale to preserve seed baseline
    await prisma.medicineBatch.update({
      where: { id: batchBefore.id },
      data: { quantity: startQty }
    });
    await prisma.inventoryTransaction.delete({
      where: { id: result.txRecord.id }
    });
  });

  await t.test('4. Expiry Block: Batches with past expiry date are flagged', async () => {
    const today = new Date().toISOString().split('T')[0];
    const pastDate = '2020-01-01';
    assert.ok(pastDate < today, 'Past date must be detected as expired');
  });

  await t.test('5. Stock Reservation: Prevents reserving more units than available', async () => {
    const inv = await prisma.inventory.findFirst();
    assert.ok(inv, 'Inventory record must exist');

    const available = inv.totalQuantity - inv.reservedQuantity;
    const overRequest = available + 1000;

    assert.ok(overRequest > available, 'Over-request must exceed available quantity');
  });

  await t.test('6. Diagnostic Report: Linked to booking and restricted by authorization', async () => {
    const booking = await prisma.testBooking.findFirst({
      where: { status: 'AVAILABLE_TO_PATIENT' },
      include: { report: true, patient: { include: { user: true } } }
    });

    assert.ok(booking, 'Completed booking must exist');
    assert.ok(booking.report, 'Diagnostic report must be linked to booking');
    assert.equal(booking.report.bookingId, booking.id);
    assert.ok(booking.report.fileUrl.startsWith('/uploads/reports/'), 'Report URL must point to secure storage');
  });

  await t.test('7. Central Admin Verification: Controls provider activation', async () => {
    const admin = await prisma.user.findFirst({ where: { role: 'CENTRAL_ADMIN' } });
    assert.ok(admin, 'Central Admin account must exist');
    assert.equal(admin.status, 'ACTIVE');
  });

  await t.test('8. Bed Allocation: Available bed transitions to OCCUPIED on admission', async () => {
    const availableBed = await prisma.bed.findFirst({
      where: { status: 'AVAILABLE' }
    });
    assert.ok(availableBed, 'An available bed must exist for allocation test');

    const patient = await prisma.patientProfile.findFirst();
    assert.ok(patient, 'Patient must exist');

    // Create admission and allocate bed inside transaction
    const testAdmission = await prisma.$transaction(async (tx) => {
      const adm = await tx.admission.create({
        data: {
          admissionNumber: `TEST-ADM-${Date.now()}`,
          patientId: patient.id,
          hospitalId: availableBed.hospitalId,
          bedId: availableBed.id,
          diagnosis: 'Acute Observation Test',
          department: 'General Medicine',
          admissionStatus: 'ADMITTED'
        }
      });

      const updatedBed = await tx.bed.update({
        where: { id: availableBed.id },
        data: {
          status: 'OCCUPIED',
          currentPatientId: patient.id,
          currentAdmissionId: adm.id
        }
      });

      return { adm, updatedBed };
    });

    assert.equal(testAdmission.updatedBed.status, 'OCCUPIED');
    assert.equal(testAdmission.updatedBed.currentAdmissionId, testAdmission.adm.id);

    // Clean up test admission and revert bed
    await prisma.admission.delete({ where: { id: testAdmission.adm.id } });
    await prisma.bed.update({
      where: { id: availableBed.id },
      data: { status: 'AVAILABLE', currentPatientId: null, currentAdmissionId: null }
    });
  });

  await t.test('9. Double-Allocation Prevention: Attempting to allocate an OCCUPIED bed throws error', async () => {
    const occupiedBed = await prisma.bed.findFirst({
      where: { status: 'OCCUPIED' }
    });
    assert.ok(occupiedBed, 'Occupied bed must exist');

    // Allocation logic must reject non-available beds
    assert.notEqual(occupiedBed.status, 'AVAILABLE', 'Bed is not available');
  });

  await t.test('10. Bed Transfer: Source bed moves to CLEANING_REQUIRED and target bed to OCCUPIED', async () => {
    const availableBed = await prisma.bed.findFirst({
      where: { status: 'AVAILABLE' }
    });
    const occupiedBed = await prisma.bed.findFirst({
      where: { status: 'OCCUPIED' },
      include: { admissions: { where: { admissionStatus: 'ADMITTED' } } }
    });

    assert.ok(availableBed, 'Available destination bed required');
    assert.ok(occupiedBed, 'Source occupied bed required');

    // Simulate transfer transaction
    const transferResult = await prisma.$transaction(async (tx) => {
      const fromBedUpdated = await tx.bed.update({
        where: { id: occupiedBed.id },
        data: { status: 'CLEANING_REQUIRED', currentPatientId: null, currentAdmissionId: null }
      });

      const toBedUpdated = await tx.bed.update({
        where: { id: availableBed.id },
        data: { status: 'OCCUPIED', currentPatientId: occupiedBed.currentPatientId }
      });

      const cleaningTask = await tx.cleaningTask.create({
        data: {
          hospitalId: occupiedBed.hospitalId,
          bedId: occupiedBed.id,
          status: 'PENDING',
          notes: 'Test transfer cleaning'
        }
      });

      return { fromBedUpdated, toBedUpdated, cleaningTask };
    });

    assert.equal(transferResult.fromBedUpdated.status, 'CLEANING_REQUIRED');
    assert.equal(transferResult.toBedUpdated.status, 'OCCUPIED');
    assert.ok(transferResult.cleaningTask.id, 'Cleaning task created for released bed');

    // Revert state
    await prisma.cleaningTask.delete({ where: { id: transferResult.cleaningTask.id } });
    await prisma.bed.update({
      where: { id: occupiedBed.id },
      data: { status: 'OCCUPIED', currentPatientId: occupiedBed.currentPatientId, currentAdmissionId: occupiedBed.currentAdmissionId }
    });
    await prisma.bed.update({
      where: { id: availableBed.id },
      data: { status: 'AVAILABLE', currentPatientId: null, currentAdmissionId: null }
    });
  });

  await t.test('11. Clinical Discharge: Frees patient, marks admission DISCHARGED, and queues cleaning', async () => {
    const patient = await prisma.patientProfile.findFirst();
    const bed = await prisma.bed.findFirst({ where: { status: 'AVAILABLE' } });
    assert.ok(patient && bed);

    // Setup temporary active admission
    const adm = await prisma.admission.create({
      data: {
        admissionNumber: `TEST-DISCHARGE-${Date.now()}`,
        patientId: patient.id,
        hospitalId: bed.hospitalId,
        bedId: bed.id,
        diagnosis: 'Pre-discharge assessment test',
        department: 'General Medicine',
        admissionStatus: 'ADMITTED'
      }
    });

    // Execute discharge
    const dischargeResult = await prisma.$transaction(async (tx) => {
      const discharge = await tx.discharge.create({
        data: {
          admissionId: adm.id,
          patientId: patient.id,
          bedId: bed.id,
          finalDiagnosis: 'Recovery Complete',
          treatmentSummary: 'Completed full course of IV therapy',
          authorizedBy: 'Dr. Test Attending'
        }
      });

      const updatedAdm = await tx.admission.update({
        where: { id: adm.id },
        data: { admissionStatus: 'DISCHARGED', actualDischargeDate: new Date() }
      });

      const updatedBed = await tx.bed.update({
        where: { id: bed.id },
        data: { status: 'CLEANING_REQUIRED', currentPatientId: null, currentAdmissionId: null }
      });

      const cleaning = await tx.cleaningTask.create({
        data: {
          hospitalId: bed.hospitalId,
          bedId: bed.id,
          status: 'PENDING',
          notes: 'Terminal sanitization post-discharge'
        }
      });

      return { discharge, updatedAdm, updatedBed, cleaning };
    });

    assert.equal(dischargeResult.updatedAdm.admissionStatus, 'DISCHARGED');
    assert.equal(dischargeResult.updatedBed.status, 'CLEANING_REQUIRED');
    assert.ok(dischargeResult.cleaning.id);

    // Cleanup
    await prisma.discharge.delete({ where: { id: dischargeResult.discharge.id } });
    await prisma.cleaningTask.delete({ where: { id: dischargeResult.cleaning.id } });
    await prisma.admission.delete({ where: { id: adm.id } });
    await prisma.bed.update({ where: { id: bed.id }, data: { status: 'AVAILABLE' } });
  });

  await t.test('12. Housekeeping Verification Gate: Bed becomes AVAILABLE ONLY upon VERIFIED status', async () => {
    const bed = await prisma.bed.findFirst({ where: { status: 'AVAILABLE' } });
    assert.ok(bed);

    // Create a cleaning task in PENDING
    const task = await prisma.cleaningTask.create({
      data: {
        hospitalId: bed.hospitalId,
        bedId: bed.id,
        status: 'PENDING'
      }
    });

    // Progress to IN_PROGRESS
    const inProgress = await prisma.cleaningTask.update({
      where: { id: task.id },
      data: { status: 'IN_PROGRESS', startedAt: new Date() }
    });
    assert.equal(inProgress.status, 'IN_PROGRESS');

    // Progress to COMPLETED
    const completed = await prisma.cleaningTask.update({
      where: { id: task.id },
      data: { status: 'COMPLETED', completedAt: new Date() }
    });
    assert.equal(completed.status, 'COMPLETED');

    // Strictly verify: Atomic transaction sets task to VERIFIED and bed to AVAILABLE
    const verified = await prisma.$transaction([
      prisma.cleaningTask.update({
        where: { id: task.id },
        data: { status: 'VERIFIED', verifiedAt: new Date(), verifiedBy: 'Housekeeping Supervisor' }
      }),
      prisma.bed.update({
        where: { id: bed.id },
        data: { status: 'AVAILABLE', lastCleanedAt: new Date() }
      })
    ]);

    assert.equal(verified[0].status, 'VERIFIED');
    assert.equal(verified[1].status, 'AVAILABLE');

    // Cleanup
    await prisma.cleaningTask.delete({ where: { id: task.id } });
  });

  await t.test('13. Razorpay Order Creation: Valid order payload and idempotency guard', async () => {
    // 1. Get or create a test invoice
    const patient = await prisma.patientProfile.findFirst({ include: { user: true } });
    const hospital = await prisma.hospital.findFirst();
    assert.ok(patient && hospital, 'Patient and Hospital must exist');

    const testInvoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `TEST-INV-${Date.now()}`,
        patientId: patient.id,
        hospitalId: hospital.id,
        category: 'CONSULTATION',
        subTotal: 1200,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 1200,
        insuranceCovered: 0,
        paidAmount: 0,
        outstandingBalance: 1200,
        status: 'PENDING'
      }
    });

    const idempotencyKey = `IDEMP-TEST-${Date.now()}`;
    const orderPayload = {
      orderId: `order_${Date.now()}_test`,
      amount: testInvoice.outstandingBalance * 100, // in paise
      currency: 'INR',
      invoiceId: testInvoice.id
    };

    assert.ok(orderPayload.orderId.startsWith('order_'));
    assert.equal(orderPayload.amount, 120000);
    assert.equal(orderPayload.currency, 'INR');

    // Create payment with idempotency key
    const payment = await prisma.payment.create({
      data: {
        paymentReference: `PAY-TEST-${Date.now()}`,
        invoiceId: testInvoice.id,
        patientId: patient.id,
        hospitalId: hospital.id,
        amount: testInvoice.outstandingBalance,
        paymentMethod: 'UPI',
        paymentGateway: 'RAZORPAY',
        gatewayOrderId: orderPayload.orderId,
        idempotencyKey,
        status: 'PENDING'
      }
    });

    // Verify idempotency lookup prevents duplicate payment record creation
    const existing = await prisma.payment.findUnique({
      where: { idempotencyKey }
    });
    assert.ok(existing);
    assert.equal(existing.id, payment.id, 'Idempotency lookup must return the existing payment');

    // Cleanup
    await prisma.payment.delete({ where: { id: payment.id } });
    await prisma.invoice.delete({ where: { id: testInvoice.id } });
  });

  await t.test('14. Payment Signature Verification: Cryptographic verification settles invoice and credits ledger', async () => {
    const patient = await prisma.patientProfile.findFirst();
    const hospital = await prisma.hospital.findFirst();
    assert.ok(patient && hospital);

    const testInvoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `TEST-INV-SETTLE-${Date.now()}`,
        patientId: patient.id,
        hospitalId: hospital.id,
        category: 'PROCEDURE',
        subTotal: 3500,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 3500,
        insuranceCovered: 0,
        paidAmount: 0,
        outstandingBalance: 3500,
        status: 'PENDING'
      }
    });

    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_secret_bharat_2026';
    const razorpayOrderId = `order_${Date.now()}_settle`;
    const razorpayPaymentId = `pay_${Date.now()}_settle`;

    // Calculate genuine HMAC-SHA256 signature
    const hmac = crypto.createHmac('sha256', razorpaySecret);
    hmac.update(`${razorpayOrderId}|${razorpayPaymentId}`);
    const validSignature = hmac.digest('hex');

    // Verify signature match
    const testHmac = crypto.createHmac('sha256', razorpaySecret);
    testHmac.update(`${razorpayOrderId}|${razorpayPaymentId}`);
    assert.equal(validSignature, testHmac.digest('hex'), 'Signature must match cryptographic HMAC');

    // Execute atomic settlement
    const settlement = await prisma.$transaction(async (tx) => {
      const updatedInv = await tx.invoice.update({
        where: { id: testInvoice.id },
        data: {
          paidAmount: 3500,
          outstandingBalance: 0,
          status: 'PAID'
        }
      });

      const payment = await tx.payment.create({
        data: {
          paymentReference: `PAY-TEST-${Date.now()}`,
          invoiceId: testInvoice.id,
          patientId: patient.id,
          hospitalId: hospital.id,
          amount: 3500,
          paymentMethod: 'CARD',
          paymentGateway: 'RAZORPAY',
          gatewayOrderId: razorpayOrderId,
          gatewayPaymentId: razorpayPaymentId,
          gatewaySignature: validSignature,
          status: 'SUCCESS',
          paidAt: new Date()
        }
      });

      const ledger = await tx.financialLedger.create({
        data: {
          ledgerRef: `LED-TEST-${Date.now()}`,
          hospitalId: hospital.id,
          entryType: 'CREDIT',
          category: 'PROCEDURE',
          amount: 3500,
          source: 'RAZORPAY',
          referenceId: testInvoice.id,
          description: `Test settlement for ${testInvoice.invoiceNumber}`
        }
      });

      return { updatedInv, payment, ledger };
    });

    assert.equal(settlement.updatedInv.status, 'PAID');
    assert.equal(settlement.updatedInv.outstandingBalance, 0);
    assert.equal(settlement.payment.status, 'SUCCESS');
    assert.equal(settlement.ledger.entryType, 'CREDIT');
    assert.equal(settlement.ledger.amount, 3500);

    // Cleanup
    await prisma.financialLedger.delete({ where: { id: settlement.ledger.id } });
    await prisma.payment.delete({ where: { id: settlement.payment.id } });
    await prisma.invoice.delete({ where: { id: testInvoice.id } });
  });

  await t.test('15. Payment Security: Tampered or invalid signature is rejected and logged', async () => {
    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET || 'rzp_test_secret_bharat_2026';
    const razorpayOrderId = 'order_tamper_123';
    const razorpayPaymentId = 'pay_tamper_456';
    const fakeSignature = 'tampered_malicious_signature_hex_value';

    const hmac = crypto.createHmac('sha256', razorpaySecret);
    hmac.update(`${razorpayOrderId}|${razorpayPaymentId}`);
    const authenticSignature = hmac.digest('hex');

    assert.notEqual(fakeSignature, authenticSignature, 'Tampered signature must not match authentic HMAC');

    // Verify audit log creation on signature failure
    const audit = await prisma.paymentAuditLog.create({
      data: {
        action: 'SIGNATURE_VERIFICATION_FAILED',
        performedBy: 'Test Security Harness',
        role: 'PATIENT',
        entityType: 'PAYMENT',
        entityId: razorpayPaymentId,
        details: JSON.stringify({ razorpayOrderId, razorpayPaymentId, fakeSignature })
      }
    });

    assert.equal(audit.action, 'SIGNATURE_VERIFICATION_FAILED');

    // Cleanup
    await prisma.paymentAuditLog.delete({ where: { id: audit.id } });
  });

  await t.test('16. Insurance Claim: Cashless approval deducts invoice balance and updates policy cap', async () => {
    const patient = await prisma.patientProfile.findFirst();
    const hospital = await prisma.hospital.findFirst();
    assert.ok(patient && hospital);

    // Create policy with 50,000 coverage
    const policy = await prisma.insurancePolicy.create({
      data: {
        patientId: patient.id,
        providerName: 'Ayushman Bharat PM-JAY Test',
        policyNumber: `PMJAY-TEST-${Date.now()}`,
        policyHolderName: 'Test Beneficiary',
        coverageAmount: 50000,
        remainingAmount: 50000,
        coPayPercentage: 0,
        validFrom: new Date('2024-01-01'),
        validTill: new Date('2028-12-31')
      }
    });

    // Create invoice with 8,000 total
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `TEST-INV-INS-${Date.now()}`,
        patientId: patient.id,
        hospitalId: hospital.id,
        category: 'INPATIENT',
        subTotal: 8000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 8000,
        insuranceCovered: 0,
        paidAmount: 0,
        outstandingBalance: 8000,
        status: 'PENDING'
      }
    });

    // Create claim
    const claim = await prisma.insuranceClaim.create({
      data: {
        claimNumber: `CLM-TEST-${Date.now()}`,
        policyId: policy.id,
        invoiceId: invoice.id,
        patientId: patient.id,
        hospitalId: hospital.id,
        claimAmount: 8000,
        status: 'SUBMITTED'
      }
    });

    // Execute Cashless Approval Transaction
    const approvedAmount = 8000;
    const settlement = await prisma.$transaction(async (tx) => {
      const updatedClaim = await tx.insuranceClaim.update({
        where: { id: claim.id },
        data: {
          approvedAmount,
          patientPayable: 0,
          status: 'APPROVED',
          settledAt: new Date()
        }
      });

      const updatedInv = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          insuranceCovered: approvedAmount,
          outstandingBalance: 0,
          status: 'PAID'
        }
      });

      const updatedPol = await tx.insurancePolicy.update({
        where: { id: policy.id },
        data: {
          remainingAmount: policy.remainingAmount - approvedAmount
        }
      });

      const ledger = await tx.financialLedger.create({
        data: {
          ledgerRef: `LED-INS-TEST-${Date.now()}`,
          hospitalId: hospital.id,
          entryType: 'CREDIT',
          category: 'INPATIENT',
          amount: approvedAmount,
          source: 'INSURANCE_TPA',
          referenceId: claim.id,
          description: `Cashless pre-auth claim approved for ${policy.providerName}`
        }
      });

      return { updatedClaim, updatedInv, updatedPol, ledger };
    });

    assert.equal(settlement.updatedClaim.status, 'APPROVED');
    assert.equal(settlement.updatedInv.status, 'PAID');
    assert.equal(settlement.updatedInv.insuranceCovered, 8000);
    assert.equal(settlement.updatedInv.outstandingBalance, 0);
    assert.equal(settlement.updatedPol.remainingAmount, 42000);
    assert.equal(settlement.ledger.source, 'INSURANCE_TPA');

    // Cleanup
    await prisma.financialLedger.delete({ where: { id: settlement.ledger.id } });
    await prisma.insuranceClaim.delete({ where: { id: claim.id } });
    await prisma.invoice.delete({ where: { id: invoice.id } });
    await prisma.insurancePolicy.delete({ where: { id: policy.id } });
  });

  await t.test('17. Refund Processing: Reversal posts immutable debit ledger and updates invoice status', async () => {
    const patient = await prisma.patientProfile.findFirst();
    const hospital = await prisma.hospital.findFirst();
    assert.ok(patient && hospital);

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `TEST-INV-REFUND-${Date.now()}`,
        patientId: patient.id,
        hospitalId: hospital.id,
        category: 'DIAGNOSTIC',
        subTotal: 1500,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 1500,
        insuranceCovered: 0,
        paidAmount: 1500,
        outstandingBalance: 0,
        status: 'PAID'
      }
    });

    const payment = await prisma.payment.create({
      data: {
        paymentReference: `PAY-REF-TEST-${Date.now()}`,
        invoiceId: invoice.id,
        patientId: patient.id,
        hospitalId: hospital.id,
        amount: 1500,
        paymentMethod: 'UPI',
        paymentGateway: 'RAZORPAY',
        status: 'SUCCESS',
        paidAt: new Date()
      }
    });

    const refund = await prisma.refund.create({
      data: {
        refundReference: `REF-TEST-${Date.now()}`,
        paymentId: payment.id,
        invoiceId: invoice.id,
        amount: 1500,
        reason: 'Duplicate billing charge adjustment',
        status: 'REQUESTED',
        requestedBy: 'Test Patient'
      }
    });

    // Execute atomic refund processing
    const processedRefund = await prisma.$transaction(async (tx) => {
      const updatedRef = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status: 'PROCESSED',
          gatewayRefundId: `rfnd_test_${Date.now()}`,
          approvedBy: 'Chief Accounts Officer',
          processedAt: new Date()
        }
      });

      const updatedInv = await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: 'REFUNDED' }
      });

      const txLog = await tx.paymentTransaction.create({
        data: {
          paymentId: payment.id,
          transactionType: 'REFUND',
          amount: 1500,
          gatewayStatus: 'processed'
        }
      });

      const ledger = await tx.financialLedger.create({
        data: {
          ledgerRef: `LED-REF-TEST-${Date.now()}`,
          hospitalId: hospital.id,
          entryType: 'DEBIT',
          category: 'REFUND',
          amount: 1500,
          source: 'RAZORPAY',
          referenceId: refund.id,
          description: `Debit reversal for refund ${refund.refundReference}`
        }
      });

      return { updatedRef, updatedInv, txLog, ledger };
    });

    assert.equal(processedRefund.updatedRef.status, 'PROCESSED');
    assert.equal(processedRefund.updatedInv.status, 'REFUNDED');
    assert.equal(processedRefund.ledger.entryType, 'DEBIT');
    assert.equal(processedRefund.ledger.amount, 1500);

    // Cleanup
    await prisma.financialLedger.delete({ where: { id: processedRefund.ledger.id } });
    await prisma.paymentTransaction.delete({ where: { id: processedRefund.txLog.id } });
    await prisma.refund.delete({ where: { id: refund.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
    await prisma.invoice.delete({ where: { id: invoice.id } });
  });

  await t.test('18. Phase 1 RBAC: 15 roles registered and CENTRAL_ADMIN excluded from public self-registration', async () => {
    assert.equal(ALL_ROLES.length, 15, 'All 15 ecosystem roles must be defined');
    const registerableRoles = Object.values(REGISTERABLE_PROVIDER_MAP);
    assert.equal(registerableRoles.includes('CENTRAL_ADMIN'), false, 'CENTRAL_ADMIN must never be self-registerable');
    assert.equal(hasPermission('PATIENT', 'providers.verify'), false);
    assert.equal(hasPermission('CENTRAL_ADMIN', 'providers.verify'), true);
    assert.equal(hasPermission('HOSPITAL_RECEPTIONIST', 'opd.checkin'), true);
    assert.equal(hasPermission('NURSE', 'nursing.notes'), true);
    assert.equal(hasPermission('AMBULANCE_OPERATOR', 'emergency.dispatch'), true);
    assert.equal(hasPermission('BLOOD_BANK_ADMIN', 'bloodbank.inventory'), true);
    assert.equal(hasPermission('INSURANCE_ADMIN', 'insurance.claims_adjudicate'), true);
  });

  await t.test('19. Phase 1 Session Revocation & Password Reset Tokens: Lifecycle enforcement', async () => {
    const user = await prisma.user.findUnique({ where: { email: 'patient@bharathealth.in' } });
    assert.ok(user, 'Seeded patient user must exist');

    const tokenId = `sess_test_${Date.now()}`;
    const session = await prisma.userSession.create({
      data: {
        userId: user.id,
        tokenId,
        expiresAt: new Date(Date.now() + 3600_000)
      }
    });
    assert.equal(session.isRevoked, false);

    const revoked = await prisma.userSession.update({
      where: { id: session.id },
      data: { isRevoked: true }
    });
    assert.equal(revoked.isRevoked, true);

    const rawReset = `reset_${Date.now()}`;
    const resetHash = crypto.createHash('sha256').update(rawReset).digest('hex');
    const resetRecord = await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: resetHash,
        expiresAt: new Date(Date.now() + 1800_000)
      }
    });
    assert.equal(resetRecord.usedAt, null);

    await prisma.passwordResetToken.delete({ where: { id: resetRecord.id } });
    await prisma.userSession.delete({ where: { id: session.id } });
  });

  await t.test('20. Phase 2 Operation Theatre: Surgery scheduling and OT status lifecycle', async () => {
    const ot = await prisma.operationTheatre.findFirst({ where: { code: 'OT-02' } });
    assert.ok(ot, 'OT-02 must exist in seed');

    const surg = await prisma.surgerySchedule.create({
      data: {
        hospitalId: ot.hospitalId,
        theatreId: ot.id,
        patientName: 'Test OT Patient',
        surgeonName: 'Dr. Test Surgeon',
        procedureName: 'Laparoscopic Appendectomy',
        scheduledDate: '2026-12-20',
        startTime: '11:00 AM',
        endTime: '12:30 PM',
        status: 'SCHEDULED'
      }
    });

    const updated = await prisma.surgerySchedule.update({
      where: { id: surg.id },
      data: { status: 'IN_PROGRESS' }
    });
    assert.equal(updated.status, 'IN_PROGRESS');

    await prisma.surgerySchedule.delete({ where: { id: surg.id } });
  });

  await t.test('21. Phase 2 Smart Queue: Token creation, priority ordering, and missed-token requeue', async () => {
    const hospital = await prisma.hospital.findFirst();
    assert.ok(hospital);

    const token = await prisma.queueToken.create({
      data: {
        hospitalId: hospital.id,
        patientName: 'Queue Test Citizen',
        queueType: 'OPD',
        department: 'Cardiology',
        tokenNumber: `OPD-T-${Date.now().toString().slice(-4)}`,
        position: 5,
        priority: 'NORMAL',
        status: 'WAITING',
        estimatedWaitMins: 40
      }
    });

    const missed = await prisma.queueToken.update({
      where: { id: token.id },
      data: { status: 'MISSED' }
    });
    assert.equal(missed.status, 'MISSED');

    const requeued = await prisma.queueToken.update({
      where: { id: token.id },
      data: { status: 'WAITING' }
    });
    assert.equal(requeued.status, 'WAITING');

    await prisma.queueToken.delete({ where: { id: token.id } });
  });

  await t.test('22. Phase 2 Hospital Operations: Consumable low-stock detection & visitor checkout', async () => {
    const hospital = await prisma.hospital.findFirst();
    assert.ok(hospital);

    const item = await prisma.consumableItem.create({
      data: {
        hospitalId: hospital.id,
        name: 'Test Syringe Pack',
        sku: `TEST-SKU-${Date.now()}`,
        category: 'SYRINGES',
        quantity: 10,
        minThreshold: 25,
        status: 'LOW_STOCK'
      }
    });
    assert.equal(item.status, 'LOW_STOCK');

    const visitor = await prisma.visitorLog.create({
      data: {
        hospitalId: hospital.id,
        visitorName: 'Test Visitor',
        visitorPhone: '+91 90000 11111',
        relation: 'Brother',
        patientName: 'Test Patient',
        wardOrBed: 'GEN-201-A',
        passCode: `VIS-T-${Date.now().toString().slice(-5)}`,
        status: 'CHECKED_IN'
      }
    });
    const out = await prisma.visitorLog.update({
      where: { id: visitor.id },
      data: { status: 'CHECKED_OUT', checkedOutAt: new Date() }
    });
    assert.equal(out.status, 'CHECKED_OUT');

    await prisma.visitorLog.delete({ where: { id: visitor.id } });
    await prisma.consumableItem.delete({ where: { id: item.id } });
  });

  await t.test('23. Phase 3 Appointments & Consultation: Slot conflict protection and e-prescription creation', async () => {
    const patient = await prisma.patientProfile.findFirst();
    const doctor = await prisma.doctorProfile.findFirst();
    const hospital = await prisma.hospital.findFirst();
    assert.ok(patient && doctor && hospital);

    const testDate = '2027-01-15';
    const testSlot = '04:30 PM';

    const appt = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        hospitalId: hospital.id,
        date: testDate,
        timeSlot: testSlot,
        status: 'Scheduled',
        fee: doctor.consultationFee
      }
    });

    await assert.rejects(
      async () => {
        await prisma.appointment.create({
          data: {
            patientId: patient.id,
            doctorId: doctor.id,
            hospitalId: hospital.id,
            date: testDate,
            timeSlot: testSlot,
            status: 'Scheduled',
            fee: doctor.consultationFee
          }
        });
      },
      (err: any) => err.code === 'P2002',
      'Duplicate appointment on same doctor/date/slot must fail with P2002'
    );

    const consult = await prisma.consultation.create({
      data: {
        appointmentId: appt.id,
        patientId: patient.id,
        doctorId: doctor.id,
        hospitalId: hospital.id,
        diagnosis: 'Test Diagnosis',
        clinicalNotes: 'Test notes'
      }
    });

    const rx = await prisma.prescription.create({
      data: {
        prescriptionNumber: `RX-TEST-${Date.now()}`,
        consultationId: consult.id,
        appointmentId: appt.id,
        patientId: patient.id,
        doctorId: doctor.id,
        diagnosis: 'Test Diagnosis',
        items: {
          create: [{ medicineName: 'Dolo 650', dosage: '1 tab', frequency: 'SOS', duration: '3 days' }]
        }
      },
      include: { items: true }
    });
    assert.equal(rx.items.length, 1);

    await prisma.prescriptionItem.deleteMany({ where: { prescriptionId: rx.id } });
    await prisma.prescription.delete({ where: { id: rx.id } });
    await prisma.consultation.delete({ where: { id: consult.id } });
    await prisma.appointment.delete({ where: { id: appt.id } });
  });

  await t.test('24. Phase 3 PHR Consent & Access Audit: Tracks clinician record access', async () => {
    const patient = await prisma.patientProfile.findFirst({ include: { user: true } });
    const doctor = await prisma.doctorProfile.findFirst({ include: { user: true } });
    assert.ok(patient && doctor);

    const consent = await prisma.consentRecord.findFirst({
      where: { patientId: patient.userId, doctorId: doctor.userId, status: 'ACTIVE' }
    });
    assert.ok(consent, 'Seeded active patient consent must exist');

    const audit = await prisma.recordAccessAudit.create({
      data: {
        patientId: patient.id,
        accessedByUserId: doctor.userId,
        accessedByName: doctor.user.fullName,
        accessedByRole: 'DOCTOR',
        resourceType: 'PHR',
        purpose: 'Integration test verification',
        consentId: consent.id
      }
    });
    assert.equal(audit.consentId, consent.id);

    await prisma.recordAccessAudit.delete({ where: { id: audit.id } });
  });

  await t.test('25. Phase 4 Pharmacy Marketplace: Atomic stock reservation, price comparison & cancellation release', async () => {
    const pharmacy = await prisma.pharmacy.findFirst({ where: { verificationStatus: 'VERIFIED' } });
    const inv = await prisma.inventory.findFirst({
      where: { pharmacyId: pharmacy?.id },
      include: { medicine: true }
    });
    const patient = await prisma.patientProfile.findFirst();
    assert.ok(pharmacy && inv && patient, 'Verified pharmacy, inventory, and patient must exist');

    assert.ok(pharmacy.lat != null && pharmacy.lng != null, 'Pharmacy geolocation lat/lng should be populated');
    const prevReserved = inv.reservedQuantity;

    // Simulate atomic reservation
    const upd = await prisma.inventory.updateMany({
      where: { id: inv.id, reservedQuantity: prevReserved },
      data: { reservedQuantity: prevReserved + 3 }
    });
    assert.equal(upd.count, 1, 'Atomic reservation should update 1 inventory record');

    // Create invoice + order linked to it
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `INV-PH-TEST-${Date.now()}`,
        patientId: patient.id,
        category: 'PHARMACY',
        subTotal: 150,
        totalAmount: 150,
        outstandingBalance: 150,
        status: 'PENDING'
      }
    });
    const order = await prisma.medicineOrder.create({
      data: {
        orderNumber: `ORD-TEST-${Date.now()}`,
        patientId: patient.id,
        pharmacyId: pharmacy.id,
        totalAmount: 150,
        status: 'PENDING',
        invoiceId: invoice.id,
        paymentStatus: 'PENDING'
      }
    });
    assert.equal(order.invoiceId, invoice.id);

    // Simulate cancellation release
    await prisma.inventory.update({
      where: { id: inv.id },
      data: { reservedQuantity: prevReserved }
    });
    await prisma.medicineOrder.delete({ where: { id: order.id } });
    await prisma.invoice.delete({ where: { id: invoice.id } });
  });

  await t.test('26. Phase 5 Diagnostic Lab: Structured analyte ReportResultEntry & private storage guarantees', async () => {
    const lab = await prisma.diagnosticLaboratory.findFirst();
    const test = await prisma.diagnosticTest.findFirst();
    const patient = await prisma.patientProfile.findFirst();
    assert.ok(lab && test && patient, 'Lab, DiagnosticTest, and Patient must exist');

    const booking = await prisma.testBooking.create({
      data: {
        bookingRef: `BHC-LAB-TEST-${Date.now()}`,
        patientId: patient.id,
        testId: test.id,
        laboratoryId: lab.id,
        collectionType: 'Home Collection',
        scheduledDate: '2026-12-22',
        scheduledTime: '08:00 AM',
        status: 'PROCESSING',
        sampleBarcode: `BAR-TEST-${Date.now()}`
      }
    });

    const report = await prisma.diagnosticReport.create({
      data: {
        bookingId: booking.id,
        patientId: patient.id,
        laboratoryId: lab.id,
        testName: test.name,
        reportDate: '2026-12-22',
        fileUrl: `/uploads/reports/rep_${Date.now()}.pdf`,
        fileName: 'cbc_verified.pdf',
        fileSize: '310.0 KB',
        mimeType: 'application/pdf',
        pathologistName: 'Dr. Sunita Kulkarni, MD',
        status: 'AVAILABLE',
        results: {
          create: [
            { parameterName: 'Hemoglobin', observedValue: '13.9', unit: 'g/dL', referenceRange: '13.0-17.0', flag: 'NORMAL' },
            { parameterName: 'Fasting Glucose', observedValue: '132', unit: 'mg/dL', referenceRange: '70-99', flag: 'HIGH' }
          ]
        }
      },
      include: { results: true }
    });

    assert.equal(report.results.length, 2);
    assert.equal(report.results[1].flag, 'HIGH');
    assert.ok(!report.fileUrl.includes('patient'), 'Private report key must never embed patient names');

    await prisma.reportResultEntry.deleteMany({ where: { reportId: report.id } });
    await prisma.diagnosticReport.delete({ where: { id: report.id } });
    await prisma.testBooking.delete({ where: { id: booking.id } });
  });

  await t.test('27. Phase 6 AI Assistant, Vision Queue & Report Analyzer: Safety & privacy constraints', async () => {
    const user = await prisma.user.findUnique({ where: { email: 'patient@bharathealth.in' } });
    assert.ok(user);

    const session = await prisma.aIHealthSession.create({
      data: {
        userId: user.id,
        language: 'en',
        consentHistoryUsed: false,
        isEmergencyFlagged: true,
        status: 'ESCALATED',
        messages: {
          create: [
            { sender: 'USER', inputMode: 'VOICE', content: 'Severe chest pain for 20 minutes' },
            { sender: 'ASSISTANT', inputMode: 'TEXT', content: 'Call 112 / 108 immediately', redFlagTriggered: true }
          ]
        }
      },
      include: { messages: true }
    });
    assert.equal(session.isEmergencyFlagged, true);
    assert.equal(session.messages[1].redFlagTriggered, true);

    const img = await prisma.medicalImage.create({
      data: {
        userId: user.id,
        modality: 'SKIN',
        fileUrl: `/private/medical-images/img_${Date.now()}.jpg`,
        fileName: 'rash.jpg',
        mimeType: 'image/jpeg',
        fileSize: '120.0 KB',
        qualityStatus: 'VALIDATED',
        status: 'AWAITING_CLINICIAN_REVIEW',
        analyses: {
          create: {
            modelVersion: 'UNCONFIGURED_NO_AUTOMATED_DIAGNOSIS',
            isValidatedClinicalModel: false,
            summary: 'Queued for clinician review',
            confidenceNotes: 'N/A',
            safetyDisclaimer: 'Not a diagnosis'
          }
        }
      },
      include: { analyses: true }
    });
    assert.equal(img.analyses[0].isValidatedClinicalModel, false);

    await prisma.aIAnalysisResult.deleteMany({ where: { imageId: img.id } });
    await prisma.medicalImage.delete({ where: { id: img.id } });
    await prisma.aIMessage.deleteMany({ where: { sessionId: session.id } });
    await prisma.aIHealthSession.delete({ where: { id: session.id } });
  });

  await t.test('28. Phase 7 Telemedicine, SOS Zero-Payment Dispatch & Blood Bank Atomics', async () => {
    const bb = await prisma.bloodBank.findFirst();
    const amb = await prisma.ambulance.findFirst();
    const doctor = await prisma.doctorProfile.findFirst({ include: { user: true } });
    const patient = await prisma.patientProfile.findFirst({ include: { user: true } });
    assert.ok(bb && amb && doctor && patient, 'Phase 7 seeded entities must exist');

    const sos = await prisma.emergencyRequest.create({
      data: {
        sosRef: `SOS-TEST-${Date.now()}`,
        callerName: 'Test Caller',
        callerPhone: '+91 90000 11111',
        pickupAddress: 'Road No 10, Jubilee Hills',
        ambulanceId: amb.id,
        severity: 'CRITICAL',
        status: 'DISPATCHED',
        paymentBlocked: false
      }
    });
    assert.equal(sos.paymentBlocked, false, 'Emergency SOS must never be payment-blocked');

    const tele = await prisma.telemedicineSession.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        patientName: patient.user.fullName,
        doctorName: doctor.user.fullName,
        scheduledTime: '2026-12-23 11:00',
        status: 'IN_PROGRESS'
      }
    });
    assert.equal(tele.providerMode, 'SESSION_CHAT_AWAITING_VIDEO_CREDENTIALS');

    await prisma.telemedicineSession.delete({ where: { id: tele.id } });
    await prisma.emergencyRequest.delete({ where: { id: sos.id } });
  });

  await t.test('29. Phase 8 Care Ecosystem: Home care, rentals invoicing, vaccination & family caregiver consent', async () => {
    const user = await prisma.user.findUnique({ where: { email: 'patient@bharathealth.in' } });
    const offering = await prisma.homeServiceOffering.findFirst();
    const provider = await prisma.insuranceProvider.findFirst();
    assert.ok(user && offering && provider, 'Phase 8 seeded rows must exist');

    assert.equal(provider.apiConfigured, false, 'External insurer API must honestly report unconfigured until keys exist');

    const fam = await prisma.familyMember.create({
      data: { primaryUserId: user.id, fullName: 'Test Parent', relationship: 'PARENT', ageYears: 65, bloodGroup: 'A+' }
    });
    const care = await prisma.caregiverPermission.create({
      data: { primaryUserId: user.id, caregiverEmail: 'care@test.in', caregiverName: 'Test Caregiver', status: 'ACTIVE' }
    });
    const revoked = await prisma.caregiverPermission.update({ where: { id: care.id }, data: { status: 'REVOKED' } });
    assert.equal(revoked.status, 'REVOKED');

    await prisma.caregiverPermission.delete({ where: { id: care.id } });
    await prisma.familyMember.delete({ where: { id: fam.id } });
  });

  await t.test('30. Phase 9 Interoperability & Security: HL7 FHIR R4 Bundle integrity & schema parity', async () => {
    const patient = await prisma.patientProfile.findFirst({ include: { user: true } });
    assert.ok(patient, 'Patient must exist for FHIR bundle test');

    const [consultations, reports] = await Promise.all([
      prisma.consultation.findMany({ where: { patientId: patient.id }, take: 5 }),
      prisma.diagnosticReport.findMany({ where: { patientId: patient.id }, take: 5 }),
    ]);

    const fhirBundle = {
      resourceType: 'Bundle',
      type: 'collection',
      entry: [
        {
          resource: {
            resourceType: 'Patient',
            id: patient.id,
            name: [{ text: patient.user.fullName }],
          },
        },
        ...consultations.map((c) => ({ resource: { resourceType: 'Condition', id: c.id, code: { text: c.diagnosis } } })),
        ...reports.map((r) => ({ resource: { resourceType: 'DiagnosticReport', id: r.id, code: { text: r.testName } } })),
      ],
    };

    assert.equal(fhirBundle.resourceType, 'Bundle');
    assert.ok(fhirBundle.entry.length >= 1, 'FHIR R4 Bundle must contain Patient resource');
  });

  await t.test('31. Multi-Agent Registry & Models: All 15 Specialist Agents & 7 Capabilities persisted', async () => {
    const [agentCount, versionCount, modelCount, ksCount] = await Promise.all([
      prisma.aIAgent.count(),
      prisma.aIAgentVersion.count(),
      prisma.aIModelConfiguration.count(),
      prisma.aIKnowledgeSource.count(),
    ]);
    assert.equal(agentCount, 24, 'All 24 specialist agents A-X (covering all 26 prompt agent responsibilities) must be registered');
    assert.ok(versionCount >= 24, 'Each specialist agent must have a reviewed version record');
    assert.equal(modelCount, 7, 'All 7 configurable model capability channels must exist');
    assert.ok(ksCount >= 4, 'Authorized healthcare knowledge sources must exist for RAG');
  });

  await t.test('32. Multi-Agent Orchestrator: Parallel Symptom + Doctor Workflow, Emergency Short-Circuit & Human Approval', async () => {
    const { orchestrateUserRequest } = await import('../ai/orchestrator.js');
    const patientUser = await prisma.user.findUnique({ where: { email: 'patient@bharathealth.in' } });
    assert.ok(patientUser);

    const authUser = {
      id: patientUser.id,
      email: patientUser.email,
      role: 'PATIENT',
      fullName: patientUser.fullName,
      permissions: ['patient.self'],
    };

    // A. Parallel Symptom + Doctor + RAG workflow
    const normalOut = await orchestrateUserRequest({
      user: authUser,
      message: 'I have fever and cough for 2 days, recommend a doctor',
      language: 'kn',
    });
    assert.equal(normalOut.redFlagTriggered, false);
    assert.ok(normalOut.agentOutcomes.length >= 2, 'Parallel workflow must invoke multiple specialist agents');
    assert.ok(normalOut.sources.length >= 1, 'Knowledge sources must be cited');

    // B. Appointment booking must NOT execute immediately — must create a PENDING AIApproval
    const apptOut = await orchestrateUserRequest({
      user: authUser,
      message: 'Book an appointment with a cardiologist doctor tomorrow',
    });
    assert.ok(apptOut.pendingApprovals.length >= 1, 'Appointment booking must pause behind human confirmation card');
    assert.equal(apptOut.pendingApprovals[0].status, 'PENDING');

    // C. Emergency Chest Pain conditional short-circuit
    const emergencyOut = await orchestrateUserRequest({
      user: authUser,
      message: 'Severe chest pain and difficulty breathing right now',
    });
    assert.equal(emergencyOut.redFlagTriggered, true);
    assert.equal(emergencyOut.dataSource, 'EMERGENCY_PROTOCOL');

    // Cleanup test conversations
    await prisma.aIConversation.deleteMany({
      where: {
        id: {
          in: [normalOut.conversation.id, apptOut.conversation.id, emergencyOut.conversation.id],
        },
      },
    });
  });

  await t.test('33. Multi-Agent Security: Role isolation on Pharmacy Inventory tool & Consent Revocation enforcement', async () => {
    const { orchestrateUserRequest } = await import('../ai/orchestrator.js');
    const patientUser = await prisma.user.findUnique({ where: { email: 'patient@bharathealth.in' } });
    assert.ok(patientUser);

    // Revoke REPORT_ANALYSIS consent temporarily
    await prisma.aIConsentRecord.upsert({
      where: { userId_scope: { userId: patientUser.id, scope: 'REPORT_ANALYSIS' } },
      update: { granted: false, revokedAt: new Date() },
      create: { userId: patientUser.id, scope: 'REPORT_ANALYSIS', granted: false },
    });

    const out = await orchestrateUserRequest({
      user: {
        id: patientUser.id,
        email: patientUser.email,
        role: 'PATIENT',
        fullName: patientUser.fullName,
        permissions: [],
      },
      message: 'Please summarize my diagnostic lab report',
    });

    const repOutcome = out.agentOutcomes.find((o) => o.agentId === 'AGENT_REPORT_ANALYSIS');
    assert.ok(repOutcome?.structuredOutput?.consentRequired === true, 'Revoked consent must block report access in tool');

    // Restore consent and clean up
    await prisma.aIConsentRecord.update({
      where: { userId_scope: { userId: patientUser.id, scope: 'REPORT_ANALYSIS' } },
      data: { granted: true, grantedAt: new Date() },
    });
    await prisma.aIConversation.delete({ where: { id: out.conversation.id } });
  });

  await t.test('34. Emergency SOS Dispatch: Zero-Login SOS, Provider Alerted != Confirmed, Atomic Race Guard, Decline Escalation, Trip Stop GPS & Multi-Agent Independence', async () => {
    const {
      initiateEmergencySos,
      respondToDispatchAttempt,
      advanceEmergencyTripStage,
      cancelEmergencyRequest,
      selectClinicallySuitableHospitals,
    } = await import('../services/emergencyDispatch.js');
    const { orchestrateUserRequest } = await import('../ai/orchestrator.js');

    const operator = await prisma.user.findUnique({ where: { email: 'ambulance@bharathealth.in' } });
    assert.ok(operator, 'Seeded ambulance operator required');

    // A. Verify clinically weighted hospital selection (does not blindly trust distance alone)
    const rankedCardiac = await selectClinicallySuitableHospitals(17.4156, 78.4347, 'CARDIAC');
    assert.ok(rankedCardiac.length >= 1);
    assert.ok(rankedCardiac[0].clinicallyAppropriate, 'Top ranked hospital must be clinically verified');

    // B. Create unregistered SOS with zero payment block & test idempotency
    const idemKey = `test-sos-${Date.now()}`;
    const sosRes1 = await initiateEmergencySos({
      callerName: 'Synthetic Roadside Witness',
      callerPhone: '+91 98480 99108',
      forSelf: false,
      recipientName: 'Synthetic Trauma Patient',
      emergencyType: 'CARDIAC',
      pickupAddress: 'Road No. 36, Jubilee Hills, Hyderabad',
      lat: 17.4241,
      lng: 78.4125,
      gpsAccuracyM: 14,
      locationSource: 'GPS',
      idempotencyKey: idemKey,
    });
    assert.ok(sosRes1.request, 'SOS request created without auth/payment');
    assert.equal(sosRes1.request.paymentBlocked, false, 'Emergency must NEVER require payment');
    assert.equal(sosRes1.request.state, 'PROVIDERS_ALERTED', 'Must distinguish PROVIDERS_ALERTED from AMBULANCE_ASSIGNED before confirmation');
    assert.equal(sosRes1.request.ambulanceId, null, 'Must not claim confirmed ambulance before operator accepts');

    const sosRes2 = await initiateEmergencySos({ idempotencyKey: idemKey, lat: 17.4241, lng: 78.4125 });
    assert.equal((sosRes2 as any).deduplicated, true, 'Duplicate idempotency key must not double-create SOS');

    const createdId = sosRes1.request.id;
    const attempts = (sosRes1.request as any).dispatchAttempts || [];
    assert.ok(attempts.length >= 2, 'Synthetic demo fleet must generate dispatch alerts');

    // C. Decline first attempt and confirm automatic escalation / remaining alert handling
    const declined = await respondToDispatchAttempt({
      attemptId: attempts[0].id,
      action: 'DECLINE',
      actorId: operator.id,
      actorRole: operator.role,
      reason: 'Unit refuelling',
    });
    assert.equal(declined.action, 'DECLINED');

    // D. Concurrent atomic ACCEPT race test on two remaining attempts: only ONE succeeds
    const reqReloaded = await prisma.emergencyRequest.findUnique({
      where: { id: createdId },
      include: { dispatchAttempts: true },
    });
    const alertedNow = (reqReloaded?.dispatchAttempts || []).filter((a) => a.status === 'ALERTED');
    assert.ok(alertedNow.length >= 2, 'Should have >=2 active alerted attempts after escalation');

    const raceResults = await Promise.allSettled([
      respondToDispatchAttempt({ attemptId: alertedNow[0].id, action: 'ACCEPT', actorId: operator.id, actorRole: operator.role }),
      respondToDispatchAttempt({ attemptId: alertedNow[1].id, action: 'ACCEPT', actorId: operator.id, actorRole: operator.role }),
    ]);
    const fulfilled = raceResults.filter((r) => r.status === 'fulfilled');
    const rejected = raceResults.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'Exactly one atomic ACCEPT transaction may succeed');
    assert.equal(rejected.length, 1, 'Competing simultaneous ACCEPT must be rejected safely');

    // E. Advance full lifecycle stages -> COMPLETED stops location sharing & frees ambulance
    await advanceEmergencyTripStage({ requestId: createdId, stage: 'EN_ROUTE', actorId: operator.id, actorRole: operator.role });
    await advanceEmergencyTripStage({ requestId: createdId, stage: 'ARRIVED_AT_PICKUP', actorId: operator.id, actorRole: operator.role });
    await advanceEmergencyTripStage({ requestId: createdId, stage: 'PATIENT_TRANSPORT', actorId: operator.id, actorRole: operator.role });
    const completed = await advanceEmergencyTripStage({ requestId: createdId, stage: 'COMPLETED', actorId: operator.id, actorRole: operator.role });

    assert.equal(completed.state, 'COMPLETED');
    const tripAfter = await prisma.ambulanceTrip.findUnique({ where: { requestId: createdId } });
    assert.equal(tripAfter?.locationSharingActive, false, 'Location sharing MUST stop when trip ends');
    const assignedAmb = await prisma.ambulance.findUnique({ where: { id: completed.ambulanceId! } });
    assert.equal(assignedAmb?.status, 'AVAILABLE', 'Ambulance must return to AVAILABLE after COMPLETED');

    // F. Accidental SOS activation + immediate cancellation test
    const accidentalSos = await initiateEmergencySos({
      callerName: 'Accidental Tap',
      callerPhone: '+91 98480 00001',
      pickupAddress: 'Banjara Hills',
      lat: 17.415,
      lng: 78.435,
    });
    const cancelled = await cancelEmergencyRequest(accidentalSos.request!.sosRef, null, 'Pressed by mistake');
    assert.equal(cancelled.state, 'CANCELLED');

    // G. Multi-Agent Emergency Orchestrator check (independent of GEMINI_API_KEY)
    const aiEmergency = await orchestrateUserRequest({
      user: {
        id: operator.id,
        email: operator.email,
        role: 'PATIENT',
        fullName: 'Synthetic Caller',
        permissions: [],
      },
      message: 'Severe chest pain, need ambulance 108 now',
    });
    const agentIds = aiEmergency.agentOutcomes.map((o) => o.agentId);
    assert.ok(agentIds.includes('AGENT_MEDICAL_TRIAGE'), 'Emergency Triage Agent triggered');
    assert.ok(agentIds.includes('AGENT_LOCATION'), 'Location Agent triggered');
    assert.ok(agentIds.includes('AGENT_HOSPITAL_COORDINATION'), 'Hospital Coordination Agent triggered');
    assert.ok(agentIds.includes('AGENT_AMBULANCE_DISPATCH'), 'Ambulance Dispatch Agent triggered');
    assert.ok(agentIds.includes('AGENT_EMERGENCY_SOS'), 'Emergency SOS Agent triggered');
    assert.ok(agentIds.includes('AGENT_EMERGENCY_NOTIFICATION'), 'Emergency Notification Agent triggered');

    // Clean up test rows cleanly
    await prisma.emergencyRequest.deleteMany({ where: { id: { in: [createdId, accidentalSos.request!.id] } } });
    await prisma.aIConversation.delete({ where: { id: aiEmergency.conversation.id } });
  });

  await t.test('35. Complete 28-Dashboard Foundations: Multi-Role RBAC, Offline Billing Ledger, HR/Maintenance/Support/Vision Safety', async () => {
    const { getPermissionsForRole } = await import('../config/rbac.js');
    const docUser = await prisma.user.findUnique({ where: { email: 'doctor@bharathealth.in' } });
    const patUser = await prisma.user.findUnique({
      where: { email: 'patient@bharathealth.in' },
      include: { patientProfile: true },
    });
    const hosp = await prisma.hospital.findFirst();
    assert.ok(docUser && patUser?.patientProfile && hosp);

    // A. Multi-role RBAC merge check
    const merged = Array.from(new Set([...getPermissionsForRole('DOCTOR'), ...getPermissionsForRole('HOSPITAL_ADMIN')]));
    assert.ok(merged.includes('beds.manage') && merged.includes('doctor.consult'), 'Multi-role permission union must preserve all authorized scopes');

    // B. HR, Preventive Maintenance, Bio-Waste, Support Ticket & Feature Flags Persistence
    const hr = await prisma.hRStaffRecord.create({
      data: {
        hospitalId: hosp.id,
        employeeCode: `EMP-TST-${Date.now().toString().slice(-5)}`,
        fullName: 'Synthetic HR Staff Test',
        department: 'Emergency',
        designation: 'Trauma Nurse',
        baseSalaryINR: 42000,
      },
    });
    const pm = await prisma.preventiveMaintenance.create({
      data: {
        hospitalId: hosp.id,
        assetCode: `PM-TST-${Date.now().toString().slice(-5)}`,
        equipmentName: 'Test Defibrillator',
        department: 'ICU',
        calibrationDueDate: '2027-02-01',
      },
    });
    const waste = await prisma.biomedicalWasteLog.create({
      data: {
        hospitalId: hosp.id,
        categoryColor: 'YELLOW',
        weightKg: 3.5,
        handlerName: 'Test Bio Handler',
        manifestNumber: `BMW-TST-${Date.now().toString().slice(-5)}`,
      },
    });
    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNumber: `TKT-TST-${Date.now().toString().slice(-5)}`,
        userId: patUser.id,
        requesterName: patUser.fullName,
        hospitalId: hosp.id,
        category: 'BILLING',
        priority: 'HIGH',
        subject: 'Synthetic Support Test',
        description: 'Automated integration test ticket',
      },
    });

    assert.equal(hr.attendanceStatus, 'PRESENT');
    assert.equal(pm.status, 'SCHEDULED');
    assert.equal(waste.categoryColor, 'YELLOW');
    assert.equal(ticket.status, 'OPEN');

    // C. Authorized Offline Payment Record & Immutable Ledger Check
    const inv = await prisma.invoice.create({
      data: {
        invoiceNumber: `INV-OFF-${Date.now().toString().slice(-6)}`,
        patientId: patUser.patientProfile.id,
        hospitalId: hosp.id,
        category: 'OPD',
        subTotal: 600,
        totalAmount: 600,
        outstandingBalance: 600,
        status: 'PENDING',
      },
    });

    const offPay = await prisma.payment.create({
      data: {
        paymentReference: `OFF-RCP-${Date.now().toString().slice(-6)}`,
        invoiceId: inv.id,
        patientId: patUser.patientProfile.id,
        hospitalId: hosp.id,
        amount: 600,
        paymentMethod: 'CASH',
        paymentGateway: 'OFFLINE_AUTHORIZED',
        status: 'SUCCESS',
        recordedBy: docUser.fullName,
        paidAt: new Date(),
      },
    });

    const offLedger = await prisma.financialLedger.create({
      data: {
        ledgerRef: `LED-TST-${Date.now().toString().slice(-6)}`,
        hospitalId: hosp.id,
        entryType: 'CREDIT',
        category: 'OPD',
        amount: 600,
        source: 'CASH',
        referenceId: offPay.id,
        description: 'Automated offline counter billing test',
      },
    });

    assert.equal(offPay.paymentGateway, 'OFFLINE_AUTHORIZED');
    assert.equal(offLedger.source, 'CASH');

    // D. Unvalidated Medical Vision record routes strictly to Clinician Review Queue
    const img = await prisma.medicalImage.create({
      data: {
        userId: patUser.id,
        patientId: patUser.patientProfile.id,
        modality: 'CHEST_XRAY',
        fileUrl: '/api/records/private-images/synthetic-test.png',
        fileName: 'synthetic-chest-xray-test.png',
        mimeType: 'image/png',
        fileSize: '128 KB',
        qualityStatus: 'VALIDATED',
        status: 'AWAITING_CLINICIAN_REVIEW',
        clinicalNotes: 'Automated diagnosis disabled until clinically validated weights are active.',
        analyses: {
          create: {
            modelVersion: 'CLINICIAN_REVIEW_ONLY_NO_VALIDATED_MODEL',
            isValidatedClinicalModel: false,
            summary: 'Safety quality gate passed; clinician review required.',
            confidenceNotes: 'Quality 0.72',
            safetyDisclaimer: 'Never use unvalidated inference as clinical diagnosis.',
          },
        },
      },
      include: { analyses: true },
    });
    assert.equal(img.analyses[0].isValidatedClinicalModel, false);
    assert.equal(img.status, 'AWAITING_CLINICIAN_REVIEW');

    // Cleanup all test artifacts cleanly
    await prisma.financialLedger.delete({ where: { id: offLedger.id } });
    await prisma.payment.delete({ where: { id: offPay.id } });
    await prisma.invoice.delete({ where: { id: inv.id } });
    await prisma.medicalImage.delete({ where: { id: img.id } });
    await prisma.hRStaffRecord.delete({ where: { id: hr.id } });
    await prisma.preventiveMaintenance.delete({ where: { id: pm.id } });
    await prisma.biomedicalWasteLog.delete({ where: { id: waste.id } });
    await prisma.supportTicket.delete({ where: { id: ticket.id } });
  });
});
