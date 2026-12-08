import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { FileSearch, Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';

export const AIReportAnalyzerPage: React.FC = () => {
  const { showToast, isAuthenticated } = useApp();
  const [reports, setReports] = useState<any[]>([]);
  const [selectedReportId, setSelectedReportId] = useState('');
  const [rawText, setRawText] = useState('Hemoglobin: 11.2 g/dL (Ref: 13.0 - 17.0)\nFasting Glucose: 128 mg/dL (Ref: 70 - 99)');
  const [result, setResult] = useState<any | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.get('/lab/reports/my-reports').then((res) => {
      if (res.success && Array.isArray(res.reports)) setReports(res.reports);
    });
  }, [isAuthenticated]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnalyzing(true);
    try {
      const res = await api.post('/ai/report-analyzer', selectedReportId ? { reportId: selectedReportId } : { rawText, reportTitle: 'Pasted Clinical Lab Panel' });
      if (res.success && res.analysis) {
        setResult(res.analysis);
        showToast('Report analyzed with unit & reference-range verification', 'success');
      } else {
        showToast(res.message || 'Analysis failed', 'error');
      }
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <FileSearch className="w-6 h-6 text-teal-600" />
          AI Diagnostic Report Analyzer
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Structured explanation of lab values only alongside verified measurement units and printed reference ranges
        </p>
      </div>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          This tool explains medical terminology and highlights out-of-range markers strictly using your report's units and reference intervals. It never prescribes or alters treatment.
        </span>
      </div>

      <form onSubmit={handleAnalyze} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
        {reports.length > 0 && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Analyze One of Your Verified Reports</label>
            <select value={selectedReportId} onChange={(e) => setSelectedReportId(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
              <option value="">-- Or paste structured values below --</option>
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.testName} ({r.reportDate})
                </option>
              ))}
            </select>
          </div>
        )}

        {!selectedReportId && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Lab Parameter Text (Format: Name: Value Unit (Ref: Low - High))</label>
            <textarea value={rawText} onChange={(e) => setRawText(e.target.value)} rows={4} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs" />
          </div>
        )}

        <button type="submit" disabled={analyzing} className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4" />
          <span>{analyzing ? 'Verifying Units & Ranges...' : 'Explain Lab Results'}</span>
        </button>
      </form>

      {result && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{result.reportTitle}</h2>
            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-[11px] font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Verified Units Checked
            </span>
          </div>
          <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl">{result.extractedSummary}</p>
          {result.unparsedWarning && <p className="text-xs text-amber-800 bg-amber-50 p-3 rounded-xl">{result.unparsedWarning}</p>}

          {result.flags?.length > 0 && (
            <div className="space-y-2">
              {result.flags.map((f: any, idx: number) => (
                <div key={idx} className="p-3 border border-slate-200 rounded-2xl text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span className="text-slate-900">{f.parameter}</span>
                    <span className={f.status === 'NORMAL' ? 'text-emerald-700' : 'text-amber-700'}>
                      {f.observed} {f.unit} (Ref: {f.referenceRange}) • {f.status}
                    </span>
                  </div>
                  <p className="text-slate-600">{f.explanation}</p>
                </div>
              ))}
            </div>
          )}

          {result.suggestedQuestions?.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <h3 className="text-xs font-bold text-slate-700 mb-2">Suggested Questions for Your Doctor:</h3>
              <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                {result.suggestedQuestions.map((q: string, i: number) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
