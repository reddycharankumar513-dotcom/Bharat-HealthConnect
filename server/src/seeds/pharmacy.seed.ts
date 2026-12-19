import { compactDateStr, dateOffsetStr, SeedContext, seedCollection, syncCounterFloor } from './seedUtils.js';

const CORE_MED_BASES = [
  { name: 'Paracetamol 650mg Tablet', generic: 'Acetaminophen', category: 'Analgesics', form: 'Tablet', mfg: 'Micro Labs (Demo)', price: 32, rxReq: false },
  { name: 'Metformin 500mg SR Tablet', generic: 'Metformin Hydrochloride', category: 'Antidiabetic', form: 'Tablet', mfg: 'USV Pharma (Demo)', price: 48, rxReq: true },
  { name: 'Telmisartan 40mg Tablet', generic: 'Telmisartan', category: 'Cardiology', form: 'Tablet', mfg: 'Glenmark (Demo)', price: 118, rxReq: true },
  { name: 'Atorvastatin 10mg Tablet', generic: 'Atorvastatin Calcium', category: 'Lipid Lowering', form: 'Tablet', mfg: 'Sun Pharma (Demo)', price: 96, rxReq: true },
  { name: 'Pantoprazole 40mg Tablet', generic: 'Pantoprazole Sodium', category: 'Gastroenterology', form: 'Tablet', mfg: 'Alkem (Demo)', price: 84, rxReq: false },
  { name: 'Cetirizine 10mg Tablet', generic: 'Cetirizine Dihydrochloride', category: 'Antihistamine', form: 'Tablet', mfg: 'Dr. Reddys (Demo)', price: 24, rxReq: false },
  { name: 'Amoxicillin Clavulanate 625mg', generic: 'Amoxicillin + Clavulanic Acid', category: 'Antibiotics', form: 'Tablet', mfg: 'GSK Demo', price: 210, rxReq: true },
  { name: 'Levothyroxine 50mcg Tablet', generic: 'Levothyroxine Sodium', category: 'Endocrine', form: 'Tablet', mfg: 'Abbott Demo', price: 135, rxReq: true },
  { name: 'Azithromycin 500mg Tablet', generic: 'Azithromycin', category: 'Antibiotics', form: 'Tablet', mfg: 'Cipla (Demo)', price: 120, rxReq: true },
  { name: 'Vitamin D3 60000 IU Capsule', generic: 'Cholecalciferol', category: 'Supplements', form: 'Capsule', mfg: 'Mankind (Demo)', price: 110, rxReq: false },
];

const PHARMA_CITIES = [
  { city: 'Hyderabad', state: 'Telangana' },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  { city: 'Vijayawada', state: 'Andhra Pradesh' },
  { city: 'Tirupati', state: 'Andhra Pradesh' },
  { city: 'Bengaluru', state: 'Karnataka' },
  { city: 'Guntur', state: 'Andhra Pradesh' },
];

export async function seedPharmacyEcosystem(ctx: SeedContext): Promise<void> {
  // 1. Seed 15 fictional pharmacies
  const pharmacyPayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.counts.pharmacies; i++) {
    const num = i + 1;
    const loc = PHARMA_CITIES[i % PHARMA_CITIES.length];
    pharmacyPayloads.push({
      id: i === 0 ? 'seed-pharm-001' : `seed-pharm-${String(num).padStart(3, '0')}`,
      name: i === 0 ? 'Sanjeevani JanAushadhi Demo Pharmacy' : `${loc.city} CarePlus Demo Pharmacy #${num}`,
      licenseNumber: i === 0 ? 'TS-HYD-PH-2023-991' : `DEMO-DL-${2020 + (i % 5)}-${String(100 + num)}`,
      address: `Shop ${10 + num}, Health Plaza Road, ${loc.city}`,
      city: loc.city,
      state: loc.state,
      phone: `+91 40 2335 ${String(1000 + num)}`,
      operatingHours: '08:00 AM - 10:30 PM',
      verificationStatus: 'VERIFIED',
      rating: Number((4.5 + (i % 5) * 0.1).toFixed(1)),
      deliveryAvailable: true,
      serviceRadiusKm: 15,
      lat: 17.385 + (i % 6) * 0.04,
      lng: 78.4867 + (i % 6) * 0.04,
      isSyntheticDemo: true,
    });
  }
  ctx.pharmacies = await seedCollection(ctx, 'Pharmacies', 'pharmacy', pharmacyPayloads);

  // Link primary pharmacist & pharmacy admin to first pharmacy
  const primaryPharm = ctx.pharmacies[0];
  const pharmUsers = [ctx.coreUsers['pharmacy@bharathealth.in'], ctx.coreUsers['pharmacy.admin@bharathealth.in']].filter(Boolean);
  if (primaryPharm && pharmUsers.length > 0) {
    await seedCollection(
      ctx,
      'Pharmacies',
      'pharmacistProfile',
      pharmUsers.map((u, idx) => ({
        id: `seed-phprof-${idx + 1}`,
        userId: u.id,
        pharmacyId: primaryPharm.id,
        licenseNumber: `PCI-DEMO-${2021 + idx}-880${idx}`,
        isSyntheticDemo: true,
      }))
    );
  }

  // 2. Seed 100 medicine catalog entries
  const medicinePayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.counts.medicines; i++) {
    const base = CORE_MED_BASES[i % CORE_MED_BASES.length];
    const variantIdx = Math.floor(i / CORE_MED_BASES.length);
    const medName = variantIdx === 0 ? base.name : `${base.name.split(' ')[0]} Variant-${variantIdx + 1} (${base.form})`;
    medicinePayloads.push({
      id: `seed-med-${String(i + 1).padStart(3, '0')}`,
      name: medName,
      genericName: base.generic,
      category: base.category,
      dosageForm: base.form,
      strength: base.name.match(/\d+(mg|mcg|IU)/i)?.[0] || '500mg',
      manufacturer: base.mfg,
      unitPrice: base.price + variantIdx * 8,
      suggestedReorderQty: 60 + (i % 4) * 20,
      isPrescriptionRequired: base.rxReq,
      isSyntheticDemo: true,
    });
  }
  ctx.medicines = await seedCollection(ctx, 'Medicine Catalog', 'medicine', medicinePayloads);

  // 3. Seed pharmacy inventory summaries (100+) covering available, low stock, out of stock
  const invPayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.medicines.length; i++) {
    const med = ctx.medicines[i];
    const pharm = ctx.pharmacies[i % ctx.pharmacies.length];
    // Guarantee primary pharmacy holds all 10 core medicines with generous active stock for dispensing demos!
    const targetPharm = i < CORE_MED_BASES.length ? primaryPharm : pharm;
    const scenarioMod = i < CORE_MED_BASES.length ? 0 : i % 7;
    const totalQty = scenarioMod === 5 ? 0 : scenarioMod === 4 ? 12 : 120 + (i % 5) * 40;
    const threshold = 25;
    const status = totalQty === 0 ? 'OUT_OF_STOCK' : totalQty <= threshold ? 'LOW_STOCK' : 'IN_STOCK';

    invPayloads.push({
      id: `seed-inv-${String(i + 1).padStart(3, '0')}`,
      pharmacyId: targetPharm.id,
      medicineId: med.id,
      totalQuantity: totalQty,
      reservedQuantity: scenarioMod === 3 ? 10 : 0,
      lowStockThreshold: threshold,
      status,
      isSyntheticDemo: true,
    });
  }
  ctx.inventories = await seedCollection(ctx, 'Pharmacy Inventory', 'inventory', invPayloads);

  // 4. Seed 250 inventory batches covering available, low stock, out of stock, near-expiry, expired, recalled, reserved scenarios
  const batchPayloads: Record<string, any>[] = [];
  const defaultSupId = ctx.suppliers[0]?.id || 'seed-sup-001';
  for (let i = 0; i < ctx.counts.batches; i++) {
    const inv = ctx.inventories[i % ctx.inventories.length];
    const med = ctx.medicines[i % ctx.medicines.length];
    const isCoreActive = i < CORE_MED_BASES.length;
    const scenario = isCoreActive ? 'ACTIVE' : i % 7;

    let expiryDate = dateOffsetStr(420 + (i % 200));
    let mfgDate = dateOffsetStr(-180 - (i % 90));
    let isRecalled = false;
    let qty = 80 + (i % 4) * 30;
    let reservedQty = 0;

    if (scenario === 1) {
      qty = 8; // Low stock
    } else if (scenario === 2) {
      qty = 0; // Out of stock
    } else if (scenario === 3) {
      expiryDate = dateOffsetStr(20); // Near expiry (< 30 days)
      qty = 35;
    } else if (scenario === 4) {
      expiryDate = dateOffsetStr(-45); // Expired stock (dispensing blocked)
      qty = 25;
    } else if (scenario === 5) {
      isRecalled = true; // Recalled batch (dispensing blocked)
      qty = 18;
    } else if (scenario === 6) {
      reservedQty = 10; // Reserved stock
    }

    const bNum = `B-${2026}-${String(i + 1).padStart(4, '0')}`;
    batchPayloads.push({
      id: `seed-batch-${String(i + 1).padStart(3, '0')}`,
      pharmacyId: inv.pharmacyId,
      medicineId: inv.medicineId,
      inventoryId: inv.id,
      supplierId: defaultSupId,
      batchNumber: bNum,
      qrCodeValue: `BHC-QR-DEMO-${String(i + 1).padStart(4, '0')}`,
      sku: `SKU-DEMO-${String(i + 1).padStart(4, '0')}`,
      quantity: qty,
      reservedQuantity: reservedQty,
      unitPrice: med.unitPrice || 50,
      manufacturingDate: mfgDate,
      expiryDate,
      isRecalled,
      recallReason: isRecalled ? 'Synthetic stability test recall notice' : null,
      isSyntheticDemo: true,
    });
  }
  ctx.batches = await seedCollection(ctx, 'Medicine Batches', 'medicineBatch', batchPayloads);

  // 5. Seed 80 medicine orders
  const orderPayloads: Record<string, any>[] = [];
  const orderStatuses = ['DELIVERED', 'PROCESSING', 'ORDER_PLACED', 'IN_TRANSIT', 'CANCELLED'];
  for (let i = 0; i < ctx.counts.medicineOrders; i++) {
    const num = i + 1;
    const patUser = ctx.patientUsers[i % ctx.patientUsers.length];
    const pharm = ctx.pharmacies[i % ctx.pharmacies.length];
    const med = ctx.medicines[i % ctx.medicines.length];
    const qty = 1 + (i % 4);
    orderPayloads.push({
      id: `seed-mord-${String(num).padStart(3, '0')}`,
      orderNumber: `BHC-ORD-2026-${String(num).padStart(5, '0')}`,
      patientId: patUser.id,
      pharmacyId: pharm.id,
      totalAmount: Number(((med.unitPrice || 50) * qty).toFixed(2)),
      deliveryType: i % 3 === 0 ? 'PICKUP' : 'HOME_DELIVERY',
      deliveryAddress: i % 3 === 0 ? pharm.address : `Demo Home Address #${num}, ${pharm.city}`,
      status: orderStatuses[i % orderStatuses.length],
      notes: 'Synthetic pharmacy order fixture',
      isSyntheticDemo: true,
    });
  }
  ctx.medicineOrders = await seedCollection(ctx, 'Medicine Orders', 'medicineOrder', orderPayloads);

  // 6. Seed 60 dispensing transactions (linked to dispensed prescriptions)
  const dispTarget = Math.min(ctx.counts.dispensings, ctx.prescriptions.length);
  const dispPayloads: Record<string, any>[] = [];
  const txLedgerPayloads: Record<string, any>[] = [];
  const pharmacist = ctx.coreUsers['pharmacy@bharathealth.in'];

  for (let i = 0; i < dispTarget; i++) {
    const num = i + 1;
    const rx = ctx.prescriptions[i];
    const batch = ctx.batches[i % CORE_MED_BASES.length];
    const compact = compactDateStr(dateOffsetStr(-1 - (i % 20)));
    const dispNum = `BHC-DSP-${compact}-${String(num).padStart(6, '0')}`;
    dispPayloads.push({
      id: `seed-dsp-${String(num).padStart(3, '0')}`,
      dispenseNumber: dispNum,
      prescriptionId: rx.id,
      pharmacyId: primaryPharm.id,
      patientId: rx.patientId,
      pharmacistId: pharmacist?.id || 'SYSTEM_SEEDER',
      pharmacistName: pharmacist?.fullName || 'Demo Pharmacist',
      totalAmount: 180 + (i % 5) * 45,
      status: rx.status === 'PARTIALLY_DISPENSED' ? 'PARTIAL' : 'COMPLETED',
      itemsSummary: JSON.stringify([{ batchNumber: batch.batchNumber, qty: 5 }]),
      isSyntheticDemo: true,
    });

    txLedgerPayloads.push({
      id: `seed-invtx-${String(num).padStart(3, '0')}`,
      transactionRef: dispNum,
      pharmacyId: primaryPharm.id,
      medicineName: ctx.medicines[i % CORE_MED_BASES.length].name,
      batchNumber: batch.batchNumber,
      batchId: batch.id,
      quantityBefore: 100,
      quantityChange: -5,
      quantityAfter: 95,
      source: 'PRESCRIPTION_DISPENSE',
      staffId: pharmacist?.id || 'SYSTEM_SEEDER',
      staffName: pharmacist?.fullName || 'Demo Pharmacist',
      status: 'COMPLETED',
      notes: `Dispensed against ${rx.prescriptionNumber}`,
      isSyntheticDemo: true,
    });
  }

  ctx.dispensings = await seedCollection(ctx, 'Dispensing Transactions', 'dispensingRecord', dispPayloads);
  await seedCollection(ctx, 'Inventory Ledger', 'inventoryTransaction', txLedgerPayloads);
  await syncCounterFloor('DISPENSING', compactDateStr(dateOffsetStr(0)), 120);
}
