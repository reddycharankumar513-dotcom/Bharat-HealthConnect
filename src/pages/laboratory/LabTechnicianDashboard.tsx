import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FlaskConical,
  QrCode,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ClipboardCheck,
  ShieldCheck,
  Eye,
  Download,
  UploadCloud,
  FileText,
  ListPlus,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';
import { UploadReportModal } from '../../components/laboratory/UploadReportModal';
import { Modal } from '../../components/common/Modal';

export const LabTechnicianDashboard: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<any[]>([]);
  const [barcodeFilter, setBarcodeFilter] = useState('');
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'WITH_REPORT'>('ALL');
  const [qcPassedMap, setQcPassedMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  const [viewingReport, setViewingReport] = useState<{ report: any; booking: any } | null>(null);
  const [uploadBooking, setUploadBooking] = useState<any | null>(null);
  const [analyteBooking, setAnalyteBooking] = useState<any | null>(null);
  const [analyteRows, setAnalyteRows] = useState([
    { parameterName: 'Hemoglobin', observedValue: '14.1', unit: 'g/dL', referenceRange: '13.0 - 17.0', flag: 'NORMAL' },
    { parameterName: 'Total WBC Count', observedValue: '7200', unit: '/mcL', referenceRange: '4000 - 11000', flag: 'NORMAL' },
  ]);

  const loadBench = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res: any = await api.get('/lab/bookings');
      if (res.success && Array.isArray(res.bookings)) {
        setBookings(res.bookings);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBench();
  }, [isAuthenticated]);

  const updateStage = async (bookingId: string, status: string) => {
    const res: any = await api.patch(`/lab/bookings/${bookingId}/sample-status`, { status });
    if (res.success) {
      showToast(`Sample ${status.replace(/_/g, ' ')} recorded cleanly.`, 'success');
      loadBench();
    } else {
      showToast(res.message || 'Status update failed.', 'error');
    }
  };

  const handleDownloadReport = async (report: any, booking: any) => {
    const dlName = `${report.reportNumber || booking.bookingRef || report.id}.pdf`;
    showToast(`Downloading report: ${dlName}`, 'info');
    const res = await api.fetchBlob(`/v1/labs/reports/${report.id}/pdf`);
    if (!res.success || !res.blob) {
      showToast(res.message || 'Failed to download diagnostic report PDF.', 'error');
      return;
    }
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = dlName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${dlName}`, 'success');
  };

  const handleSaveAnalytes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!analyteBooking) return;
    const res: any = await api.post(`/lab/bookings/${analyteBooking.id}/results`, {
      entries: analyteRows,
      summaryNotes: `Structured analytes submitted from Lab Technician bench for ${analyteBooking.test?.name || 'Diagnostic Panel'}`,
    });
    if (res.success) {
      showToast(`Report ${res.report?.reportNumber || ''} generated and ready to view/download.`, 'success');
      setAnalyteBooking(null);
      loadBench();
    } else {
      showToast(res.message || 'Failed to save analyte results.', 'error');
    }
  };

  const reportsCount = bookings.filter((b) => Boolean(b.report?.id)).length;

  const filtered = bookings.filter((b) => {
    if (queueFilter === 'WITH_REPORT' && !b.report?.id) return false;
    const q = barcodeFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      String(b.bookingRef || '').toLowerCase().includes(q) ||
      String(b.sampleId || '').toLowerCase().includes(q) ||
      String(b.report?.reportNumber || '').toLowerCase().includes(q) ||
      String(b.test?.name || '').toLowerCase().includes(q) ||
      String(b.patient?.user?.fullName || '').toLowerCase().includes(q) ||
      String(b.sample?.barcode || b.sampleBarcode || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-12">
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated min-w-0">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-400/30 text-[10px] font-bold uppercase tracking-wider">
            NABL Diagnostic Bench
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Laboratory Technician Sample Bench</h1>
          <p className="text-xs text-slate-300">
            Barcode scan tracking, QC sign-off, analyte entry, PDF report viewing &amp; authenticated report download
          </p>
        </div>
        <button
          type="button"
          onClick={loadBench}
          className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Bench</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Assigned Queue" value={bookings.length} subtitle="All lab specimens" icon={<FlaskConical className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="In Processing" value={bookings.filter((b) => ['SAMPLE_COLLECTED', 'PROCESSING'].includes(b.status)).length} subtitle="Active analyzers" icon={<ClipboardCheck className="w-5 h-5 text-[#0D9488]" />} iconBgColor="bg-teal-50" />
        <StatCard title="QC Checked" value={Object.values(qcPassedMap).filter(Boolean).length} subtitle="Bench control pass" icon={<ShieldCheck className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Reports Ready" value={reportsCount} subtitle="View & download PDF" icon={<FileText className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-[#071A2B]">Sample Barcodes, Processing &amp; Reports</h2>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setQueueFilter('ALL')}
                className={`px-3 py-1 rounded-lg ${queueFilter === 'ALL' ? 'bg-white text-[#071A2B] shadow-2xs' : 'text-slate-600'}`}
              >
                All ({bookings.length})
              </button>
              <button
                type="button"
                onClick={() => setQueueFilter('WITH_REPORT')}
                className={`px-3 py-1 rounded-lg ${queueFilter === 'WITH_REPORT' ? 'bg-white text-[#071A2B] shadow-2xs' : 'text-slate-600'}`}
              >
                With Report ({reportsCount})
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs w-full sm:w-80">
            <QrCode className="w-4 h-4 text-[#0D9488]" />
            <input
              value={barcodeFilter}
              onChange={(e) => setBarcodeFilter(e.target.value)}
              placeholder="Search Report ID (BHC-LAB), Req ID, Barcode..."
              className="bg-transparent flex-1 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No diagnostic sample bookings or reports match the current filter.</p>
          ) : (
            filtered.map((b) => {
              const normalizedBooking = {
                id: b.id,
                bookingRef: b.bookingRef,
                testId: b.testId,
                testName: b.test?.name || 'Diagnostic Panel',
                patientId: b.patientId || '',
                patientName: b.patient?.user?.fullName || 'Authorized Patient',
                patientPhone: b.patient?.user?.phone || '',
                collectionType: b.collectionType,
                scheduledDate: b.scheduledDate,
                scheduledTime: b.scheduledTime,
                status: b.status,
                sampleBarcode: b.sampleBarcode || b.sample?.barcode,
                technicianName: b.technicianName,
                priceINR: b.test?.priceINR || 0,
              };

              return (
                <div
                  key={b.id}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#071A2B]">{b.bookingRef}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-mono font-bold text-[10px]">
                        {b.sampleId || b.sample?.barcode || b.sampleBarcode || `BC-${b.bookingRef}`}
                      </span>
                      {b.report?.reportNumber && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold text-[10px]">
                          {b.report.reportNumber} (v{b.report.recordVersion || 1})
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold text-[10px]">{b.status}</span>
                    </div>
                    <div className="font-semibold text-slate-900">{b.test?.name || 'Diagnostic Panel'}</div>
                    <div className="text-slate-500">
                      Patient: {b.patient?.user?.fullName || 'Authorized Patient'} &bull; Collection: {b.collectionType}
                      {b.report?.fileName ? ` • File: ${b.report.fileName}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQcPassedMap((p) => ({ ...p, [b.id]: !p[b.id] }))}
                      className={`px-3 py-1.5 rounded-xl font-bold border ${
                        qcPassedMap[b.id] ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {qcPassedMap[b.id] ? 'QC Verified ✓' : 'Mark QC Pass'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStage(b.id, 'SAMPLE_COLLECTED')}
                      className="px-2.5 py-1.5 bg-sky-600 text-white rounded-xl font-bold"
                    >
                      Accept Sample
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStage(b.id, 'PROCESSING')}
                      className="px-2.5 py-1.5 bg-[#0D9488] text-white rounded-xl font-bold"
                    >
                      Run Analyzer
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalyteBooking(b)}
                      className="px-2.5 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold inline-flex items-center gap-1"
                    >
                      <ListPlus className="w-3.5 h-3.5" /> Enter Analytes
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadBooking(normalizedBooking)}
                      className="px-2.5 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-bold inline-flex items-center gap-1"
                    >
                      <UploadCloud className="w-3.5 h-3.5" /> Upload PDF
                    </button>
                    {b.report?.id && (
                      <>
                        <button
                          type="button"
                          onClick={() => setViewingReport({ report: b.report, booking: b })}
                          className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl font-bold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> View Report
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadReport(b.report, b)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Download Report
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => updateStage(b.id, 'SAMPLE_REJECTED')}
                      className="px-2.5 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl font-bold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {analyteBooking && (
        <Modal
          isOpen={!!analyteBooking}
          onClose={() => setAnalyteBooking(null)}
          title={`Structured Results: ${analyteBooking.test?.name || 'Diagnostic Panel'}`}
          subtitle={`Request Ref: ${analyteBooking.bookingRef}`}
          maxWidth="lg"
        >
          <form onSubmit={handleSaveAnalytes} className="space-y-3">
            {analyteRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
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
                  setAnalyteRows([
                    ...analyteRows,
                    { parameterName: '', observedValue: '', unit: '', referenceRange: '', flag: 'NORMAL' },
                  ])
                }
                className="px-3 py-1.5 bg-slate-100 rounded-xl text-xs font-bold text-slate-700"
              >
                + Add Analyte Row
              </button>
              <button type="submit" className="px-4 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold">
                Generate &amp; Save Report
              </button>
            </div>
          </form>
        </Modal>
      )}

      <UploadReportModal
        isOpen={!!uploadBooking}
        onClose={() => setUploadBooking(null)}
        booking={uploadBooking}
        onSuccess={loadBench}
      />

      {viewingReport && (
        <PdfViewerModal
          isOpen={!!viewingReport}
          onClose={() => setViewingReport(null)}
          title={`${viewingReport.booking?.test?.name || 'Diagnostic Report'} (${viewingReport.report.reportNumber || viewingReport.report.id})`}
          referenceNumber={viewingReport.report.reportNumber || viewingReport.booking?.bookingRef || viewingReport.report.id}
          pdfEndpoint={`/v1/labs/reports/${viewingReport.report.id}/pdf`}
          fileName={`${viewingReport.report.reportNumber || viewingReport.booking?.bookingRef || viewingReport.report.id}.pdf`}
          verificationToken={viewingReport.report.verificationToken || viewingReport.report.reportNumber || viewingReport.report.id}
          onVerifyClick={(tok) => navigate(`/verify/${encodeURIComponent(tok)}`)}
        />
      )}
    </div>
  );
};
