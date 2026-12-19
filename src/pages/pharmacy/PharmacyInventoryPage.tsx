import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  Search,
  QrCode,
  ShoppingCart,
  History,
  RefreshCw,
} from 'lucide-react';

export const PharmacyInventoryPage: React.FC = () => {
  const { medicines, createPurchaseOrder, showToast, isAuthenticated } = useApp();
  const [liveMeds, setLiveMeds] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState<{ message: string; retryable?: boolean } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');

  const categories = ['All', 'Antibiotic', 'Cardiovascular', 'Anti-Diabetic', 'Gastrointestinal', 'Analgesic & Antipyretic'];
  const statuses = ['All', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'];

  const loadInventory = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setInventoryError(null);
    try {
      const res = await api.get('/pharmacy/inventory');
      if (res.success && Array.isArray(res.medicines)) {
        setLiveMeds(res.medicines);
      } else if (!res.success && res.message) {
        setInventoryError({ message: res.message, retryable: Boolean(res.retryable || res.status === 503) });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, [isAuthenticated]);

  const rows = liveMeds.length > 0
    ? liveMeds.map((m) => {
        const inv = m.inventories?.[0];
        const batch = m.batches?.[0];
        const avail = inv ? Math.max(0, inv.totalQuantity - inv.reservedQuantity) : 0;
        return {
          id: m.id,
          name: m.name,
          genericName: m.genericName,
          category: m.category,
          unitPrice: inv?.unitPrice > 0 ? inv.unitPrice : m.unitPrice,
          sku: batch?.sku || m.id.slice(0, 8),
          batchNumber: batch?.batchNumber || 'N/A',
          quantity: avail,
          reservedQuantity: inv?.reservedQuantity || 0,
          minThreshold: inv?.lowStockThreshold || m.minThreshold || 20,
          suggestedReorderQty: m.suggestedReorderQty || 100,
          expiryDate: batch?.expiryDate || '2027-12-31',
          pharmacyName: inv?.pharmacy?.name || 'Registered Pharmacy',
          status: inv?.status || (avail === 0 ? 'OUT_OF_STOCK' : avail <= (m.minThreshold || 20) ? 'LOW_STOCK' : 'IN_STOCK'),
        };
      })
    : medicines.map((m) => ({
        ...m,
        reservedQuantity: 0,
        pharmacyName: m.supplierName,
        status: m.status.toUpperCase().replace(/\s+/g, '_'),
      }));

  const filteredMedicines = rows.filter((med) => {
    const matchesSearch =
      med.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      med.genericName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      med.batchNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      med.sku.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCat = selectedCategory === 'All' || med.category.toLowerCase().includes(selectedCategory.toLowerCase());
    const matchesStatus = selectedStatus === 'All' || med.status === selectedStatus;
    return matchesSearch && matchesCat && matchesStatus;
  });

  const handleReorder = async (med: any) => {
    if (liveMeds.length > 0 && isAuthenticated) {
      const res = await api.post('/pharmacy/purchase-orders', {
        medicineId: med.id,
        quantity: med.suggestedReorderQty || 100,
        notes: 'Triggered from low-stock threshold monitor',
      });
      if (res.success) {
        showToast(res.message || 'Purchase order submitted to supplier!', 'success');
        return;
      }
    }
    createPurchaseOrder(med.id, med.suggestedReorderQty || 100, 'SUP-001', 'Triggered from low-stock monitor');
  };

  return (
    <div className="space-y-6 pb-12">
      {inventoryError && (
        <div role="alert" className="p-4 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 flex items-center justify-between gap-3 text-xs">
          <span>{inventoryError.message}</span>
          {inventoryError.retryable && (
            <button type="button" onClick={loadInventory} className="px-3 py-1.5 rounded-xl bg-amber-700 text-white font-bold hover:bg-amber-800 shrink-0">
              Retry
            </button>
          )}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Pharmacy Inventory & Batch Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live DB stock levels with online reservation tracking, QR batch numbers, and expiry monitoring
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadInventory}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link
            to="/pharmacy"
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5"
          >
            <QrCode className="w-4 h-4" />
            <span>QR Counter Sale</span>
          </Link>
          <Link
            to="/pharmacy/transactions"
            className="px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5"
          >
            <History className="w-4 h-4 text-slate-500" />
            <span>Stock Ledger</span>
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search brand, generic, SKU, batch..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700"
        >
          {statuses.map((s) => (
            <option key={s} value={s}>{s === 'All' ? 'All Stock Statuses' : s}</option>
          ))}
        </select>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="p-3.5">Medicine & Price</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">SKU & Batch</th>
                <th className="p-3.5 text-center">Available (Reserved)</th>
                <th className="p-3.5 text-center">Min Threshold</th>
                <th className="p-3.5">Expiry</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMedicines.map((med) => {
                const isBreached = med.quantity <= med.minThreshold;
                return (
                  <tr key={med.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{med.name}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{med.genericName}</div>
                      <span className="text-[10px] text-teal-700 font-medium">₹{Number(med.unitPrice).toFixed(2)}/unit</span>
                    </td>
                    <td className="p-3.5 text-slate-700">
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[10px] font-medium">
                        {med.category}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-600">
                      <div>{med.sku}</div>
                      <div className="text-slate-400">Batch: {med.batchNumber}</div>
                    </td>
                    <td className="p-3.5 text-center">
                      <span className={`font-bold ${isBreached ? 'text-rose-600' : 'text-slate-900'}`}>
                        {med.quantity}
                      </span>
                      {med.reservedQuantity > 0 && (
                        <span className="text-[10px] text-amber-600 block">({med.reservedQuantity} reserved)</span>
                      )}
                    </td>
                    <td className="p-3.5 text-center text-slate-500">{med.minThreshold}</td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-700">{med.expiryDate}</td>
                    <td className="p-3.5"><StatusBadge status={med.status} /></td>
                    <td className="p-3.5 text-right">
                      <button
                        onClick={() => handleReorder(med)}
                        className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] rounded-lg inline-flex items-center gap-1"
                      >
                        <ShoppingCart className="w-3 h-3" />
                        <span>Reorder +{med.suggestedReorderQty}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
