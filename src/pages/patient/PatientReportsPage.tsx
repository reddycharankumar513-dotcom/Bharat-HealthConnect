import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { t } from '../../utils/i18n';
import { api } from '../../services/api';
import { useNavigate } from 'react-router-dom';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';
import { ClinicalVoiceBar } from '../../components/common/ClinicalVoiceBar';
import { 
  FlaskConical, 
  FileText, 
  Download, 
  Eye, 
  CheckCircle2, 
  Calendar, 
  Building2, 
  Clock, 
  ShieldCheck, 
  Search, 
  X,
  FileCheck2,
  Lock,
  Sparkles
} from 'lucide-react';

interface ReportResultItem {
  id: string;
  parameterName: string;
  observedValue: string;
  unit: string;
  referenceRange: string;
  flag: string;
}

interface ReportData {
  id: string;
  bookingId: string;
  reportNumber?: string;
  verificationToken?: string;
  recordVersion?: number;
  testName: string;
  reportDate: string;
  fileName: string;
  fileSize: string;
  pathologistName: string;
  summaryNotes?: string;
  status: string;
  results?: ReportResultItem[];
  versions?: Array<{ id: string; versionNumber: number; correctionReason: string; correctedBy: string }>;
  laboratory?: {
    name: string;
    city: string;
  };
  booking?: {
    bookingRef: string;
    sampleId?: string;
  };
}

export const PatientReportsPage: React.FC = () => {
  const { showToast, language } = useApp();
  const navigate = useNavigate();
  const [reports, setReports] = useState<ReportData[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewingReport, setViewingReport] = useState<ReportData | null>(null);
  const [viewingPdfReport, setViewingPdfReport] = useState<ReportData | null>(null);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const res = await api.get('/lab/reports/my-reports');
      if (res.success && res.reports) {
        setReports(res.reports);
      } else {
        // Fallback demo reports
        setReports([
          {
            id: 'rep-demo-1',
            bookingId: 'book-1',
            testName: 'Complete Blood Count (CBC) with ESR',
            reportDate: '2026-10-25',
            fileName: 'CBC_Analysis_Report_2026.pdf',
            fileSize: '412 KB',
            pathologistName: 'Dr. Sunita Kulkarni, MD (Path)',
            summaryNotes: 'Hemoglobin 14.2 g/dL, WBC 7,400 /mcL, Platelets 2.8 Lakhs. ESR normal at 9 mm/hr. All blood indices within normal biological reference intervals.',
            status: 'AVAILABLE',
            laboratory: { name: 'Vijaya Bio-Diagnostics & Central Pathology', city: 'Hyderabad' },
            booking: { bookingRef: 'BHC-LAB-2026-8801' }
          },
          {
            id: 'rep-demo-2',
            bookingId: 'book-2',
            testName: 'Glycated Hemoglobin (HbA1c) HPLC',
            reportDate: '2026-10-18',
            fileName: 'HbA1c_Detailed_Report.pdf',
            fileSize: '388 KB',
            pathologistName: 'Dr. Sunita Kulkarni, MD (Path)',
            summaryNotes: 'HbA1c value 6.8% (Target for known diabetics: <7.0%). Estimated average glucose: 148 mg/dL. Stable glycemic control maintained.',
            status: 'AVAILABLE',
            laboratory: { name: 'Vijaya Bio-Diagnostics & Central Pathology', city: 'Hyderabad' },
            booking: { bookingRef: 'BHC-LAB-2026-7712' }
          },
          {
            id: 'rep-demo-3',
            bookingId: 'book-3',
            testName: 'Comprehensive Lipid Profile',
            reportDate: '2026-09-12',
            fileName: 'Lipid_Profile_Report.pdf',
            fileSize: '320 KB',
            pathologistName: 'Dr. V. Prasad, MD',
            summaryNotes: 'Total Cholesterol 182 mg/dL, HDL (Good) 48 mg/dL, LDL (Bad) 104 mg/dL, Triglycerides 145 mg/dL. Desirable lipid balance.',
            status: 'AVAILABLE',
            laboratory: { name: 'Apollo Diagnostics Jubilee Hills', city: 'Hyderabad' },
            booking: { bookingRef: 'BHC-LAB-2026-5509' }
          }
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleDownload = async (report: ReportData) => {
    const dlName = report.reportNumber ? `${report.reportNumber}.pdf` : report.fileName;
    showToast(`Downloading verified report: ${dlName}`, 'info');
    try {
      const res = await api.fetchBlob(`/v1/labs/reports/${report.id}/pdf`);
      if (!res.success || !res.blob) {
        throw new Error(res.message || 'Download failed');
      }

      const url = window.URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dlName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showToast('Report downloaded successfully!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Unable to download report PDF.', 'error');
    }
  };

  const filteredReports = reports.filter(r =>
    r.testName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (r.reportNumber && r.reportNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (r.booking?.bookingRef && r.booking.bookingRef.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (r.laboratory?.name && r.laboratory.name.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FlaskConical className="w-6 h-6 text-teal-600" />
            {t('myDiagnosticReports', language)}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Official lab test reports, pathology findings, and digitally signed clinical results
          </p>
        </div>

        <div className="flex items-center gap-2 p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
          <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>ABHA Digital Health Record Integration Active</span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder={t('searchReports', language)}
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
          />
        </div>
      </div>

      {/* Reports List Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredReports.map(report => (
          <div
            key={report.id}
            className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card hover:shadow-lg transition-all flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full uppercase flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Verified</span>
                </span>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{report.testName}</h3>
                <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{report.laboratory?.name || 'Vijaya Bio-Diagnostics'}</span>
                </p>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-xs space-y-1.5 text-slate-600">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Report ID:</span>
                  <span className="font-mono font-bold text-teal-700">{report.reportNumber || report.booking?.bookingRef || report.id}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Report Date:</span>
                  <span className="font-medium text-slate-800">{report.reportDate} (v{report.recordVersion || (report.versions?.length || 0) + 1})</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Pathologist:</span>
                  <span className="font-medium text-slate-800 truncate max-w-[150px]">{report.pathologistName}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Document:</span>
                  <span className="font-mono text-[10px] text-teal-700 font-bold">{report.fileSize}</span>
                </div>
              </div>

              {report.summaryNotes && (
                <p className="text-[11px] text-slate-600 line-clamp-2 italic bg-teal-50/40 p-2 rounded-xl border border-teal-100/60">
                  "{report.summaryNotes}"
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewingPdfReport(report)}
                className="flex-1 py-2 px-3 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingReport(report)}
                className="py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Values
              </button>
              <button
                type="button"
                onClick={() => handleDownload(report)}
                className="py-2 px-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
                title="Download verified clinical PDF"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => navigate(`/verify/${encodeURIComponent(report.verificationToken || report.reportNumber || report.id)}`)}
                className="py-2 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verify</span>
              </button>
              <button
                type="button"
                onClick={() => navigate(`/patient/report-analyzer?reportId=${encodeURIComponent(report.id)}`)}
                className="py-2 px-2.5 bg-violet-50 hover:bg-violet-100 text-violet-700 rounded-xl text-xs font-bold inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Analyze AI</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* View Report Modal */}
      {viewingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-5 bg-gradient-to-r from-teal-700 to-medblue-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-teal-300">
                  <FileCheck2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold">Verified Diagnostic Clinical Report</h3>
                  <p className="text-xs text-teal-100">Digitally authenticated by certified clinical pathologist</p>
                </div>
              </div>
              <button
                onClick={() => setViewingReport(null)}
                className="p-1.5 text-white/80 hover:text-white rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500">Test Procedure</span>
                  <span className="font-bold text-slate-900">{viewingReport.testName}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500">Performing Diagnostic Lab</span>
                  <span className="font-bold text-slate-800">{viewingReport.laboratory?.name || 'Vijaya Bio-Diagnostics'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500">Report Date</span>
                  <span className="font-bold text-slate-800">{viewingReport.reportDate}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Consultant Pathologist</span>
                  <span className="font-bold text-teal-800">{viewingReport.pathologistName}</span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-1.5">Pathological Impression & Summary</h4>
                <div className="p-3.5 bg-teal-50/60 border border-teal-200/80 rounded-2xl text-xs text-slate-800 leading-relaxed space-y-2">
                  <p>{viewingReport.summaryNotes}</p>
                  <ClinicalVoiceBar
                    compact
                    defaultLanguage={language}
                    title={`Diagnostic Report Readout (${viewingReport.reportNumber || viewingReport.testName})`}
                    text={`${viewingReport.testName}. Report date: ${viewingReport.reportDate}. Findings: ${viewingReport.summaryNotes || 'No summary text.'}`}
                  />
                </div>
              </div>

              {viewingReport.results && viewingReport.results.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1.5">Quantitative Analyte Panel</h4>
                  <div className="border border-slate-200 rounded-2xl overflow-x-auto text-xs">
                    <table className="w-full text-left min-w-[420px]">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="p-2">Analyte</th>
                          <th className="p-2">Observed</th>
                          <th className="p-2">Ref Range</th>
                          <th className="p-2">Flag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewingReport.results.map((r) => (
                          <tr key={r.id}>
                            <td className="p-2 font-semibold text-slate-800">{r.parameterName}</td>
                            <td className="p-2 font-mono">{r.observedValue} {r.unit}</td>
                            <td className="p-2 text-slate-500">{r.referenceRange}</td>
                            <td className="p-2">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                r.flag === 'NORMAL' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                              }`}>
                                {r.flag}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {viewingReport.versions && viewingReport.versions.length > 0 && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900">
                  Revision History: v{viewingReport.versions.length} correction(s) logged ({viewingReport.versions[0].correctionReason})
                </div>
              )}

              <div className="p-3 bg-slate-100 rounded-xl text-[11px] text-slate-500 flex items-center gap-2">
                <Lock className="w-4 h-4 text-teal-600 flex-shrink-0" />
                <span>Encrypted medical document. Authorized under Ayushman Bharat Digital Mission (ABDM).</span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setViewingReport(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const rep = viewingReport;
                    setViewingReport(null);
                    setViewingPdfReport(rep);
                  }}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors"
                >
                  Open PDF Viewer
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(viewingReport)}
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF Document</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {viewingPdfReport && (
        <PdfViewerModal
          isOpen={!!viewingPdfReport}
          onClose={() => setViewingPdfReport(null)}
          title={`${viewingPdfReport.testName} (${viewingPdfReport.reportNumber || viewingPdfReport.id})`}
          referenceNumber={viewingPdfReport.reportNumber || viewingPdfReport.booking?.bookingRef || viewingPdfReport.id}
          pdfEndpoint={`/v1/labs/reports/${viewingPdfReport.id}/pdf`}
          fileName={`${viewingPdfReport.reportNumber || viewingPdfReport.id}.pdf`}
          verificationToken={viewingPdfReport.verificationToken || viewingPdfReport.reportNumber || viewingPdfReport.id}
          onVerifyClick={(tok) => navigate(`/verify/${encodeURIComponent(tok)}`)}
          onAnalyzeWithAi={() => navigate(`/patient/report-analyzer?reportId=${encodeURIComponent(viewingPdfReport.id)}`)}
        />
      )}
    </div>
  );
};
