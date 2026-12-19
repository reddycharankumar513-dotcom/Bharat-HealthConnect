import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LabReportApprovalModal } from './LabReportApprovalModal';
import { UploadReportModal } from '../../components/laboratory/UploadReportModal';
import { Modal } from '../../components/common/Modal';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';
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
  Eye,
  Edit3
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export const LabDashboard: React.FC = () => {
  const { diagnosticBookings, isAuthenticated, showToast, language } = useApp();
  const [liveBookings, setLiveBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [approvalModalBooking, setApprovalModalBooking] = useState<DiagnosticBooking | null>(null);
  const [uploadModalBooking, setUploadModalBooking] = useState<DiagnosticBooking | null>(null);
  const [analyteBooking, setAnalyteBooking] = useState<any | null>(null);
  const [viewingReport, setViewingReport] = useState<any | null>(null);
  const [correctingReport, setCorrectingReport] = useState<any | null>(null);
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionNotes, setCorrectionNotes] = useState('');
  const [analyteRows, setAnalyteRows] = useState([
    { parameterName: 'Hemoglobin', observedValue: '14.1', unit: 'g/dL', referenceRange: '13.0 - 17.0', flag: 'NORMAL' },
    { parameterName: 'Total WBC Count', observedValue: '7200', unit: '/mcL', referenceRange: '4000 - 11000', flag: 'NORMAL' },
  ]);

  const handleTransitionSample = async (bookingId: string, nextStatus: string) => {
    const res = await api.patch(`/lab/bookings/${bookingId}/sample-status`, { status: nextStatus });
    if (res.success) {
      showToast(`Sample stage updated to ${nextStatus} (${res.booking?.sampleId || ''})`, 'success');
      loadBookings();
    } else {
      showToast(res.message || 'Failed to update sample lifecycle stage', 'error');
    }
  };

  const handleVerifyAndPublishReport = async (reportId: string) => {
    const vRes = await api.post(`/v1/labs/reports/${reportId}/verify`, {});
    if (!vRes.success) {
      showToast(vRes.message || 'Verification failed', 'error');
      return;
    }
    const pRes = await api.post(`/v1/labs/reports/${reportId}/publish`, {});
    if (pRes.success) {
      showToast(`Report ${pRes.report?.reportNumber || reportId} verified & published!`, 'success');
      loadBookings();
    } else {
      showToast(pRes.message || 'Publish failed', 'error');
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingReport?.id || !correctionReason.trim()) return;
    const res = await api.post(`/lab/reports/${correctingReport.id}/correct`, {
      correctionReason: correctionReason.trim(),
      summaryNotes: correctionNotes.trim() || correctingReport.summaryNotes,
    });
    if (res.success) {
      showToast(`Revised report published as ${res.report?.reportNumber || ''} v${res.newVersion}`, 'success');
      setCorrectingReport(null);
      setCorrectionReason('');
      setCorrectionNotes('');
      loadBookings();
    } else {
      showToast(res.message || 'Correction failed', 'error');
    }
  };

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
          sampleId: b.sampleId || null,
          sampleBarcode: b.sampleBarcode,
          technicianName: b.technicianName,
          report: b.report || null,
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

  const [viewMode, setViewMode] = useState<'kanban' | 'table' | 'analytics'>('kanban');
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);

  const kanbanColumns = [
    {
      id: 'requested',
      title: 'Test Requested',
      accent: 'border-t-[#2563EB]',
      badge: 'bg-blue-50 text-[#2563EB]',
      items: normalizedBookings.filter((b) => ['REQUESTED', 'BOOKED', 'Order Placed'].includes(b.status)),
    },
    {
      id: 'collected',
      title: 'Sample Collected',
      accent: 'border-t-violet-600',
      badge: 'bg-violet-50 text-violet-700',
      items: normalizedBookings.filter((b) => ['SAMPLE_COLLECTED', 'Sample Collected'].includes(b.status)),
    },
    {
      id: 'processing',
      title: 'Processing / Results',
      accent: 'border-t-[#D97706]',
      badge: 'bg-amber-50 text-amber-800',
      items: normalizedBookings.filter((b) => ['PROCESSING', 'RESULTS_ENTERED', 'Processing', 'In Transit'].includes(b.status)),
    },
    {
      id: 'verification',
      title: 'Verified / Pending Publish',
      accent: 'border-t-purple-600',
      badge: 'bg-purple-50 text-purple-800',
      items: normalizedBookings.filter((b) => ['VERIFIED', 'REPORT_UPLOADED', 'COMPLETED'].includes(b.status)),
    },
    {
      id: 'completed',
      title: 'Published',
      accent: 'border-t-[#16A34A]',
      badge: 'bg-emerald-50 text-emerald-800',
      items: normalizedBookings.filter((b) =>
        ['PUBLISHED', 'REVISED', 'AVAILABLE_TO_PATIENT', 'Verified & Approved', 'Delivered to Patient'].includes(b.status)
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      <div className="bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-subtle flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
              Diagnostic Kanban Pipeline
            </span>
            <span className="text-xs text-[#2563EB] font-semibold">Violet &amp; Clinical Blue Workspace</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#080F20] dark:text-white tracking-tight">
            {t('labDashboard', language)}
          </h1>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            5-stage requisition Kanban tracking, structured analyte results, and private authenticated PDF uploads
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 rounded-lg font-bold ${
                viewMode === 'kanban' ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Kanban Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg font-bold ${
                viewMode === 'table' ? 'bg-[#2563EB] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('analytics')}
              className={`px-3 py-1.5 rounded-lg font-bold ${
                viewMode === 'analytics' ? 'bg-slate-800 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Analytics
            </button>
          </div>
          <button
            onClick={loadBookings}
            className="p-2.5 bg-[#F5F7FA] dark:bg-[#080F20] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
            title="Refresh live bookings"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <Link
            to="/laboratory/samples"
            className="px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Sample Queue ({inProcessing})</span>
          </Link>
        </div>
      </div>

      <div className="p-3 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-xl text-xs text-blue-950 dark:text-blue-200 flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-[#2563EB] flex-shrink-0" />
        <span>
          <strong>Privacy Guarantee:</strong> Uploaded lab reports stay in private storage accessible only via RBAC-verified, patient-consented endpoints.
        </span>
      </div>

      {viewMode === 'kanban' ? (
        <div className={`grid grid-cols-1 gap-4 items-start ${selectedBooking ? 'xl:grid-cols-12' : ''}`}>
          <div className={`${selectedBooking ? 'xl:col-span-9' : ''} grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3 items-start`}>
            {kanbanColumns.map((col) => (
              <div
                key={col.id}
                className={`rounded-2xl bg-white dark:bg-[#101C26] border border-slate-200 dark:border-slate-800 border-t-4 ${col.accent} p-3.5 space-y-3 shadow-subtle min-h-[320px]`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold text-[#080F20] dark:text-white">{col.title}</h2>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${col.badge}`}>
                    {col.items.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {col.items.length === 0 ? (
                    <div className="p-4 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                      No tests in this stage
                    </div>
                  ) : (
                    col.items.map((b) => (
                      <div
                        key={b.id}
                        onClick={() => setSelectedBooking(b)}
                        className={`p-3 rounded-xl border space-y-2 text-xs cursor-pointer transition-colors ${
                          selectedBooking?.id === b.id
                            ? 'bg-violet-50/70 dark:bg-violet-950/40 border-violet-500'
                            : 'bg-[#F5F7FA] dark:bg-[#080F20] border-slate-200/80 dark:border-slate-800 hover:border-violet-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-bold text-[#2563EB]">{b.bookingRef}</span>
                          <StatusBadge status={b.status} />
                        </div>
                        <div className="font-bold text-[#080F20] dark:text-white leading-snug">{b.testName}</div>
                        <div className="text-[11px] text-[#475569] dark:text-slate-400">
                          {b.patientName} &bull; {b.collectionType}
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                          {liveBookings.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setAnalyteBooking(b)}
                              className="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <ListPlus className="w-3 h-3" /> Analytes
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setUploadModalBooking(b)}
                            className="px-2 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[10px] font-bold inline-flex items-center gap-1"
                          >
                            <UploadCloud className="w-3 h-3" /> PDF
                          </button>
                          {b.status === 'Processing' && (
                            <button
                              type="button"
                              onClick={() => setApprovalModalBooking(b)}
                              className="px-2 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <ShieldCheck className="w-3 h-3" /> Verify
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>

          {selectedBooking && (
            <aside className="xl:col-span-3 bg-white dark:bg-[#101C26] rounded-2xl border border-violet-300 dark:border-violet-800 p-4 shadow-card space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <span className="font-mono font-bold text-violet-700 dark:text-violet-300">{selectedBooking.bookingRef}</span>
                <button type="button" onClick={() => setSelectedBooking(null)} className="text-[11px] text-slate-400 hover:text-slate-700">
                  Close
                </button>
              </div>
              <div>
                <div className="font-bold text-sm text-[#080F20] dark:text-white">{selectedBooking.testName}</div>
                <div className="text-[#475569] dark:text-slate-400 mt-0.5">Patient: {selectedBooking.patientName}</div>
                <div className="text-[11px] font-mono text-slate-500">
                  Sample: {selectedBooking.sampleId || selectedBooking.sampleBarcode || 'Pending Phlebotomy'}
                </div>
                {selectedBooking.report?.reportNumber && (
                  <div className="text-[11px] font-mono font-bold text-emerald-700 mt-0.5">
                    Report ID: {selectedBooking.report.reportNumber} (v{selectedBooking.report.recordVersion || 1})
                  </div>
                )}
              </div>
              <div className="p-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#080F20] space-y-1 text-[11px]">
                <div className="font-bold text-[#2563EB]">Sample & Report Lifecycle</div>
                <div>Schedule: {selectedBooking.scheduledDate} {selectedBooking.scheduledTime}</div>
                <div>Status: <strong>{selectedBooking.status}</strong></div>
              </div>
              <div className="flex flex-col gap-2">
                {['REQUESTED', 'BOOKED', 'Order Placed'].includes(selectedBooking.status) && (
                  <button
                    type="button"
                    onClick={() => handleTransitionSample(selectedBooking.id, 'SAMPLE_COLLECTED')}
                    className="w-full py-2 rounded-xl bg-violet-600 text-white font-bold"
                  >
                    Collect Sample (Generate BHC-SMP)
                  </button>
                )}
                {['SAMPLE_COLLECTED', 'Sample Collected'].includes(selectedBooking.status) && (
                  <button
                    type="button"
                    onClick={() => handleTransitionSample(selectedBooking.id, 'PROCESSING')}
                    className="w-full py-2 rounded-xl bg-amber-600 text-white font-bold"
                  >
                    Start Lab Processing
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAnalyteBooking(selectedBooking)}
                  className="w-full py-2 rounded-xl bg-slate-800 text-white font-bold"
                >
                  Enter / Edit Structured Results
                </button>
                <button
                  type="button"
                  onClick={() => setUploadModalBooking(selectedBooking)}
                  className="w-full py-2 rounded-xl bg-[#2563EB] text-white font-bold"
                >
                  Upload Original PDF Report
                </button>
                {selectedBooking.report?.id && (
                  <>
                    <button
                      type="button"
                      onClick={() => setViewingReport(selectedBooking.report)}
                      className="w-full py-2 rounded-xl bg-teal-600 text-white font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> View / Download PDF
                    </button>
                    {!['PUBLISHED', 'AVAILABLE_TO_PATIENT', 'REVISED'].includes(selectedBooking.report.status) && (
                      <button
                        type="button"
                        onClick={() => handleVerifyAndPublishReport(selectedBooking.report.id)}
                        className="w-full py-2 rounded-xl bg-emerald-600 text-white font-bold"
                      >
                        Verify & Publish Report
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCorrectingReport(selectedBooking.report);
                        setCorrectionNotes(selectedBooking.report.summaryNotes || '');
                      }}
                      className="w-full py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Issue Corrected Version
                    </button>
                  </>
                )}
              </div>
            </aside>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-[#101C26] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F5F7FA] dark:bg-[#080F20] text-[#475569] uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3 font-bold">Ref</th>
                <th className="px-4 py-3 font-bold">Test</th>
                <th className="px-4 py-3 font-bold">Patient</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {normalizedBookings.map((b) => (
                <tr key={b.id} className="hover:bg-[#F5F7FA]/70 dark:hover:bg-[#080F20]/40">
                  <td className="px-4 py-3 font-mono font-bold text-[#2563EB]">{b.bookingRef}</td>
                  <td className="px-4 py-3 font-bold">{b.testName}</td>
                  <td className="px-4 py-3">{b.patientName}</td>
                  <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button type="button" onClick={() => setSelectedBooking(b)} className="text-violet-700 font-bold hover:underline">
                      Inspect
                    </button>
                    <button type="button" onClick={() => setUploadModalBooking(b)} className="text-[#2563EB] font-bold hover:underline">
                      Upload PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Total Test Orders" value={totalBookings} subtitle="Scoped to your lab" icon={<FlaskConical className="w-5 h-5 text-violet-600" />} iconBgColor="bg-violet-50" />
            <StatCard title="Active in Processing" value={inProcessing} subtitle="Collection & analytical phase" icon={<Clock className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
            <StatCard title="Pending Phlebotomy" value={pendingCollection} subtitle="Awaiting sample barcode" icon={<Barcode className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
            <StatCard title="Delivered Reports" value={completed} subtitle="Available to patient" icon={<CheckCircle2 className="w-5 h-5 text-[#16A34A]" />} iconBgColor="bg-emerald-50" />
          </div>

          <div className="bg-white dark:bg-[#101C26] p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-subtle space-y-4">
            <h3 className="text-base font-bold text-[#080F20] dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-violet-600" />
              Live Diagnostic Pipeline Breakdown
            </h3>
            <div className="h-56 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyTestVolume}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#7c3aed" radius={[6, 6, 0, 0]} name="Bookings" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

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

      {viewingReport && (
        <PdfViewerModal
          isOpen={!!viewingReport}
          onClose={() => setViewingReport(null)}
          title={`Diagnostic Report ${viewingReport.reportNumber || viewingReport.id}`}
          referenceNumber={viewingReport.reportNumber || viewingReport.id}
          pdfEndpoint={`/v1/labs/reports/${viewingReport.id}/pdf`}
          fileName={`${viewingReport.reportNumber || viewingReport.id}.pdf`}
          verificationToken={viewingReport.verificationToken || viewingReport.reportNumber}
        />
      )}

      {correctingReport && (
        <Modal
          isOpen={!!correctingReport}
          onClose={() => setCorrectingReport(null)}
          title={`Correct Published Report (${correctingReport.reportNumber || correctingReport.id})`}
          subtitle="Retains original BHC-LAB ID, increments version number, archives prior version & logs audit"
          maxWidth="md"
        >
          <form onSubmit={handleSubmitCorrection} className="space-y-3 text-xs">
            <div>
              <label className="font-bold block mb-1">Authorized Correction Reason *</label>
              <input
                type="text"
                required
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="e.g. Updated HbA1c unit calibration per rerun QC"
                className="w-full p-2.5 border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="font-bold block mb-1">Updated Pathologist Impression</label>
              <textarea
                rows={3}
                value={correctionNotes}
                onChange={(e) => setCorrectionNotes(e.target.value)}
                className="w-full p-2.5 border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCorrectingReport(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold">
                Publish Correction (v+1)
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
