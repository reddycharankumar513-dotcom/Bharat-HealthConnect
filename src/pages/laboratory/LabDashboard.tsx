import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LabReportApprovalModal } from './LabReportApprovalModal';
import { UploadReportModal } from '../../components/laboratory/UploadReportModal';
import { Modal } from '../../components/common/Modal';
import { DiagnosticBooking } from '../../types';
import {
  FlaskConical,
  ClipboardCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  ShieldCheck,
  Barcode,
  UploadCloud,
  FileCheck2,
  ListPlus,
  RefreshCw,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export const LabDashboard: React.FC = () => {
  const { diagnosticBookings, isAuthenticated, showToast } = useApp();
  const [liveBookings, setLiveBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [approvalModalBooking, setApprovalModalBooking] = useState<DiagnosticBooking | null>(null);
  const [uploadModalBooking, setUploadModalBooking] = useState<DiagnosticBooking | null>(null);
  const [analyteBooking, setAnalyteBooking] = useState<any | null>(null);
  const [analyteRows, setAnalyteRows] = useState([
    { parameterName: 'Hemoglobin', observedValue: '14.1', unit: 'g/dL', referenceRange: '13.0 - 17.0', flag: 'NORMAL' },
    { parameterName: 'Total WBC Count', observedValue: '7200', unit: '/mcL', referenceRange: '4000 - 11000', flag: 'NORMAL' },
  ]);

  const loadBookings = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await api.get('/lab/bookings');
      if (res.success && Array.isArray(res.bookings)) {
        setLiveBookings(res.bookings);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, [isAuthenticated]);

  const normalizedBookings: any[] =
    liveBookings.length > 0
      ? liveBookings.map((b) => ({
          id: b.id,
          bookingRef: b.bookingRef,
          testId: b.testId,
          testName: b.test?.name || 'Diagnostic Panel',
          patientId: b.patientId || '',
          patientName: b.patient?.user?.fullName || 'Patient',
          patientPhone: b.patient?.user?.phone || '',
          collectionType: b.collectionType as 'Home Collection' | 'Lab Visit',
          scheduledDate: b.scheduledDate,
          scheduledTime: b.scheduledTime,
          status: b.status,
          sampleBarcode: b.sampleBarcode,
          technicianName: b.technicianName,
          priceINR: b.test?.priceINR || 0,
          isDemo: false,
        }))
      : diagnosticBookings;

  const totalBookings = normalizedBookings.length;
  const inProcessing = normalizedBookings.filter((b) => ['PROCESSING', 'Processing', 'In Transit', 'SAMPLE_COLLECTED'].includes(b.status)).length;
  const pendingCollection = normalizedBookings.filter((b) => ['BOOKED', 'Order Placed'].includes(b.status)).length;
  const completed = normalizedBookings.filter((b) =>
    ['AVAILABLE_TO_PATIENT', 'REPORT_UPLOADED', 'COMPLETED', 'Verified & Approved', 'Delivered to Patient'].includes(b.status)
  ).length;

  const weeklyTestVolume = [
    { day: 'Booked', count: pendingCollection },
    { day: 'Processing', count: inProcessing },
    { day: 'Published', count: completed },
    { day: 'Total', count: totalBookings },
  ];

  const handleSaveAnalytes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!analyteBooking) return;
    const res = await api.post(`/lab/bookings/${analyteBooking.id}/results`, {
      entries: analyteRows,
      summaryNotes: `Structured analytes published for ${analyteBooking.testName}`,
    });
    if (res.success) {
      showToast(res.message || 'Structured analyte values published!', 'success');
      setAnalyteBooking(null);
      loadBookings();
    } else {
      showToast(res.message || 'Failed to save analytes', 'error');
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="bg-gradient-to-r from-amber-700 via-teal-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
              NABL Bio-Path Laboratory Console
            </span>
            <span className="text-xs text-amber-200">Org-Isolated Secure Storage</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Bharat Diagnostic Hub</h1>
          <p className="text-xs text-slate-300">
            Barcoded phlebotomy tracking, structured analyte results, and authenticated private PDF report storage
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadBookings}
            className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold"
            title="Refresh live bookings"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link
            to="/laboratory/samples"
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors flex items-center gap-1.5"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Sample Tracking Queue ({inProcessing})</span>
          </Link>
        </div>
      </div>

      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
        <span>
          <strong>Privacy Guarantee:</strong> Uploaded lab reports are stored in private server directories (`uploads/reports`) accessible only via RBAC-verified, consented download endpoints.
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Test Orders"
          value={totalBookings}
          subtitle="Scoped to your lab"
          icon={<FlaskConical className="w-5 h-5 text-amber-600" />}
          iconBgColor="bg-amber-50"
        />
        <StatCard
          title="Active in Processing"
          value={inProcessing}
          subtitle="Collection & analytical phase"
          icon={<Clock className="w-5 h-5 text-teal-600" />}
          iconBgColor="bg-teal-50"
        />
        <StatCard
          title="Pending Phlebotomy"
          value={pendingCollection}
          subtitle="Awaiting sample barcode"
          icon={<Barcode className="w-5 h-5 text-indigo-600" />}
          iconBgColor="bg-indigo-50"
        />
        <StatCard
          title="Delivered Reports"
          value={completed}
          subtitle="Available to patient"
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
          iconBgColor="bg-emerald-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-slate-200 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Active Diagnostic Requisitions</h3>
            <Link to="/laboratory/samples" className="text-xs text-amber-600 font-bold hover:underline">
              Open Workflow Console →
            </Link>
          </div>

          <div className="space-y-3">
            {normalizedBookings.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-600">{b.bookingRef}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <h4 className="font-bold text-slate-900 mt-1">{b.testName}</h4>
                  <p className="text-slate-500 text-[11px] mt-0.5">
                    Patient: <strong>{b.patientName}</strong> • {b.collectionType} ({b.scheduledDate})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                  {liveBookings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAnalyteBooking(b)}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center gap-1"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      <span>Enter Analytes</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setUploadModalBooking(b)}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs flex items-center gap-1"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Upload PDF</span>
                  </button>

                  {b.status === 'Processing' && (
                    <button
                      onClick={() => setApprovalModalBooking(b)}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Review</span>
                    </button>
                  )}

                  {['AVAILABLE_TO_PATIENT', 'Verified & Approved', 'Delivered to Patient'].includes(b.status) && (
                    <span className="text-emerald-700 font-bold text-[11px] bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 flex items-center gap-1">
                      <FileCheck2 className="w-3 h-3 text-emerald-600" />
                      <span>Published</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-slate-200 shadow-card space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-600" />
            Live Diagnostic Pipeline Breakdown
          </h3>
          <div className="h-56 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyTestVolume}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#d97706" radius={[6, 6, 0, 0]} name="Bookings" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Structured Analyte Entry Modal */}
      {analyteBooking && (
        <Modal
          isOpen={!!analyteBooking}
          onClose={() => setAnalyteBooking(null)}
          title={`Structured Results: ${analyteBooking.testName}`}
          subtitle={`Booking Ref: ${analyteBooking.bookingRef}`}
          maxWidth="lg"
        >
          <form onSubmit={handleSaveAnalytes} className="space-y-3">
            {analyteRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-5 gap-2 text-xs">
                <input
                  value={row.parameterName}
                  onChange={(e) => {
                    const copy = [...analyteRows];
                    copy[idx].parameterName = e.target.value;
                    setAnalyteRows(copy);
                  }}
                  placeholder="Parameter"
                  className="p-2 border border-slate-200 rounded-lg"
                />
                <input
                  value={row.observedValue}
                  onChange={(e) => {
                    const copy = [...analyteRows];
                    copy[idx].observedValue = e.target.value;
                    setAnalyteRows(copy);
                  }}
                  placeholder="Value"
                  className="p-2 border border-slate-200 rounded-lg"
                />
                <input
                  value={row.unit}
                  onChange={(e) => {
                    const copy = [...analyteRows];
                    copy[idx].unit = e.target.value;
                    setAnalyteRows(copy);
                  }}
                  placeholder="Unit"
                  className="p-2 border border-slate-200 rounded-lg"
                />
                <input
                  value={row.referenceRange}
                  onChange={(e) => {
                    const copy = [...analyteRows];
                    copy[idx].referenceRange = e.target.value;
                    setAnalyteRows(copy);
                  }}
                  placeholder="Ref Range"
                  className="p-2 border border-slate-200 rounded-lg"
                />
                <select
                  value={row.flag}
                  onChange={(e) => {
                    const copy = [...analyteRows];
                    copy[idx].flag = e.target.value;
                    setAnalyteRows(copy);
                  }}
                  className="p-2 border border-slate-200 rounded-lg"
                >
                  <option value="NORMAL">NORMAL</option>
                  <option value="LOW">LOW</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
            ))}
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() =>
                  setAnalyteRows([...analyteRows, { parameterName: '', observedValue: '', unit: '', referenceRange: '', flag: 'NORMAL' }])
                }
                className="px-3 py-1.5 bg-slate-100 rounded-xl text-xs font-bold text-slate-700"
              >
                + Add Analyte Row
              </button>
              <button type="submit" className="px-4 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold">
                Publish Structured Results
              </button>
            </div>
          </form>
        </Modal>
      )}

      <UploadReportModal
        isOpen={!!uploadModalBooking}
        onClose={() => setUploadModalBooking(null)}
        booking={uploadModalBooking}
        onSuccess={loadBookings}
      />

      <LabReportApprovalModal
        isOpen={!!approvalModalBooking}
        onClose={() => setApprovalModalBooking(null)}
        booking={approvalModalBooking}
      />
    </div>
  );
};
