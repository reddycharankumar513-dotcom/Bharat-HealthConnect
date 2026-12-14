import React, { useEffect, useState } from 'react';
import {
  ScanEye,
  UploadCloud,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  Stethoscope,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Columns2,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';

export const MedicalVisionDashboard: React.FC = () => {
  const { authUser, isAuthenticated, showToast } = useApp();
  const [images, setImages] = useState<any[]>([]);
  const [visionConfigured, setVisionConfigured] = useState(false);
  const [modality, setModality] = useState('CHEST_XRAY');
  const [fileName, setFileName] = useState('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [lastResult, setLastResult] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  // Interactive Viewer state
  const [selectedScan, setSelectedScan] = useState<any | null>(null);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [sideBySide, setSideBySide] = useState(true);

  const loadVision = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/operations/vision');
    if (res.success) {
      const list = res.images || [];
      setImages(list);
      setVisionConfigured(Boolean(res.visionServiceConfigured));
      if (!selectedScan && list.length > 0) setSelectedScan(list[0]);
    }
  };

  useEffect(() => {
    loadVision();
  }, [isAuthenticated]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageBase64(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res: any = await api.post('/operations/vision/analyze', {
        modality,
        fileName: fileName || `${modality.toLowerCase()}-${Date.now()}.png`,
        imageBase64: imageBase64 || null,
        notes,
      });
      if (res.success) {
        setLastResult(res);
        showToast('Image quality verified & queued safely for clinician review.', 'success');
        setNotes('');
        loadVision();
      } else {
        showToast(res.message || 'Vision upload failed.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDoctorReview = async (id: string) => {
    const res: any = await api.patch(`/operations/vision/${id}/review`, {
      doctorReviewNotes: reviewNotes[id] || 'Clinically reviewed & correlated with physical exam.',
      status: 'CLINICIAN_REVIEWED',
    });
    if (res.success) {
      showToast('Clinician review recorded cleanly.', 'success');
      loadVision();
    }
  };

  const isClinician = ['DOCTOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'].includes(authUser?.role || '');

  return (
    <div className="space-y-6 pb-12">
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated min-w-0">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-400/30 text-[10px] font-bold uppercase tracking-wider">
            Medical Computer Vision Workspace
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Medical Imaging Quality &amp; Clinical Review</h1>
          <p className="text-xs text-slate-300">
            Python FastAPI image quality inspection (`MEDICAL_VISION_API_URL`) with interactive clinician comparison &amp; sign-off
          </p>
        </div>
        <button
          type="button"
          onClick={loadVision}
          className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start"
        >
          <RefreshCw className="w-4 h-4" /> <span>Refresh Queue</span>
        </button>
      </div>

      {/* Explicit Clinical Safety Notice */}
      <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>Clinical Validation Guardrail:</strong> General-purpose Gemini vision models are never used for autonomous clinical imaging diagnosis.{' '}
          {visionConfigured
            ? 'Connected to Python FastAPI MEDICAL_VISION_API_URL for image quality & modality verification; unvalidated disease predictions remain disabled unless clinically approved weights are configured.'
            : 'MEDICAL_VISION_API_URL is not configured — local safety quality gate active, routing all uploads directly to the Clinician Review Queue without fabricated disease findings.'}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Uploaded Scans" value={images.length} subtitle="Private storage metadata" icon={<ScanEye className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="Awaiting Doctor" value={images.filter((i) => i.status === 'AWAITING_CLINICIAN_REVIEW').length} subtitle="Clinician queue" icon={<Stethoscope className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Clinician Reviewed" value={images.filter((i) => i.status === 'CLINICIAN_REVIEWED').length} subtitle="Verified reports" icon={<CheckCircle2 className="w-5 h-5 text-[#10B981]" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Vision API" value={visionConfigured ? 'Connected' : 'Unconfigured'} subtitle="FastAPI Vision Service" icon={<ShieldAlert className="w-5 h-5 text-slate-600" />} iconBgColor="bg-slate-100" />
      </div>

      {/* Interactive Zoom / Pan / Side-by-Side Comparison Viewer */}
      <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#071B33] dark:text-white">
              Interactive Diagnostic Viewer {selectedScan ? `• ${selectedScan.modality} (${selectedScan.fileName})` : ''}
            </h2>
            <p className="text-[11px] text-slate-500">
              Inspect uploaded image preview, zoom/pan controls, quality status, and clinician review side-by-side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold inline-flex items-center gap-1"
            >
              <ZoomOut className="w-3.5 h-3.5" /> -
            </button>
            <span className="px-2 py-1 font-mono text-[11px] font-bold">{zoom}x</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold inline-flex items-center gap-1"
            >
              <ZoomIn className="w-3.5 h-3.5" /> +
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPanX(0);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={() => setSideBySide((s) => !s)}
              className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1 ${
                sideBySide ? 'bg-[#0D9488] text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Side-by-Side</span>
            </button>
          </div>
        </div>

        <div className={`grid gap-4 ${sideBySide ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
          <div className="rounded-2xl bg-[#020617] border border-slate-800 h-60 overflow-hidden flex items-center justify-center relative">
            {imageBase64 ? (
              <img
                src={imageBase64}
                alt={fileName || 'Uploaded medical scan preview'}
                className="max-h-full max-w-full object-contain transition-transform duration-150"
                style={{ transform: `scale(${zoom}) translateX(${panX}px)` }}
              />
            ) : (
              <div className="text-center p-6 text-xs text-slate-400 space-y-2">
                <ScanEye className="w-10 h-10 text-[#22D3EE] mx-auto opacity-75" />
                <div>
                  {selectedScan
                    ? `Private scan metadata loaded (${selectedScan.fileName}). Select a local image file below to preview pixels safely in-browser.`
                    : 'Upload or select a scan below to inspect image quality and clinician sign-off.'}
                </div>
              </div>
            )}
          </div>

          {sideBySide && (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2.5">
              <div className="font-bold text-[#071B33] dark:text-white flex items-center justify-between">
                <span>Structured Quality &amp; Review Context</span>
                <span className="px-2 py-0.5 rounded bg-teal-100 dark:bg-teal-950/60 text-[#0D9488] dark:text-[#22D3EE] text-[10px]">
                  {selectedScan?.status || 'READY_FOR_UPLOAD'}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                Quality Gate: <strong>{selectedScan?.qualityStatus || 'Pending upload check'}</strong>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Automated Disease Inference: <strong>Disabled (Requires validated model certification)</strong>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Clinician Notes: <strong>{selectedScan?.clinicalNotes || 'Awaiting qualified doctor review.'}</strong>
              </p>
              {zoom > 1 && (
                <div className="pt-2">
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Horizontal Pan</label>
                  <input
                    type="range"
                    min={-120}
                    max={120}
                    value={panX}
                    onChange={(e) => setPanX(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#071B33] dark:text-white">Upload Medical Image for Quality Check</h2>
          <form onSubmit={handleAnalyze} className="space-y-3 text-xs">
            <select value={modality} onChange={(e) => setModality(e.target.value)} className="w-full p-2.5 bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-700 rounded-xl font-bold">
              <option value="CHEST_XRAY">Chest X-Ray (DICOM / PNG)</option>
              <option value="SKIN">Dermatology / Skin Photograph</option>
              <option value="WOUND">Surgical / Wound Care Photo</option>
              <option value="RETINAL">Fundus / Retinal Scan</option>
            </select>

            <label className="block p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#020617] text-center cursor-pointer hover:border-[#0D9488]">
              <UploadCloud className="w-6 h-6 text-[#0D9488] mx-auto mb-1" />
              <span className="font-bold text-slate-800 dark:text-slate-200">{fileName || 'Select image file (JPEG / PNG)'}</span>
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>

            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Clinical context / symptoms for reviewing doctor..." className="w-full p-2.5 bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-700 rounded-xl" />

            <button type="submit" disabled={submitting} className="w-full py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold rounded-xl">
              {submitting ? 'Running Image Quality Gate...' : 'Validate Quality & Queue for Clinician'}
            </button>
          </form>

          {lastResult?.analysis && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-[#071B33] dark:text-white">
                Quality Gate Result: {lastResult.analysis.qualityCheck?.passed ? 'PASSED' : 'REVIEW RECOMMENDED'} (Score: {lastResult.analysis.qualityCheck?.score})
              </div>
              <div className="text-slate-600 dark:text-slate-300">Source: <strong>{lastResult.serviceSource}</strong> &bull; Model: <code>{lastResult.analysis.modelVersion}</code></div>
              <div className="text-amber-800 dark:text-amber-300">{lastResult.analysis.safetyNotice}</div>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-bold text-[#071B33] dark:text-white">Imaging Queue &amp; Clinician Review</h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {images.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No uploaded scans recorded yet.</p>
            ) : (
              images.map((img) => (
                <div
                  key={img.id}
                  onClick={() => setSelectedScan(img)}
                  className={`p-3.5 rounded-xl border text-xs space-y-2 cursor-pointer transition-colors ${
                    selectedScan?.id === img.id
                      ? 'bg-[#CCFBF1]/30 dark:bg-teal-950/35 border-[#0D9488]'
                      : 'bg-slate-50 dark:bg-[#020617] border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span className="text-[#071B33] dark:text-white">{img.modality} &bull; {img.fileName}</span>
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-700 text-[10px]">{img.status}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">Quality: <strong>{img.qualityStatus}</strong> &bull; {img.analyses?.[0]?.summary || 'Queued for clinical correlation'}</div>
                  {img.clinicalNotes && (
                    <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold">
                      Clinical Notes: {img.clinicalNotes}
                    </div>
                  )}
                  {isClinician && img.status !== 'CLINICIAN_REVIEWED' && (
                    <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                      <input
                        value={reviewNotes[img.id] || ''}
                        onChange={(e) => setReviewNotes((p) => ({ ...p, [img.id]: e.target.value }))}
                        placeholder="Enter clinical review impressions..."
                        className="flex-1 p-2 bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]"
                      />
                      <button type="button" onClick={() => handleDoctorReview(img.id)} className="px-3 py-1.5 bg-[#071B33] dark:bg-[#0D9488] text-white font-bold rounded-lg text-[11px]">
                        Sign Off
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
