import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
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
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export const PharmacyDashboard: React.FC = () => {
  const { medicines, purchaseOrders, receiveGoods, isAuthenticated, showToast } = useApp();
  const [liveMeds, setLiveMeds] = useState<any[]>([]);
  const [livePOs, setLivePOs] = useState<any[]>([]);
  const [patientOrders, setPatientOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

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
        const qty = inv ? inv.totalQuantity - inv.reservedQuantity : 0;
        const earliestExpiry = m.batches?.[0]?.expiryDate || '2027-12-31';
        return {
          id: m.id,
          name: m.name,
          category: m.category,
          quantity: qty,
          minThreshold: inv?.lowStockThreshold || m.minThreshold || 20,
          suggestedReorderQty: m.suggestedReorderQty || 100,
          expiryDate: earliestExpiry,
          status: inv?.status || (qty <= 20 ? 'Low Stock' : 'In Stock'),
        };
      })
    : medicines;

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
  const filteredSkuList = activeInventory.filter((m) =>
    !skuFilter.trim() ||
    m.name.toLowerCase().includes(skuFilter.trim().toLowerCase()) ||
    m.category.toLowerCase().includes(skuFilter.trim().toLowerCase())
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Pharmacy Inventory & POS Workstation Header */}
      <div className="bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1 min-w-0">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0D9488]">
            Inventory &amp; Point-of-Sale Workstation
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#080F20] dark:text-white tracking-tight">
            Pharmacy Operations &amp; QR Stock Bench
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            Search inventory SKUs, verify patient prescriptions, scan QR counter batches, and confirm incoming shipments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={loadData}
            className="p-2.5 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
            title="Refresh live pharmacy metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <Link
            to="/pharmacy/inventory"
            className="px-4 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-xs rounded-xl flex items-center gap-2 transition-all"
          >
            <QrCode className="w-4 h-4" />
            <span>QR POS Counter</span>
          </Link>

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

      {/* Split POS Inventory Table + Analytics/Shipments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#101C26] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#080F20] dark:text-white flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#0D9488]" />
              <span>Live Batch &amp; Expiry Inventory Table</span>
            </h3>
            <input
              type="text"
              value={skuFilter}
              onChange={(e) => setSkuFilter(e.target.value)}
              placeholder="Search medicine or category..."
              className="px-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F5F7FA] dark:bg-[#080F20] text-[#475569] uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Formulation</th>
                  <th className="px-3 py-2.5 font-bold">Stock</th>
                  <th className="px-3 py-2.5 font-bold">Expiry</th>
                  <th className="px-3 py-2.5 font-bold text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSkuList.slice(0, 8).map((med) => (
                  <tr key={med.id} className="hover:bg-[#F5F7FA]/70 dark:hover:bg-[#080F20]/40">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-[#080F20] dark:text-white">{med.name}</div>
                      <div className="text-[10px] text-slate-500">{med.category}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold">{med.quantity}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{String(med.expiryDate).slice(0, 10)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          med.quantity <= med.minThreshold
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {med.quantity <= med.minThreshold ? 'Low Stock' : 'Healthy'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-[#101C26] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
            <h3 className="text-sm font-bold text-[#080F20] dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-[#0D9488]" />
              Category Volume Breakdown
            </h3>
            <div className="h-44 w-full">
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

          <div className="bg-white dark:bg-[#101C26] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#080F20] dark:text-white flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#2563EB]" />
                Supplier Purchase Orders
              </h3>
              <Link to="/pharmacy/orders" className="text-xs font-semibold text-[#2563EB] hover:underline">
                Orders Console →
              </Link>
            </div>

            <div className="space-y-2.5">
              {activePOs.slice(0, 3).map((po) => (
                <div key={po.id} className="p-3 bg-[#F5F7FA] dark:bg-[#080F20] rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono text-[10px] text-slate-400 block">{po.poNumber}</span>
                    <h4 className="font-bold text-[#080F20] dark:text-white">{po.medicineName}</h4>
                    <span className="text-slate-500 text-[11px]">
                      {po.supplierName} &bull; {po.quantity} Units
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-[#080F20] dark:text-white block">₹{po.totalAmount}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-700 inline-block mt-0.5">
                      {po.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
