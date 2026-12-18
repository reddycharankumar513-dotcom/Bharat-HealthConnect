import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ShoppingCart, Truck, CheckCircle2, PackageCheck, Pill, XCircle, RefreshCw } from 'lucide-react';

export const PharmacyOrdersPage: React.FC = () => {
  const { purchaseOrders, updatePOStatus, receiveGoods, isAuthenticated, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'patient_orders' | 'doctor_prescriptions' | 'purchase_orders'>('patient_orders');
  const [patientOrders, setPatientOrders] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [livePOs, setLivePOs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadOrders = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [ordRes, rxRes, poRes] = await Promise.all([
        api.get('/marketplace/orders'),
        api.get('/pharmacy/prescriptions'),
        api.get('/pharmacy/purchase-orders'),
      ]);
      if (ordRes.success && Array.isArray(ordRes.orders)) setPatientOrders(ordRes.orders);
      if (rxRes.success && Array.isArray(rxRes.prescriptions)) setPrescriptions(rxRes.prescriptions);
      if (poRes.purchaseOrders) setLivePOs(poRes.purchaseOrders);
    } finally {
      setLoading(false);
    }
  };

  const handleDispenseRx = async (rxId: string) => {
    const res = await api.post(`/pharmacy/prescriptions/${rxId}/dispense`, { quantityPerItem: 1 });
    if (res.success) {
      showToast(res.message || 'Prescription verified & dispensed atomically', 'success');
      loadOrders();
    } else {
      showToast(res.message || 'Failed to dispense prescription', 'error');
    }
  };

  useEffect(() => {
    loadOrders();
  }, [isAuthenticated]);

  const handleUpdateOrderStatus = async (orderId: string, status: string, notes?: string) => {
    const res = await api.put(`/marketplace/orders/${orderId}/status`, { status, pharmacistNotes: notes });
    if (res.success) {
      showToast(res.message || `Order marked ${status}`, 'success');
      loadOrders();
    } else {
      showToast(res.message || 'Failed to update order status', 'error');
    }
  };

  const handleReceiveLivePO = async (poId: string) => {
    if (livePOs.length > 0) {
      const res = await api.put(`/pharmacy/purchase-orders/${poId}/receive`, {
        receivedBatchNumber: `B-RX-${Date.now().toString().slice(-4)}`,
        receivedExpiryDate: '2027-06-30',
      });
      if (res.success) {
        showToast(res.message || 'Goods received into pharmacy inventory!', 'success');
        loadOrders();
        return;
      }
    }
    receiveGoods(poId);
  };

  const displayedPOs = livePOs.length > 0
    ? livePOs.map((po) => ({
        id: po.id,
        poNumber: po.poNumber,
        medicineName: po.medicine?.name || 'Medicine',
        supplierName: po.supplier?.name || 'Supplier',
        quantity: po.quantity,
        totalAmount: po.totalAmount,
        estimatedDelivery: po.estimatedDelivery || '24-48 Hours',
        status: po.status,
        receivedAt: po.receivedAt ? new Date(po.receivedAt).toLocaleDateString('en-IN') : undefined,
      }))
    : purchaseOrders;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Pharmacy Order & Procurement Console
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify patient prescriptions & fulfill online orders alongside supplier PO tracking
          </p>
        </div>

        <button
          onClick={loadOrders}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Orders</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('patient_orders')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
            activeTab === 'patient_orders' ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
          }`}
        >
          <Pill className="w-4 h-4" />
          <span>Online Patient Orders ({patientOrders.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('doctor_prescriptions')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
            activeTab === 'doctor_prescriptions' ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          <span>Doctor E-Prescriptions ({prescriptions.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('purchase_orders')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors ${
            activeTab === 'purchase_orders' ? 'bg-teal-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>Supplier Purchase Orders ({displayedPOs.length})</span>
        </button>
      </div>

      {activeTab === 'patient_orders' ? (
        <div className="space-y-3">
          {patientOrders.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              No online patient orders found for this pharmacy.
            </div>
          ) : (
            patientOrders.map((ord) => (
              <div key={ord.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-900">{ord.orderNumber}</span>
                    <span className="text-xs text-slate-500 ml-3">
                      Patient: <strong>{ord.patient?.user?.fullName || 'Patient'}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={ord.status} />
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                      Pay: {ord.paymentStatus || 'PENDING'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  <div className="space-y-1">
                    {ord.items?.map((it: any) => (
                      <div key={it.id} className="text-slate-700">
                        <strong>{it.medicine?.name}</strong> × {it.quantity} (₹{it.totalPrice.toFixed(2)})
                      </div>
                    ))}
                  </div>
                  <div className="text-right">
                    <div className="font-black text-teal-700 text-sm">₹{Number(ord.totalAmount).toFixed(2)}</div>
                    <div className="text-[11px] text-slate-500">
                      {ord.deliveryType} • {ord.deliveryAddress || 'Counter Pickup'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  {ord.status === 'PENDING' && (
                    <>
                      <button
                        onClick={() => handleUpdateOrderStatus(ord.id, 'CONFIRMED', 'Prescription & stock verified')}
                        className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold"
                      >
                        Confirm & Pack
                      </button>
                      <button
                        onClick={() => handleUpdateOrderStatus(ord.id, 'REJECTED', 'Invalid/unclear prescription')}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject & Release Stock</span>
                      </button>
                    </>
                  )}
                  {['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'].includes(ord.status) && (
                    <button
                      onClick={() => handleUpdateOrderStatus(ord.id, 'DISPATCHED', 'Handed over for delivery — stock deducted')}
                      className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Dispatch & Deduct Stock</span>
                    </button>
                  )}
                  {ord.status === 'DISPATCHED' && (
                    <button
                      onClick={() => handleUpdateOrderStatus(ord.id, 'DELIVERED', 'Delivered to patient')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold"
                    >
                      Mark Delivered
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'doctor_prescriptions' ? (
        <div className="space-y-3">
          {prescriptions.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              No electronic prescriptions issued by doctors yet.
            </div>
          ) : (
            prescriptions.map((rx) => (
              <div key={rx.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-900">{rx.prescriptionNumber}</span>
                    <span className="text-xs text-slate-500 ml-3">
                      Patient: <strong>{rx.patient?.user?.fullName || 'Patient'}</strong> &bull; Dr.{' '}
                      <strong>{rx.doctor?.user?.fullName || 'Clinician'}</strong>
                    </span>
                  </div>
                  <StatusBadge status={rx.status || 'ACTIVE'} />
                </div>
                <div className="space-y-1 text-xs">
                  {rx.items?.map((it: any) => (
                    <div key={it.id} className="text-slate-700">
                      <strong>{it.medicineName}</strong> &bull; {it.dosage} &bull; {it.frequency} ({it.duration}) — {it.instructions}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-end pt-2">
                  {rx.status !== 'DISPENSED' ? (
                    <button
                      onClick={() => handleDispenseRx(rx.id)}
                      className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verify Rx & Dispense Atomically</span>
                    </button>
                  ) : (
                    <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold">
                      Verified & Dispensed
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                  <th className="p-4">PO Number</th>
                  <th className="p-4">Medicine Formulation</th>
                  <th className="p-4">Supplier</th>
                  <th className="p-4 text-center">Qty</th>
                  <th className="p-4">Total Amount</th>
                  <th className="p-4">Est. Delivery</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Workflow Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedPOs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-slate-400">
                      <PackageCheck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p>No purchase orders generated yet.</p>
                    </td>
                  </tr>
                ) : (
                  displayedPOs.map((po) => (
                    <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-4 font-mono font-bold text-slate-800">{po.poNumber}</td>
                      <td className="p-4 font-bold text-slate-900">{po.medicineName}</td>
                      <td className="p-4 font-semibold text-slate-700">{po.supplierName}</td>
                      <td className="p-4 text-center font-bold">{po.quantity}</td>
                      <td className="p-4 font-bold text-slate-900">₹{Number(po.totalAmount).toLocaleString()}</td>
                      <td className="p-4 text-slate-600">{po.estimatedDelivery}</td>
                      <td className="p-4"><StatusBadge status={po.status} /></td>
                      <td className="p-4 text-right whitespace-nowrap">
                        {po.status === 'Pending Approval' && (
                          <button
                            onClick={() => updatePOStatus(po.id, 'Approved')}
                            className="px-3 py-1.5 bg-emerald-600 text-white rounded-xl text-xs font-bold"
                          >
                            Approve PO
                          </button>
                        )}
                        {(po.status === 'DISPATCHED' || po.status === 'Dispatched') && (
                          <button
                            onClick={() => handleReceiveLivePO(po.id)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirm Received</span>
                          </button>
                        )}
                        {(po.status === 'RECEIVED' || po.status === 'Delivered') && (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                            Restocked {po.receivedAt ? `on ${po.receivedAt}` : ''}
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
      )}
    </div>
  );
};
