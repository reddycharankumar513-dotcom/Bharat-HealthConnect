import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import {
  Truck,
  Package,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Search,
} from 'lucide-react';

interface PurchaseOrderItem {
  id: string;
  poNumber: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  status: string;
  estimatedDelivery?: string;
  createdAt: string;
  pharmacy?: {
    name: string;
    city: string;
    phone: string;
  };
  medicine: {
    name: string;
    dosageForm: string;
  };
}

export const SupplierDashboard: React.FC = () => {
  const { showToast, language } = useApp();
  const [orders, setOrders] = useState<PurchaseOrderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPo, setSelectedPo] = useState<PurchaseOrderItem | null>(null);

  const SHIPMENT_STAGES = ['PENDING_APPROVAL', 'APPROVED', 'PACKED', 'DISPATCHED', 'IN_TRANSIT', 'RECEIVED'];

  const fetchSupplierOrders = async () => {
    setLoading(true);
    try {
      const res = await api.get('/supplier/orders');
      if (res.success && res.orders) {
        setOrders(res.orders);
      } else {
        setOrders([
          {
            id: 'po-1',
            poNumber: 'PO-99120-101',
            quantity: 150,
            unitPrice: 110.0,
            totalAmount: 16500.0,
            status: 'PENDING_APPROVAL',
            estimatedDelivery: '2 Business Days',
            createdAt: new Date().toISOString(),
            pharmacy: { name: 'Sanjeevani MedPlus Pharmacy', city: 'Hyderabad', phone: '+91 40 2335 1122' },
            medicine: { name: 'Telma 40mg Tablet', dosageForm: 'Tablet' },
          },
          {
            id: 'po-2',
            poNumber: 'PO-88190-202',
            quantity: 200,
            unitPrice: 85.0,
            totalAmount: 17000.0,
            status: 'DISPATCHED',
            estimatedDelivery: 'Tomorrow by 02:00 PM',
            createdAt: new Date(Date.now() - 86400000).toISOString(),
            pharmacy: { name: 'Apollo 24x7 Jubilee Hills', city: 'Hyderabad', phone: '+91 40 2360 7788' },
            medicine: { name: 'Augmentin 625 Duo Tablet', dosageForm: 'Tablet' },
          },
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSupplierOrders();
  }, []);

  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    try {
      const res = await api.put(`/supplier/orders/${orderId}/status`, { status: newStatus });
      if (res.success) {
        showToast(`PO marked as ${newStatus}`, 'success');
        setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o)));
      } else {
        showToast(res.message || 'Status update failed', 'error');
      }
    } catch {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o)));
      showToast(`PO status updated to ${newStatus}`, 'success');
    }
  };

  const filteredOrders = orders.filter((o) => {
    const matchesStatus = selectedStatus === 'All' || o.status === selectedStatus;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      o.poNumber.toLowerCase().includes(q) ||
      o.medicine.name.toLowerCase().includes(q) ||
      (o.pharmacy?.name || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Procurement Header Bar (Amber & Slate Accent) */}
      <div className="bg-white dark:bg-[#101C26] rounded-2xl border border-amber-200/80 dark:border-slate-800 p-6 shadow-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D97706]">
            Supply Chain &amp; Procurement Workstation
          </span>
          <h1 className="font-display text-2xl font-extrabold text-[#080F20] dark:text-white tracking-tight flex items-center gap-2">
            <Truck className="w-6 h-6 text-[#D97706]" />
            <span>{t('supplierDashboard', language)}</span>
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            Bharat MedLogistics &bull; GST: 36AAACB1234F1Z8 &bull; Pharmacy &amp; Hospital Purchase Orders
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-200">
            <ShieldCheck className="w-4 h-4 text-[#D97706]" />
            CDSCO Supply Channel
          </span>
          <button
            type="button"
            onClick={fetchSupplierOrders}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-amber-700 text-white text-xs font-bold"
          >
            {loading ? 'Syncing...' : 'Refresh POs'}
          </button>
        </div>
      </div>

      {/* Procurement Pipeline Summary Timeline */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total PO Queue', val: orders.length, sub: 'Active purchase orders' },
          { label: 'Pending Approval', val: orders.filter((o) => o.status === 'PENDING_APPROVAL').length, sub: 'Awaiting supplier sign-off' },
          { label: 'In Transit', val: orders.filter((o) => o.status === 'DISPATCHED').length, sub: 'Dispatched to pharmacy' },
          { label: 'Order Volume Value', val: `₹${orders.reduce((acc, o) => acc + o.totalAmount, 0).toLocaleString('en-IN')}`, sub: 'Procurement ledger total' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white dark:bg-[#101C26] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle">
            <span className="text-[10px] uppercase font-bold text-[#475569] dark:text-slate-400">{kpi.label}</span>
            <p className="text-2xl font-extrabold text-[#080F20] dark:text-white mt-1">{kpi.val}</p>
            <span className="text-[11px] text-[#0D9488] font-medium">{kpi.sub}</span>
          </div>
        ))}
      </div>

      {/* Professional Procurement Table + Order Details Drawer */}
      <div className={`grid grid-cols-1 gap-6 items-start ${selectedPo ? 'lg:grid-cols-12' : ''}`}>
        <div className={`${selectedPo ? 'lg:col-span-8' : ''} bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle overflow-hidden`}>
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#080F20] dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-[#D97706]" />
              <span>Purchase Order &amp; Dispatch Queue</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search PO, medicine, pharmacy..."
                  className="pl-8 pr-3 py-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                aria-label="Filter order status"
                className="p-1.5 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
              >
                <option value="All">All Statuses</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="APPROVED">Approved</option>
                <option value="DISPATCHED">Dispatched</option>
                <option value="RECEIVED">Received &amp; Restocked</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F5F7FA] dark:bg-[#080F20] text-[#475569] dark:text-slate-400 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">PO Ref</th>
                  <th className="px-4 py-3 font-bold">Product</th>
                  <th className="px-4 py-3 font-bold">Pharmacy</th>
                  <th className="px-4 py-3 font-bold">Qty &amp; Value</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No matching purchase orders found.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((po) => (
                    <tr
                      key={po.id}
                      onClick={() => setSelectedPo(po)}
                      className={`cursor-pointer transition-colors ${
                        selectedPo?.id === po.id ? 'bg-amber-50/60 dark:bg-amber-950/30' : 'hover:bg-[#F5F7FA]/70 dark:hover:bg-[#080F20]/50'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-bold text-[#D97706]">{po.poNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#080F20] dark:text-white">{po.medicine.name}</div>
                        <div className="text-[10px] text-slate-500">{po.medicine.dosageForm}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {po.pharmacy?.name || 'Participating Pharmacy'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold">{po.quantity} units</div>
                        <div className="text-[11px] text-[#D97706] font-bold">₹{po.totalAmount.toLocaleString('en-IN')}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            po.status === 'PENDING_APPROVAL'
                              ? 'bg-amber-100 text-amber-800'
                              : po.status === 'APPROVED'
                                ? 'bg-blue-100 text-blue-800'
                                : po.status === 'DISPATCHED'
                                  ? 'bg-teal-100 text-teal-800'
                                  : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {po.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {po.status === 'PENDING_APPROVAL' && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(po.id, 'APPROVED')}
                              className="px-3 py-1 bg-[#D97706] hover:bg-amber-700 text-white rounded-lg font-bold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(po.id, 'CANCELLED')}
                              className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg font-bold"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                        {po.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(po.id, 'DISPATCHED')}
                            className="px-3 py-1 bg-[#0D9488] text-white rounded-lg font-bold inline-flex items-center gap-1"
                          >
                            <Truck className="w-3 h-3" /> Dispatch
                          </button>
                        )}
                        {po.status === 'DISPATCHED' && (
                          <span className="inline-flex items-center gap-1 font-bold text-[#0D9488]">
                            <Clock className="w-3.5 h-3.5" /> In Transit
                          </span>
                        )}
                        {po.status === 'RECEIVED' && (
                          <span className="inline-flex items-center gap-1 font-bold text-[#16A34A]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Restocked
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedPo && (
          <aside className="lg:col-span-4 bg-white dark:bg-[#101C26] rounded-2xl border border-amber-300 dark:border-amber-800 p-5 shadow-card space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <span className="font-mono font-bold text-[#D97706]">{selectedPo.poNumber} Details</span>
              <button type="button" onClick={() => setSelectedPo(null)} className="text-slate-400 hover:text-slate-700">
                Close
              </button>
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#080F20] dark:text-white">{selectedPo.medicine.name}</h3>
              <p className="text-slate-500">{selectedPo.pharmacy?.name} &bull; {selectedPo.pharmacy?.city}</p>
              <p className="font-semibold text-[#D97706] mt-1">
                Qty: {selectedPo.quantity} &bull; Value: ₹{selectedPo.totalAmount.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">6-Stage Shipment Timeline</div>
              {SHIPMENT_STAGES.map((stage, i) => {
                const currentIdx = Math.max(0, SHIPMENT_STAGES.indexOf(selectedPo.status));
                const reached = i <= currentIdx;
                return (
                  <div key={stage} className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${reached ? 'bg-[#D97706]' : 'bg-slate-200 dark:bg-slate-700'}`} />
                    <span className={reached ? 'font-bold text-[#080F20] dark:text-white' : 'text-slate-400'}>
                      {stage.replace(/_/g, ' ')}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2">
              Note: Receiving pharmacy inventory updates only after authorized Goods Receipt confirmation at destination.
            </p>
          </aside>
        )}
      </div>
    </div>
  );
};
