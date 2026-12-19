import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LabReportApprovalModal } from './LabReportApprovalModal';
import { UploadReportModal } from '../../components/laboratory/UploadReportModal';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';
import { DiagnosticBooking } from '../../types';
import {
  Search,
  CheckCircle2,
  ArrowRight,
  Barcode,
  UploadCloud,
  RefreshCw,
  Eye,
  Download,
} from 'lucide-react';

const DB_STAGES = [
  'BOOKED',
  'SAMPLE_COLLECTED',
  'PROCESSING',
  'COMPLETED',
  'REPORT_UPLOADED',
  'AVAILABLE_TO_PATIENT',
] as const;

export const LabSampleTrackingPage: React.FC = () => {
  const { diagnosticBookings, updateSampleStatus, isAuthenticated, showToast } = useApp();
  const [liveBookings, setLiveBookings] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeApproval, setActiveApproval] = useState<DiagnosticBooking | null>(null);
  const [uploadTarget, setUploadTarget] = useState<DiagnosticBooking | null>(null);
  const [viewingPdfBooking, setViewingPdfBooking] = useState<any | null>(null);

  const handleDownloadReport = async (booking: any) => {
    const rep = booking.report;
    if (!rep?.id) return;
    const dlName = `${rep.reportNumber || booking.bookingRef || rep.id}.pdf`;
    showToast(`Downloading report: ${dlName}`, 'info');
    const res = await api.fetchBlob(`/v1/labs/reports/${rep.id}/pdf`);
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

  const loadBookings = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const res = await api.get('/lab/bookings');
      if (res.success && Array.isArray(res.bookings)) setLiveBookings(res.bookings);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, [isAuthenticated]);

  const rows: any[] =
    liveBookings.length > 0
      ? liveBookings.map((b) => ({
          id: b.id,
          bookingRef: b.bookingRef,
          testId: b.testId,
          testName: b.test?.name || 'Diagnostic Panel',
          patientId: b.patientId || '',
          patientName: b.patient?.user?.fullName || 'Patient',
          patientPhone: b.patient?.user?.phone || '',
          collectionType: b.collectionType,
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

  const filteredBookings = rows.filter(
    (b) =>
      b.testName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.bookingRef.toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(b.report?.reportNumber || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStageIndex = (status: string) => {
    const idx = DB_STAGES.indexOf(status as any);
    if (idx !== -1) return idx;
    const legacy = ['Order Placed', 'Sample Collected', 'In Transit', 'Processing', 'Verified & Approved', 'Delivered to Patient'];
    return Math.max(0, legacy.indexOf(status));
  };

  const handleAdvanceStage = async (booking: DiagnosticBooking) => {
    const idx = getStageIndex(booking.status);
    if (idx >= DB_STAGES.length - 1) return;
    const nextStage = DB_STAGES[idx + 1];

    if (liveBookings.length > 0 && isAuthenticated) {
      const res = await api.put(`/lab/bookings/${booking.id}/sample-status`, {
        status: nextStage,
        technicianName: booking.technicianName || 'Lab Technician',
      });
      if (res.success) {
        showToast(res.message || `Updated to ${nextStage}`, 'success');
        loadBookings();
      } else {
        showToast(res.message || 'Failed to update sample stage', 'error');
      }
      return;
    }

    updateSampleStatus(booking.id, nextStage as any);
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Barcoded Sample & Diagnostic Workflow Tracking
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track specimen lifecycle from phlebotomy collection to encrypted patient PDF report release
          </p>
        </div>

        <button
          onClick={loadBookings}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Queue</span>
        </button>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by Booking Ref, Patient Name, or Test Name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
          />
        </div>
      </div>

      <div className="space-y-4">
        {filteredBookings.map((booking) => {
          const currentStageIdx = getStageIndex(booking.status);

          return (
            <div
              key={booking.id}
              className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-5"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                      Ref: {booking.bookingRef}
                    </span>
                    <StatusBadge status={booking.status} />
                  </div>
                  <h3 className="font-bold text-base text-slate-900">{booking.testName}</h3>
                  <p className="text-xs text-slate-500">
                    Patient: <strong>{booking.patientName}</strong> • {booking.collectionType}
                  </p>
                </div>

                <div className="text-left sm:text-right text-xs">
                  <div className="flex items-center gap-1.5 font-mono text-slate-700 font-bold bg-slate-100 px-2.5 py-1 rounded-lg">
                    <Barcode className="w-4 h-4 text-slate-500" />
                    <span>{booking.sampleBarcode || 'BAR-PENDING'}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    Scheduled: {booking.scheduledDate} at {booking.scheduledTime}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center text-[10px] font-semibold text-slate-600">
                {DB_STAGES.map((stg, idx) => {
                  const isCompleted = idx <= currentStageIdx;
                  const isCurrent = idx === currentStageIdx;
                  return (
                    <div
                      key={stg}
                      className={`p-2 rounded-xl border transition-all ${
                        isCurrent
                          ? 'bg-teal-600 text-white border-teal-600 font-bold'
                          : isCompleted
                            ? 'bg-teal-50 text-teal-800 border-teal-200'
                            : 'bg-slate-50 text-slate-400 border-slate-100'
                      }`}
                    >
                      {idx + 1}. {stg.replace(/_/g, ' ')}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-500">
                  Phlebotomist / Tech: <strong>{booking.technicianName || 'Assigned Lab Team'}</strong>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {currentStageIdx < DB_STAGES.length - 1 && (
                    <button
                      onClick={() => handleAdvanceStage(booking)}
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                    >
                      <span>Advance to: {DB_STAGES[currentStageIdx + 1].replace(/_/g, ' ')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() => setUploadTarget(booking)}
                    className="px-3.5 py-2 bg-medblue-700 hover:bg-medblue-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Upload Verified Report</span>
                  </button>

                  {booking.report?.id && (
                    <>
                      <button
                        type="button"
                        onClick={() => setViewingPdfBooking(booking)}
                        className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Report</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadReport(booking)}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Report</span>
                      </button>
                    </>
                  )}

                  {booking.status === 'AVAILABLE_TO_PATIENT' && (
                    <span className="text-emerald-700 font-bold text-xs bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Available to Patient
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <UploadReportModal
        isOpen={!!uploadTarget}
        onClose={() => setUploadTarget(null)}
        booking={uploadTarget}
        onSuccess={loadBookings}
      />

      <LabReportApprovalModal
        isOpen={!!activeApproval}
        onClose={() => setActiveApproval(null)}
        booking={activeApproval}
      />

      {viewingPdfBooking?.report && (
        <PdfViewerModal
          isOpen={!!viewingPdfBooking}
          onClose={() => setViewingPdfBooking(null)}
          title={`${viewingPdfBooking.testName} (${viewingPdfBooking.report.reportNumber || viewingPdfBooking.bookingRef})`}
          referenceNumber={viewingPdfBooking.report.reportNumber || viewingPdfBooking.bookingRef}
          pdfEndpoint={`/v1/labs/reports/${viewingPdfBooking.report.id}/pdf`}
          fileName={`${viewingPdfBooking.report.reportNumber || viewingPdfBooking.bookingRef}.pdf`}
          verificationToken={viewingPdfBooking.report.verificationToken || viewingPdfBooking.report.reportNumber}
        />
      )}
    </div>
  );
};
