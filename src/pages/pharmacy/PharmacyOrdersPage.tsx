import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/common/StatusBadge';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';
import { ShoppingCart, Truck, CheckCircle2, PackageCheck, Pill, XCircle, RefreshCw, Search, QrCode, FileText, Download } from 'lucide-react';

export const PharmacyOrdersPage: React.FC = () => {
  const { purchaseOrders, updatePOStatus, receiveGoods, isAuthenticated, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<'patient_orders' | 'doctor_prescriptions' | 'purchase_orders'>('patient_orders');
  const [patientOrders, setPatientOrders] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [livePOs, setLivePOs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [rxSearch, setRxSearch] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [viewingRxPdf, setViewingRxPdf] = useState<any | null>(null);
  const [lastReceipt, setLastReceipt] = useState<any | null>(null);

  const loadOrders = async (searchQuery?: string) => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const q = searchQuery !== undefined ? searchQuery : rxSearch;
      const rxUrl = q.trim()
        ? `/pharmacy/prescriptions?search=${encodeURIComponent(q.trim())}`
        : '/pharmacy/prescriptions';
      const [ordRes, rxRes, poRes] = await Promise.all([
        api.get('/marketplace/orders'),
        api.get(rxUrl),
        api.get('/pharmacy/purchase-orders'),
      ]);
      if (ordRes.success && Array.isArray(ordRes.orders)) setPatientOrders(ordRes.orders);
      if (rxRes.success && Array.isArray(rxRes.prescriptions)) setPrescriptions(rxRes.prescriptions);
      if (poRes.purchaseOrders) setLivePOs(poRes.purchaseOrders);
    } finally {
      setLoading(false);
    }
  };

  const handleScanOrLookupQr = async () => {
    const raw = qrInput.trim();
    if (!raw) return;
    const token = raw.includes('/verify/') ? raw.split('/verify/').pop() || raw : raw;
    const res = await api.get(`/v1/records/verify/${encodeURIComponent(token)}`);
    if (res.success && res.recordType === 'PRESCRIPTION' && res.clinicalRecord) {
      setActiveTab('doctor_prescriptions');
      setRxSearch(res.clinicalRecord.prescriptionNumber || token);
      loadOrders(res.clinicalRecord.prescriptionNumber || token);
      showToast(`Verified QR: ${res.metadata?.referenceNumber} (${res.metadata?.verificationStatus})`, 'success');
    } else {
      showToast(res.message || 'QR verification failed for prescription', 'error');
    }
  };

  const handleDispenseRx = async (rxId: string, partial = false) => {
    const res = await api.post(`/v1/prescriptions/${rxId}/dispense`, {
      quantityPerItem: 1,
      partial,
    });
    if (res.success) {
      showToast(res.message || 'Prescription verified & dispensed atomically', 'success');
      if (res.receipt || res.dispensingRecord) {
        setLastReceipt(res.receipt || res.dispensingRecord);
      }
      loadOrders();
    } else {
      showToast(res.message || 'Failed to dispense prescription', 'error');
    }
  };

  const handleDownloadRxPdf = async (rx: any) => {
    const res = await api.fetchBlob(`/v1/prescriptions/${rx.id}/pdf`);
    if (!res.success || !res.blob) {
      showToast(res.message || 'Unable to download prescription PDF', 'error');
      return;
    }
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rx.prescriptionNumber || rx.id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
          onClick={() => loadOrders()}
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
        <div className="space-y-4">
          {/* Search by Prescription ID & QR Verification */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rxSearch}
                  onChange={(e) => setRxSearch(e.target.value)}
                  placeholder="Search by BHC-RX-YYYYMMDD-... or patient name"
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => loadOrders(rxSearch)}
                className="px-3.5 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold"
              >
                Search Rx
              </button>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <QrCode className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Paste QR token (BHC-VRF-...) or verify URL"
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleScanOrLookupQr}
                className="px-3.5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold whitespace-nowrap"
              >
                Verify QR
              </button>
            </div>
          </div>

          {lastReceipt && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-bold text-emerald-800">{lastReceipt.dispenseNumber}</span>
                <span className="text-emerald-900 ml-2">
                  Dispensing Receipt issued for {lastReceipt.prescriptionNumber} ({lastReceipt.pharmacyName})
                </span>
              </div>
              <button type="button" onClick={() => setLastReceipt(null)} className="text-emerald-700 font-bold underline">
                Dismiss
              </button>
            </div>
          )}

          {prescriptions.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-xs text-slate-400">
              No electronic prescriptions matched your search.
            </div>
          ) : (
            prescriptions.map((rx) => {
              const isFullyDispensed = ['DISPENSED', 'FULLY_DISPENSED'].includes(rx.status);
              const isBlocked = ['CANCELLED', 'EXPIRED'].includes(rx.status);
              return (
                <div key={rx.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <span className="font-mono text-xs font-bold text-slate-900">{rx.prescriptionNumber}</span>
                      <span className="text-xs text-slate-500 ml-3">
                        Patient: <strong>{rx.patient?.user?.fullName || 'Patient'}</strong> &bull; Dr.{' '}
                        <strong>{rx.doctor?.user?.fullName || 'Clinician'}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {rx.dispenseNumber && (
                        <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {rx.dispenseNumber}
                        </span>
                      )}
                      <StatusBadge status={rx.status || 'ISSUED'} />
                    </div>
                  </div>
                  <div className="space-y-1 text-xs">
                    {rx.items?.map((it: any) => (
                      <div key={it.id} className="text-slate-700 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>{it.medicineName}</strong> &bull; {it.dosage} &bull; {it.frequency} ({it.duration}) — {it.instructions}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          Dispensed: {it.quantityDispensed || 0}/{it.quantityPrescribed || 1}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingRxPdf(rx)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold inline-flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" /> View PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadRxPdf(rx)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!isFullyDispensed && !isBlocked ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDispenseRx(rx.id, true)}
                            className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold"
                          >
                            Partial Dispense
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDispenseRx(rx.id, false)}
                            className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Dispense Full Rx Atomically</span>
                          </button>
                        </>
                      ) : (
                        <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold">
                          {rx.status === 'CANCELLED' ? 'Cancelled' : rx.status === 'EXPIRED' ? 'Expired' : 'Verified & Fully Dispensed'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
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
      {viewingRxPdf && (
        <PdfViewerModal
          isOpen={!!viewingRxPdf}
          onClose={() => setViewingRxPdf(null)}
          title={`E-Prescription ${viewingRxPdf.prescriptionNumber}`}
          referenceNumber={viewingRxPdf.prescriptionNumber}
          pdfEndpoint={`/v1/prescriptions/${viewingRxPdf.id}/pdf`}
          fileName={`${viewingRxPdf.prescriptionNumber || viewingRxPdf.id}.pdf`}
          verificationToken={viewingRxPdf.verificationToken || viewingRxPdf.prescriptionNumber}
        />
      )}
    </div>
  );
};
