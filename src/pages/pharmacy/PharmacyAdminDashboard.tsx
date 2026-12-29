import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { Pill, ShoppingCart, History, AlertTriangle, CheckCircle2 } from 'lucide-react';

export const PharmacyAdminDashboard: React.FC = () => {
  const { authUser } = useApp();
  const [medicines, setMedicines] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadInventory = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get('/pharmacy/inventory');
      if (res.success && Array.isArray(res.medicines)) {
        setMedicines(res.medicines);
      } else {
        setLoadError(res.message || 'Unable to load pharmacy inventory.');
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load pharmacy inventory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  const totalBatches = medicines.reduce((sum, m) => sum + (m.batches?.length || 0), 0);
  const lowStockCount = medicines.filter(m =>
    (m.inventories || []).some((inv: any) => inv.status === 'LOW_STOCK' || inv.totalQuantity <= inv.lowStockThreshold)
  ).length;

  return (
    <div className="space-y-8 pb-12">
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 min-w-0">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            Pharmacy Organization Administration
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Pharmacy Administrator Console</h1>
          <p className="text-xs text-slate-300">
            {authUser?.fullName || 'Pharmacy Director'} &bull; Formulary pricing, branch inventory oversight, supplier POs & audit logs
          </p>
        </div>

        <div className="flex gap-3">
          <Link to="/pharmacy/inventory" className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-md">
            Inventory & QR Console
          </Link>
        </div>
      </div>

      {loading && (
        <div className="p-4 rounded-2xl bg-white border border-slate-200 text-xs font-semibold text-slate-500 animate-pulse">
          Loading pharmacy inventory and batch metrics...
        </div>
      )}

      {loadError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-3">
          <span><strong>Error:</strong> {loadError}</span>
          <button
            type="button"
            onClick={loadInventory}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !loadError && medicines.length === 0 && (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-slate-600 text-xs">
          No medicines found in this pharmacy inventory yet. Use Inventory &amp; QR Console to add stock.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Catalog SKUs" value={medicines.length} subtitle="Registered medicines" icon={<Pill className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Active Batches" value={totalBatches} subtitle="QR-tracked lots" icon={<CheckCircle2 className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
        <StatCard title="Low Stock SKUs" value={lowStockCount} subtitle="Reorder threshold hit" icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Ledger & Orders" value="Active" subtitle="Transaction audit live" icon={<History className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/pharmacy/orders" className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-emerald-400 shadow-card space-y-1">
          <ShoppingCart className="w-5 h-5 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900">Supplier Purchase Orders</h3>
          <p className="text-xs text-slate-500">Approve reorders & receive wholesale batches</p>
        </Link>
        <Link to="/pharmacy/transactions" className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-emerald-400 shadow-card space-y-1">
          <History className="w-5 h-5 text-teal-600" />
          <h3 className="text-sm font-bold text-slate-900">Immutable Stock Ledger</h3>
          <p className="text-xs text-slate-500">Inspect every QR counter sale & online reservation</p>
        </Link>
        <Link to="/pharmacy" className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-emerald-400 shadow-card space-y-1">
          <Pill className="w-5 h-5 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">Dispensing Operations</h3>
          <p className="text-xs text-slate-500">Monitor pharmacist shift throughput & expiry alerts</p>
        </Link>
      </div>
    </div>
  );
};
