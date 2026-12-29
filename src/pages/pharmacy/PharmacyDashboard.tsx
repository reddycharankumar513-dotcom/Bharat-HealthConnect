import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import { QRScannerModal } from '../../components/pharmacy/QRScannerModal';
import {
  Pill,
  AlertTriangle,
  Clock,
  ShoppingCart,
  QrCode,
  TrendingUp,
  CheckCircle2,
  Truck,
  Package,
  RefreshCw,
  Plus,
  Minus,
  Trash2,
  Printer,
  Receipt,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export const PharmacyDashboard: React.FC = () => {
  const { medicines, purchaseOrders, receiveGoods, adjustStock, isAuthenticated, showToast, language } = useApp();
  const [liveMeds, setLiveMeds] = useState<any[]>([]);
  const [livePOs, setLivePOs] = useState<any[]>([]);
  const [patientOrders, setPatientOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [posCart, setPosCart] = useState<Array<{ id: string; batchId?: string; name: string; unitPrice: number; qty: number; maxQty: number; isExpired: boolean }>>(() => {
    try {
      const saved = localStorage.getItem('bhc_pharmacy_pos_draft');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore malformed draft storage
    }
    return [];
  });
  const [discountPct, setDiscountPct] = useState(0);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD'>('CASH');
  const [customerName, setCustomerName] = useState('');
  const [processingSale, setProcessingSale] = useState(false);

  const loadData = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [invRes, poRes, ordRes] = await Promise.all([
        api.get('/pharmacy/inventory'),
        api.get('/pharmacy/purchase-orders'),
        api.get('/marketplace/orders'),
      ]);
      if (invRes.success && Array.isArray(invRes.medicines)) setLiveMeds(invRes.medicines);
      if (poRes.purchaseOrders) setLivePOs(poRes.purchaseOrders);
      if (ordRes.success && Array.isArray(ordRes.orders)) setPatientOrders(ordRes.orders);
    } catch {
      // Fallback to context
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAuthenticated]);

  const activeInventory = liveMeds.length > 0
    ? liveMeds.map((m) => {
        const inv = m.inventories?.[0];
        const batch = m.batches?.[0];
        const qty = inv ? Math.max(0, inv.totalQuantity - inv.reservedQuantity) : 0;
        const earliestExpiry = batch?.expiryDate || '2027-12-31';
        return {
          id: m.id,
          batchId: batch?.id,
          batchNumber: batch?.batchNumber || 'B-STD-01',
          name: m.name,
          genericName: m.genericName || m.category,
          category: m.category,
          unitPrice: inv?.unitPrice > 0 ? inv.unitPrice : m.unitPrice || 45,
          quantity: qty,
          minThreshold: inv?.lowStockThreshold || m.minThreshold || 20,
          suggestedReorderQty: m.suggestedReorderQty || 100,
          expiryDate: earliestExpiry,
          status: inv?.status || (qty <= 20 ? 'Low Stock' : 'In Stock'),
        };
      })
    : medicines.map((m) => ({ ...m, batchId: m.id, batchNumber: m.batchNumber || 'DEMO-01', unitPrice: m.unitPrice || 45 }));

  const activePOs = livePOs.length > 0
    ? livePOs.map((po) => ({
        id: po.id,
        poNumber: po.poNumber,
        medicineName: po.medicine?.name || 'Medicine',
        supplierName: po.supplier?.name || 'Verified Supplier',
        quantity: po.quantity,
        totalAmount: po.totalAmount,
        status: po.status,
      }))
    : purchaseOrders;

  const totalMedicines = activeInventory.length;
  const lowStockMeds = activeInventory.filter((m) => m.quantity <= m.minThreshold);
  const expiringMeds = activeInventory.filter((m) => {
    const exp = new Date(m.expiryDate);
    const diffDays = (exp.getTime() - Date.now()) / (1000 * 3600 * 24);
    return diffDays <= 90 && diffDays >= 0;
  });

  const dispatchedOrders = activePOs.filter((p) => p.status === 'DISPATCHED' || p.status === 'Dispatched');
  const pendingPatientOrders = patientOrders.filter((o) => ['PENDING', 'PHARMACY_REVIEW', 'CONFIRMED'].includes(o.status));

  const categoryTotals: Record<string, number> = {};
  activeInventory.forEach((m) => {
    categoryTotals[m.category] = (categoryTotals[m.category] || 0) + Math.max(1, m.quantity);
  });
  const categoryData = Object.entries(categoryTotals).slice(0, 6).map(([name, value]) => ({ name, value }));

  const handleReceiveLivePO = async (poId: string) => {
    if (livePOs.length > 0) {
      const res = await api.put(`/pharmacy/purchase-orders/${poId}/receive`, {
        receivedBatchNumber: `B-RX-${Date.now().toString().slice(-4)}`,
        receivedExpiryDate: '2027-06-30',
      });
      if (res.success) {
        showToast(res.message || 'Goods received into inventory!', 'success');
        loadData();
        return;
      }
    }
    receiveGoods(poId);
  };

  const [skuFilter, setSkuFilter] = useState('');
  const categories = ['All', ...Array.from(new Set(activeInventory.map((m) => m.category)))];
  const filteredSkuList = activeInventory.filter((m) => {
    const matchesText =
      !skuFilter.trim() ||
      m.name.toLowerCase().includes(skuFilter.trim().toLowerCase()) ||
      m.category.toLowerCase().includes(skuFilter.trim().toLowerCase()) ||
      (m.genericName || '').toLowerCase().includes(skuFilter.trim().toLowerCase());
    const matchesCat = categoryFilter === 'All' || m.category === categoryFilter;
    return matchesText && matchesCat;
  });

  const addToPosCart = (med: any) => {
    const isExpired = new Date(med.expiryDate).getTime() < Date.now();
    if (isExpired) {
      showToast(`Cannot add expired batch for ${med.name}.`, 'error');
      return;
    }
    if (med.quantity <= 0) {
      showToast(`${med.name} is out of stock.`, 'error');
      return;
    }
    setPosCart((prev) => {
      const existing = prev.find((c) => c.id === med.id);
      if (existing) {
        if (existing.qty >= existing.maxQty) return prev;
        return prev.map((c) => (c.id === med.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          id: med.id,
          batchId: med.batchId,
          name: med.name,
          unitPrice: Number(med.unitPrice || 45),
          qty: 1,
          maxQty: med.quantity,
          isExpired,
        },
      ];
    });
  };

  const cartSubtotal = posCart.reduce((acc, c) => acc + c.unitPrice * c.qty, 0);
  const cartDiscount = (cartSubtotal * discountPct) / 100;
  const cartTax = (cartSubtotal - cartDiscount) * 0.05;
  const cartTotal = Math.max(0, cartSubtotal - cartDiscount + cartTax);

  const handleCompletePosSale = async () => {
    if (posCart.length === 0) return;
    setProcessingSale(true);
    try {
      for (const item of posCart) {
        if (liveMeds.length > 0 && item.batchId) {
          const res = await api.post('/pharmacy/sale', {
            batchId: item.batchId,
            quantitySold: item.qty,
            paymentMode,
            customerName: customerName.trim() || 'Walk-in Patient',
            prescriptionVerified: true,
          });
          if (!res.success) {
            showToast(res.message || `Failed to dispense ${item.name}`, 'error');
            return;
          }
        } else {
          adjustStock(item.id, Math.max(0, item.maxQty - item.qty));
        }
      }
      showToast(`Offline Counter Sale completed (₹${cartTotal.toFixed(2)}) via ${paymentMode}.`, 'success');
      setPosCart([]);
      setCustomerName('');
      loadData();
    } finally {
      setProcessingSale(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <QRScannerModal isOpen={qrModalOpen} onClose={() => setQrModalOpen(false)} onSaleSuccess={loadData} />

      {/* Pharmacy Inventory & POS Workstation Header */}
      <div className="bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#00D084] bg-emerald-950/10 dark:bg-emerald-950/50 px-2.5 py-0.5 rounded-full inline-block">
            Pharmacy Retail POS &amp; Inventory Control
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#080F20] dark:text-white tracking-tight">
            {t('pharmacyDashboard', language)}
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            Search batches, scan QR/barcodes, verify prescriptions, and deduct stock atomically upon confirmed offline sale.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="p-2.5 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
            title="Refresh live pharmacy metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            className="px-4 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-xs rounded-xl flex items-center gap-2 transition-all"
          >
            <QrCode className="w-4 h-4" />
            <span>Scan QR / Barcode</span>
          </button>

          <Link
            to="/pharmacy/orders"
            className="px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs rounded-xl flex items-center gap-2 transition-colors"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Rx Fulfilment ({pendingPatientOrders.length})</span>
          </Link>
        </div>
      </div>

      {/* Low Stock Urgent Notification Banner */}
      {lowStockMeds.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-amber-950 text-sm">
                  {lowStockMeds.length} Medicine Formulations Breached Low-Stock Threshold
                </h3>
                <p className="text-xs text-amber-800">
                  Suggested replenishment quantities generated automatically.
                </p>
              </div>
            </div>
            <Link
              to="/pharmacy/inventory"
              className="text-xs font-bold text-amber-800 hover:underline px-3 py-1 bg-amber-100 rounded-lg"
            >
              Manage Stock →
            </Link>
          </div>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Formulations"
          value={totalMedicines}
          subtitle="Active SKUs in Catalog"
          icon={<Pill className="w-5 h-5 text-teal-600" />}
          iconBgColor="bg-teal-50"
        />
        <StatCard
          title="Low Stock Flags"
          value={lowStockMeds.length}
          subtitle="Threshold breach alert"
          icon={<AlertTriangle className="w-5 h-5 text-rose-600" />}
          iconBgColor="bg-rose-50"
          badge="Urgent Reorder"
        />
        <StatCard
          title="Expiring Within 90 Days"
          value={expiringMeds.length}
          subtitle="Batch rotation required"
          icon={<Clock className="w-5 h-5 text-amber-600" />}
          iconBgColor="bg-amber-50"
        />
        <StatCard
          title="Online Patient Orders"
          value={patientOrders.length}
          subtitle={`${pendingPatientOrders.length} awaiting verification`}
          icon={<TrendingUp className="w-5 h-5 text-emerald-600" />}
          iconBgColor="bg-emerald-50"
        />
      </div>

      {/* Dispatched Shipments Ready for Receipt */}
      {dispatchedOrders.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-3xl p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-emerald-950 flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-600" />
              Incoming Supplier Shipments
            </h3>
            <span className="text-xs text-emerald-700 font-semibold">Confirm receipt to update inventory batches</span>
          </div>

          <div className="space-y-2">
            {dispatchedOrders.map((po) => (
              <div
                key={po.id}
                className="p-3.5 bg-white rounded-2xl border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              >
                <div>
                  <span className="font-mono font-bold text-xs text-emerald-800">{po.poNumber}</span>
                  <h4 className="font-bold text-sm text-slate-900 mt-0.5">{po.medicineName}</h4>
                  <p className="text-xs text-slate-500">
                    Supplier: <strong>{po.supplierName}</strong> • {po.quantity} Units (₹{po.totalAmount})
                  </p>
                </div>

                <button
                  onClick={() => handleReceiveLivePO(po.id)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm Goods Received (+{po.quantity})</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Split POS Inventory Table (Left 7 cols) + Right Checkout Cart & Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#101C26] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#080F20] dark:text-white flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#0D9488]" />
              <span>Medicine Catalogue &amp; Batch Inventory</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter medicine category"
                className="px-2.5 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="text"
                value={skuFilter}
                onChange={(e) => setSkuFilter(e.target.value)}
                placeholder="Search medicine or batch..."
                className="px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F5F7FA] dark:bg-[#080F20] text-[#475569] uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Medicine &amp; Batch</th>
                  <th className="px-3 py-2.5 font-bold">Qty</th>
                  <th className="px-3 py-2.5 font-bold">Price</th>
                  <th className="px-3 py-2.5 font-bold">Expiry</th>
                  <th className="px-3 py-2.5 font-bold text-right">POS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSkuList.slice(0, 10).map((med) => (
                  <tr key={med.id} className="hover:bg-[#F5F7FA]/70 dark:hover:bg-[#080F20]/40">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-[#080F20] dark:text-white">{med.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {med.category} &bull; <span className="font-mono">{med.batchNumber}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold">
                      <span className={med.quantity <= med.minThreshold ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
                        {med.quantity}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-semibold">₹{med.unitPrice}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{String(med.expiryDate).slice(0, 10)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => addToPosCart(med)}
                        className="px-2.5 py-1 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-[11px] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Add
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right POS Checkout Panel + Category Chart */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-[#101C26] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-[#080F20] dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#0D9488]" />
                <span>Right POS Checkout Cart ({posCart.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                className="text-[11px] font-bold text-[#0D9488] hover:underline"
              >
                QR Lookup →
              </button>
            </div>

            {posCart.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                Click &ldquo;+ Add&rdquo; on any non-expired medicine row or scan a batch barcode to build a counter bill.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                {posCart.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#080F20] dark:text-white truncate">{c.name}</div>
                      <div className="text-[10px] text-slate-500">₹{c.unitPrice} / unit</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPosCart((p) =>
                            p.map((x) => (x.id === c.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x))
                          )
                        }
                        className="p-1 rounded bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono font-bold w-5 text-center">{c.qty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPosCart((p) =>
                            p.map((x) => (x.id === c.id ? { ...x, qty: Math.min(x.maxQty, x.qty + 1) } : x))
                          )
                        }
                        className="p-1 rounded bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPosCart((p) => p.filter((x) => x.id !== c.id))}
                        className="p-1 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer / Patient Name"
                className="p-2 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700"
              />
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as any)}
                aria-label="Offline payment method"
                className="p-2 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 font-semibold"
              >
                <option value="CASH">Cash Counter</option>
                <option value="UPI">Offline UPI</option>
                <option value="CARD">POS Card Terminal</option>
              </select>
            </div>

            <div className="p-3 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="font-mono font-bold">₹{cartSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Discount (%)</span>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(Math.max(0, Math.min(25, Number(e.target.value))))}
                  className="w-14 px-2 py-0.5 rounded bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700 text-right font-mono"
                />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">GST (5%)</span>
                <span className="font-mono">₹{cartTax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 font-extrabold text-sm">
                <span>Payable Total</span>
                <span className="text-[#0D9488]">₹{cartTotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                disabled={posCart.length === 0 || processingSale}
                onClick={handleCompletePosSale}
                className="flex-1 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold disabled:opacity-45"
              >
                {processingSale ? 'Deducting...' : 'Complete Sale'}
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    if (posCart.length === 0) {
                      localStorage.removeItem('bhc_pharmacy_pos_draft');
                      showToast('Cleared saved POS draft.', 'info');
                    } else {
                      localStorage.setItem('bhc_pharmacy_pos_draft', JSON.stringify(posCart));
                      showToast(`Saved draft counter bill (${posCart.length} item${posCart.length === 1 ? '' : 's'}).`, 'success');
                    }
                  } catch {
                    showToast('Unable to access browser storage for POS draft.', 'error');
                  }
                }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold inline-flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Bill
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#101C26] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle space-y-3">
            <h3 className="text-sm font-bold text-[#080F20] dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-[#0D9488]" />
              Category Stock Distribution
            </h3>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" stroke="#64748b" fontSize={11} />
                  <YAxis dataKey="name" type="category" stroke="#64748b" fontSize={11} width={100} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#0d9488" radius={[0, 6, 6, 0]} name="Available Units" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
