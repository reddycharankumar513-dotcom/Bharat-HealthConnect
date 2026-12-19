import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { FileSearch, Sparkles, AlertTriangle, CheckCircle2, Upload, Plus, Trash2, BookOpen, Volume2 } from 'lucide-react';
import { t, speakClinicalText } from '../../utils/i18n';
import { ClinicalVoiceBar } from '../../components/common/ClinicalVoiceBar';

export const AIReportAnalyzerPage: React.FC = () => {
  const { showToast, isAuthenticated, language } = useApp();
  const [reports, setReports] = useState<any[]>([]);
  const [selectedReportId, setSelectedReportId] = useState('');
  const [rawText, setRawText] = useState('Hemoglobin: 11.2 g/dL (Ref: 13.0 - 17.0)\nFasting Glucose: 128 mg/dL (Ref: 70 - 99)');
  const [editableRows, setEditableRows] = useState<Array<{ parameter: string; observed: string; unit: string; referenceRange: string }>>([]);
  const [extractionInfo, setExtractionInfo] = useState<{ fileName: string; confidence: number; note: string } | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('reportFile', file);
    const res = await api.post('/ai/report-analyzer/extract-file', formData);
    if (res.success) {
      setSelectedReportId('');
      setExtractionInfo({
        fileName: res.fileName,
        confidence: res.confidence ?? 0,
        note: res.extractionNote || '',
      });
      if (res.extractedText) {
        setRawText(res.extractedText);
      } else {
        setEditableRows([{ parameter: 'Hemoglobin', observed: '', unit: 'g/dL', referenceRange: '13.0 - 17.0' }]);
      }
      showToast('Report file inspected — verify extracted units & ranges before analyzing', 'info');
    } else {
      showToast(res.message || 'Unable to inspect uploaded file', 'error');
    }
  };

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
      const payload = selectedReportId
        ? { reportId: selectedReportId }
        : editableRows.length > 0
          ? { entries: editableRows, reportTitle: extractionInfo?.fileName || 'Reviewed Lab Panel' }
          : { rawText, reportTitle: extractionInfo?.fileName || 'Pasted Clinical Lab Panel' };
      const res = await api.post('/ai/report-analyzer', payload);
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
          {t('aiReportAnalyzer', language)}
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
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                Upload Sample Report (TXT, PDF, PNG, JPG) or Edit Lab Values
              </label>
              <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Report File</span>
                <input type="file" accept=".txt,.pdf,.png,.jpg,.jpeg,.webp" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>

            {extractionInfo && (
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>{extractionInfo.fileName}</strong>: {extractionInfo.note}
                </span>
                <span className="font-mono font-bold px-2 py-0.5 bg-white rounded-lg border border-sky-200">
                  Confidence: {Math.round(extractionInfo.confidence * 100)}%
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Lab Parameter Text (Format: Name: Value Unit (Ref: Low - High))</label>
              <textarea value={rawText} onChange={(e) => setRawText(e.target.value)} rows={4} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs" />
            </div>

            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700">Manual Correction & Verification Table (Optional Override)</span>
                <button
                  type="button"
                  onClick={() => setEditableRows((prev) => [...prev, { parameter: '', observed: '', unit: '', referenceRange: '' }])}
                  className="px-2.5 py-1 bg-teal-50 text-teal-700 rounded-lg text-[11px] font-bold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Analyte Row
                </button>
              </div>
              {editableRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-2">
                  <input value={row.parameter} onChange={(e) => setEditableRows((r) => r.map((x, i) => (i === idx ? { ...x, parameter: e.target.value } : x)))} placeholder="Parameter" className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
                  <input value={row.observed} onChange={(e) => setEditableRows((r) => r.map((x, i) => (i === idx ? { ...x, observed: e.target.value } : x)))} placeholder="Value" className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
                  <input value={row.unit} onChange={(e) => setEditableRows((r) => r.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))} placeholder="Unit (e.g. g/dL)" className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
                  <input value={row.referenceRange} onChange={(e) => setEditableRows((r) => r.map((x, i) => (i === idx ? { ...x, referenceRange: e.target.value } : x)))} placeholder="Ref (13.0 - 17.0)" className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs" />
                  <button type="button" onClick={() => setEditableRows((r) => r.filter((_, i) => i !== idx))} className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold flex items-center justify-center">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <button type="submit" disabled={analyzing} className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4" />
          <span>{analyzing ? 'Verifying Units & Ranges...' : 'Explain Lab Results'}</span>
        </button>
      </form>

      {result && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-base font-bold text-slate-900">{result.reportTitle}</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakClinicalText(result.extractedSummary, language, 1.0, undefined, (w) => showToast(w, 'info'))}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1"
              >
                <Volume2 className="w-3.5 h-3.5 text-teal-600" />
                <span>{t('listenSummary', language)}</span>
              </button>
              <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-[11px] font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Verified Units Checked
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl">{result.extractedSummary}</p>
          <ClinicalVoiceBar
            compact
            title={t('aiReportAnalyzer', language)}
            defaultLanguage={language}
            text={result.extractedSummary}
          />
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

          {result.guidelineReferences?.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <h3 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-teal-600" />
                Curated WHO / ICMR Guideline Citations:
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {result.guidelineReferences.map((c: any) => (
                  <li key={c.chunkId} className="p-2.5 bg-slate-50 rounded-xl">
                    <strong>{c.organization}</strong> — {c.title} ({c.section}) •{' '}
                    <a href={c.url} target="_blank" rel="noreferrer" className="text-teal-700 underline">
                      Source
                    </a>
                  </li>
                ))}
              </ul>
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
