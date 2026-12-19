import { dateOffsetStr, SeedContext, seedCollection } from './seedUtils.js';

const SUPPLIER_CITIES = [
  { city: 'Hyderabad', state: 'Telangana' },
  { city: 'Vijayawada', state: 'Andhra Pradesh' },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh' },
  { city: 'Bengaluru', state: 'Karnataka' },
  { city: 'Chennai', state: 'Tamil Nadu' },
];

export async function seedSuppliersAndProcurement(ctx: SeedContext): Promise<void> {
  // 1. Seed 10 fictional medical suppliers
  const supplierPayloads: Record<string, any>[] = [];
  const supUsers: Record<string, any>[] = [];

  for (let i = 0; i < ctx.counts.suppliers; i++) {
    const num = i + 1;
    const loc = SUPPLIER_CITIES[i % SUPPLIER_CITIES.length];
    const email = i === 0 ? 'supplier@bharathealth.in' : i === 1 ? 'apex.pharma@bharathealth.in' : `demo.supplier.${num}@bharathealth.in`;
    const uId = `seed-sup-user-${String(num).padStart(3, '0')}`;
    supUsers.push({
      id: uId,
      email,
      phone: `+91 98220 ${String(10000 + num).slice(-5)}`,
      passwordHash: ctx.defaultPasswordHash,
      fullName: i === 0 ? 'Mahesh Singhal (Demo Pharma Logistics)' : `${loc.city} BioMed Supply Director #${num} (Demo)`,
      role: 'SUPPLIER',
      status: 'ACTIVE',
      city: loc.city,
      state: loc.state,
      isSyntheticDemo: true,
    });
  }
  const createdSupUsers = await seedCollection(ctx, 'Suppliers', 'user', supUsers);
  const supUserByEmail = new Map(createdSupUsers.map((u) => [u.email, u]));

  for (let i = 0; i < supUsers.length; i++) {
    const num = i + 1;
    const u = supUserByEmail.get(supUsers[i].email) || supUsers[i];
    const loc = SUPPLIER_CITIES[i % SUPPLIER_CITIES.length];
    const gst = i === 0 ? '36AAACB1234F1Z8' : i === 1 ? '29AAACN9988H1Z2' : `37DEMO${String(1000 + num)}A1Z${num % 9}`;
    supplierPayloads.push({
      id: `seed-sup-${String(num).padStart(3, '0')}`,
      userId: u.id,
      name: i === 0 ? 'Bharat MedLogistics Demo Wholesale' : `${loc.city} Pharma Distributors #${num} (Demo)`,
      contactPerson: u.fullName,
      phone: u.phone,
      email: u.email,
      city: loc.city,
      state: loc.state,
      gstNumber: gst,
      rating: Number((4.6 + (i % 4) * 0.1).toFixed(1)),
      leadTimeDays: 1 + (i % 4),
      status: 'VERIFIED',
      isSyntheticDemo: true,
    });
  }
  ctx.suppliers = await seedCollection(ctx, 'Suppliers', 'supplier', supplierPayloads);

  // 2. Seed 100 supplier catalog products (linked to medicines + suppliers)
  const catalogPayloads: Record<string, any>[] = [];
  for (let i = 0; i < ctx.counts.supplierProducts; i++) {
    const num = i + 1;
    const sup = ctx.suppliers[i % ctx.suppliers.length];
    const med = ctx.medicines[i % ctx.medicines.length];
    catalogPayloads.push({
      id: `seed-sprod-${String(num).padStart(3, '0')}`,
      supplierId: sup.id,
      medicineId: med.id,
      productName: med.name,
      wholesalePrice: Number(((med.unitPrice || 50) * 0.75).toFixed(2)),
      availableQuantity: 500 + (i % 10) * 100,
      minOrderQty: 20,
      isSyntheticDemo: true,
    });
  }
  ctx.supplierProducts = await seedCollection(ctx, 'Supplier Catalog', 'supplierProduct', catalogPayloads);

  // 3. Seed 40 purchase orders across lifecycle statuses
  const poPayloads: Record<string, any>[] = [];
  const poStatuses = ['PENDING_APPROVAL', 'APPROVED', 'DISPATCHED', 'RECEIVED', 'CANCELLED'];
  for (let i = 0; i < ctx.counts.purchaseOrders; i++) {
    const num = i + 1;
    const sup = ctx.suppliers[i % ctx.suppliers.length];
    const pharm = ctx.pharmacies[i % ctx.pharmacies.length];
    const med = ctx.medicines[i % ctx.medicines.length];
    const qty = 50 + (i % 5) * 50;
    const unitWholesale = Number(((med.unitPrice || 60) * 0.78).toFixed(2));
    const status = poStatuses[i % poStatuses.length];
    poPayloads.push({
      id: `seed-po-${String(num).padStart(3, '0')}`,
      poNumber: `PO-2026-${String(1000 + num)}`,
      pharmacyId: pharm.id,
      supplierId: sup.id,
      medicineId: med.id,
      quantity: qty,
      unitPrice: unitWholesale,
      totalAmount: Number((qty * unitWholesale).toFixed(2)),
      status,
      estimatedDelivery: '2-3 Business Days',
      notes: `Synthetic reorder fixture #${num} for ${med.name}`,
      ...(status === 'RECEIVED' ? { receivedAt: new Date(`${dateOffsetStr(-2)}T15:00:00.000Z`), receivedBatchNumber: `REC-DEMO-${num}` } : {}),
      isSyntheticDemo: true,
    });
  }
  ctx.purchaseOrders = await seedCollection(ctx, 'Purchase Orders', 'purchaseOrder', poPayloads);

  // 4. Seed 25 shipment records linked to purchase orders
  const shipPayloads: Record<string, any>[] = [];
  const dispatchablePOs = ctx.purchaseOrders.filter((p) => ['DISPATCHED', 'RECEIVED', 'APPROVED', 'PENDING_APPROVAL'].includes(p.status));
  const targetShip = Math.min(ctx.counts.shipments, dispatchablePOs.length || ctx.purchaseOrders.length);

  for (let i = 0; i < targetShip; i++) {
    const num = i + 1;
    const po = dispatchablePOs[i] || ctx.purchaseOrders[i];
    shipPayloads.push({
      id: `seed-ship-${String(num).padStart(3, '0')}`,
      shipmentNumber: `SHP-2026-${String(num).padStart(4, '0')}`,
      purchaseOrderId: po.id,
      supplierId: po.supplierId,
      pharmacyId: po.pharmacyId,
      carrierName: i % 2 === 0 ? 'ColdChain MedExpress (Demo)' : 'Bharat Pharma Freight (Demo)',
      trackingCode: `TRK-DEMO-${10000 + num}`,
      status: po.status === 'RECEIVED' ? 'DELIVERED' : 'IN_TRANSIT',
      dispatchedAt: new Date(`${dateOffsetStr(-3)}T10:00:00.000Z`),
      expectedDeliveryDate: dateOffsetStr(1),
      isSyntheticDemo: true,
    });
  }
  ctx.shipments = await seedCollection(ctx, 'Shipments', 'shipmentRecord', shipPayloads);
}
