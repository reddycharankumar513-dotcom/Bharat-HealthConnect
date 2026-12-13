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

  return (
    <div className="space-y-8 pb-12">
      {/* Hospital Pharmacy Header */}
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-400/20 text-[#22D3EE] border border-cyan-400/30 inline-block">
            Hospital Pharmacy & POS Counter
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Pharmacy Operations & Smart Supply Control
          </h1>
          <p className="text-xs text-slate-300">
            Unified QR counter dispensing, online patient order queue, and automated procurement sync
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={loadData}
            className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center gap-1"
            title="Refresh live pharmacy metrics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <Link
            to="/pharmacy/inventory"
            className="px-4 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold text-xs rounded-xl shadow-md flex items-center gap-2 transition-all"
          >
            <QrCode className="w-4 h-4" />
            <span>Open QR Counter Scanner</span>
          </Link>

          <Link
            to="/pharmacy/orders"
            className="px-4 py-2.5 bg-medblue-700 hover:bg-medblue-800 text-white font-semibold text-xs rounded-xl shadow-md flex items-center gap-2 transition-colors"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Orders ({pendingPatientOrders.length} Pending)</span>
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

      {/* Analytics Charts & Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 bg-white p-6 rounded-3xl border border-slate-200 shadow-card space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Package className="w-4 h-4 text-teal-600" />
            Live Inventory Volume by Category
          </h3>
          <div className="h-56 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={11} width={110} />
                <Tooltip />
                <Bar dataKey="value" fill="#0d9488" radius={[0, 6, 6, 0]} name="Available Units" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white p-6 rounded-3xl border border-slate-200 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-teal-600" />
              Recent Patient & Procurement Pipeline
            </h3>
            <Link to="/pharmacy/orders" className="text-xs font-semibold text-teal-600 hover:underline">
              Open Orders Console
            </Link>
          </div>

          <div className="space-y-3">
            {activePOs.slice(0, 3).map((po) => (
              <div key={po.id} className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono text-[10px] text-slate-400 block">{po.poNumber}</span>
                  <h4 className="font-bold text-slate-900">{po.medicineName}</h4>
                  <span className="text-slate-500 text-[11px]">
                    {po.supplierName} • {po.quantity} Units
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-bold text-slate-900 block">₹{po.totalAmount}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-700 border border-slate-200 inline-block mt-0.5">
                    {po.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
