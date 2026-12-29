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
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [fullscreenViewer, setFullscreenViewer] = useState(false);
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

  const handleDoctorReview = async (id: string, decision: 'CLINICIAN_REVIEWED' | 'REPEAT_SCAN_REQUESTED' = 'CLINICIAN_REVIEWED') => {
    const defaultNote =
      decision === 'REPEAT_SCAN_REQUESTED'
        ? 'Repeat imaging / re-capture requested by clinician due to review criteria.'
        : 'Clinically reviewed & correlated with physical exam.';
    const res: any = await api.patch(`/operations/vision/${id}/review`, {
      doctorReviewNotes: reviewNotes[id] || defaultNote,
      status: decision,
    });
    if (res.success) {
      showToast(
        decision === 'REPEAT_SCAN_REQUESTED'
          ? 'Repeat scan request saved to clinical record.'
          : 'Clinician review recorded cleanly.',
        decision === 'REPEAT_SCAN_REQUESTED' ? 'info' : 'success'
      );
      loadVision();
    } else {
      showToast(res.message || 'Failed to save clinician review.', 'error');
    }
  };

  const isClinician = ['DOCTOR', 'HOSPITAL_ADMIN', 'CENTRAL_ADMIN'].includes(authUser?.role || '');

  return (
    <div className="rounded-3xl bg-[#03090C] text-white p-5 sm:p-6 space-y-6 border border-slate-800 pb-12">
      <div className="bg-[#101C26] rounded-2xl border border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-[#22D3EE]/15 text-[#22D3EE] border border-[#22D3EE]/30 text-[10px] font-mono font-bold uppercase tracking-wider">
            Dark Medical Imaging Workstation
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Medical Computer Vision &amp; Clinical Review
          </h1>
          <p className="text-xs text-slate-300">
            Python FastAPI image quality inspection (`MEDICAL_VISION_API_URL`) with restrained cyan imaging controls &amp; clinician verification
          </p>
        </div>
        <button
          type="button"
          onClick={loadVision}
          className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start text-[#22D3EE]"
        >
          <RefreshCw className="w-4 h-4" /> <span>Refresh Queue</span>
        </button>
      </div>

      {/* Explicit Clinical Safety Notice */}
      <div className="p-4 rounded-2xl bg-[#101C26] border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <strong>Clinical Validation Guardrail:</strong> General-purpose Gemini vision models are never used for autonomous clinical imaging diagnosis.{' '}
          {visionConfigured
            ? 'Connected to Python FastAPI MEDICAL_VISION_API_URL for image quality & modality verification; unvalidated disease predictions remain disabled unless clinically approved weights are configured.'
            : 'MEDICAL_VISION_API_URL is not configured — local safety quality gate active, routing all uploads directly to the Clinician Review Queue without fabricated disease findings.'}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Uploaded Scans', val: images.length, sub: 'Private storage metadata', icon: <ScanEye className="w-5 h-5 text-[#22D3EE]" /> },
          { label: 'Awaiting Doctor', val: images.filter((i) => i.status === 'AWAITING_CLINICIAN_REVIEW').length, sub: 'Clinician queue', icon: <Stethoscope className="w-5 h-5 text-amber-400" /> },
          { label: 'Clinician Reviewed', val: images.filter((i) => i.status === 'CLINICIAN_REVIEWED').length, sub: 'Verified reports', icon: <CheckCircle2 className="w-5 h-5 text-[#00D084]" /> },
          { label: 'Vision API', val: visionConfigured ? 'Connected' : 'Unconfigured', sub: 'FastAPI Vision Service', icon: <ShieldAlert className="w-5 h-5 text-slate-300" /> },
        ].map((k) => (
          <div key={k.label} className="bg-[#101C26] border border-slate-800 rounded-2xl p-4 flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">{k.label}</span>
              <span className="text-2xl font-extrabold text-white mt-1 block">{k.val}</span>
              <span className="text-[11px] text-slate-400">{k.sub}</span>
            </div>
            <div className="p-2 rounded-xl bg-[#03090C] border border-slate-800">{k.icon}</div>
          </div>
        ))}
      </div>

      {/* Interactive Zoom / Pan / Side-by-Side Comparison Viewer */}
      <div className="bg-[#101C26] rounded-2xl border border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              Interactive Diagnostic Viewer {selectedScan ? `• ${selectedScan.modality} (${selectedScan.fileName})` : ''}
            </h2>
            <p className="text-[11px] text-slate-400">
              Inspect original image preview, zoom/pan controls, quality status, and clinician verification side-by-side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              className="px-2.5 py-1.5 rounded-lg bg-[#080F20] border border-slate-700 hover:border-[#22D3EE] text-white font-bold inline-flex items-center gap-1"
            >
              <ZoomOut className="w-3.5 h-3.5" /> -
            </button>
            <span className="px-2 py-1 font-mono text-[11px] font-bold text-[#22D3EE]">{zoom}x</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
              className="px-2.5 py-1.5 rounded-lg bg-[#080F20] border border-slate-700 hover:border-[#22D3EE] text-white font-bold inline-flex items-center gap-1"
            >
              <ZoomIn className="w-3.5 h-3.5" /> +
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPanX(0);
                setBrightness(100);
                setContrast(100);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#080F20] border border-slate-700 hover:border-[#22D3EE] text-white font-bold inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Fit / Reset
            </button>
            <button
              type="button"
              onClick={() => setFullscreenViewer((f) => !f)}
              className="px-2.5 py-1.5 rounded-lg bg-[#080F20] border border-slate-700 hover:border-[#22D3EE] text-white font-bold"
            >
              {fullscreenViewer ? 'Normal View' : 'Full Viewer'}
            </button>
            <button
              type="button"
              onClick={() => setSideBySide((s) => !s)}
              className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1 ${
                sideBySide ? 'bg-[#22D3EE] text-[#03090C]' : 'bg-[#080F20] border border-slate-700 text-slate-300'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Side-by-Side</span>
            </button>
          </div>
        </div>

        <div className={`grid gap-4 ${sideBySide ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
          <div className={`rounded-2xl bg-[#03090C] border border-slate-800 ${fullscreenViewer ? 'h-[480px]' : 'h-72'} overflow-hidden flex items-center justify-center relative`}>
            {imageBase64 ? (
              <img
                src={imageBase64}
                alt={fileName || 'Uploaded medical scan preview'}
                className="max-h-full max-w-full object-contain transition-transform duration-150"
                style={{
                  transform: `scale(${zoom}) translateX(${panX}px)`,
                  filter: `brightness(${brightness}%) contrast(${contrast}%)`,
                }}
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
            <div className="rounded-2xl bg-[#080F20] border border-slate-800 p-4 text-xs space-y-2.5 text-slate-200">
              <div className="font-bold text-white flex items-center justify-between">
                <span>Structured Quality &amp; Review Context</span>
                <span className="px-2 py-0.5 rounded bg-[#22D3EE]/15 text-[#22D3EE] font-mono text-[10px]">
                  {selectedScan?.status || 'READY_FOR_UPLOAD'}
                </span>
              </div>
              <p className="text-slate-300">
                Quality Gate: <strong className="text-white">{selectedScan?.qualityStatus || 'Pending upload check'}</strong>
              </p>
              <p className="text-slate-300">
                Automated Disease Inference: <strong className="text-amber-300">Disabled (Requires validated model certification)</strong>
              </p>
              <p className="text-slate-300">
                Clinician Notes: <strong className="text-white">{selectedScan?.clinicalNotes || 'Awaiting qualified doctor review.'}</strong>
              </p>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                    Brightness ({brightness}%)
                  </label>
                  <input
                    type="range"
                    min={60}
                    max={150}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                    Contrast ({contrast}%)
                  </label>
                  <input
                    type="range"
                    min={60}
                    max={150}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
              {selectedScan && isClinician && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleDoctorReview(selectedScan.id, 'CLINICIAN_REVIEWED')}
                    className="px-3 py-1.5 rounded-lg bg-[#00D084] text-[#03090C] font-bold text-[11px]"
                  >
                    Approve Clinical Quality
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDoctorReview(selectedScan.id, 'REPEAT_SCAN_REQUESTED')}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
                  >
                    Reject / Repeat Scan
                  </button>
                </div>
              )}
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
        <div className="bg-[#101C26] rounded-2xl border border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold text-white">Upload Medical Image for Quality Check</h2>
          <form onSubmit={handleAnalyze} className="space-y-3 text-xs">
            <select value={modality} onChange={(e) => setModality(e.target.value)} className="w-full p-2.5 bg-[#080F20] border border-slate-700 text-white rounded-xl font-bold">
              <option value="CHEST_XRAY">Chest X-Ray (DICOM / PNG)</option>
              <option value="SKIN">Dermatology / Skin Photograph</option>
              <option value="WOUND">Surgical / Wound Care Photo</option>
              <option value="RETINAL">Fundus / Retinal Scan</option>
            </select>

            <label className="block p-4 rounded-xl border-2 border-dashed border-slate-700 bg-[#080F20] text-center cursor-pointer hover:border-[#22D3EE]">
              <UploadCloud className="w-6 h-6 text-[#22D3EE] mx-auto mb-1" />
              <span className="font-bold text-slate-200">{fileName || 'Select image file (JPEG / PNG)'}</span>
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>

            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Clinical context / symptoms for reviewing doctor..." className="w-full p-2.5 bg-[#080F20] border border-slate-700 text-white rounded-xl" />

            <button type="submit" disabled={submitting} className="w-full py-3 bg-[#22D3EE] hover:bg-cyan-300 text-[#03090C] font-extrabold rounded-xl">
              {submitting ? 'Running Image Quality Gate...' : 'Validate Quality & Queue for Clinician'}
            </button>
          </form>

          {lastResult?.analysis && (
            <div className="p-4 rounded-xl bg-[#080F20] border border-slate-800 text-xs space-y-1.5">
              <div className="font-bold text-[#00D084]">
                Quality Gate Result: {lastResult.analysis.qualityCheck?.passed ? 'PASSED' : 'REVIEW RECOMMENDED'} (Score: {lastResult.analysis.qualityCheck?.score})
              </div>
              <div className="text-slate-300">Source: <strong>{lastResult.serviceSource}</strong> &bull; Model: <code>{lastResult.analysis.modelVersion}</code></div>
              <div className="text-amber-300">{lastResult.analysis.safetyNotice}</div>
            </div>
          )}
        </div>

        <div className="bg-[#101C26] rounded-2xl border border-slate-800 p-5 space-y-3">
          <h2 className="text-base font-bold text-white">Imaging Queue &amp; Clinician Review</h2>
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
                      ? 'bg-[#22D3EE]/10 border-[#22D3EE]'
                      : 'bg-[#080F20] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span className="text-white">{img.modality} &bull; {img.fileName}</span>
                    <span className="px-2 py-0.5 rounded bg-[#03090C] border border-slate-700 text-[#22D3EE] text-[10px] font-mono">{img.status}</span>
                  </div>
                  <div className="text-slate-300">Quality: <strong>{img.qualityStatus}</strong> &bull; {img.analyses?.[0]?.summary || 'Queued for clinical correlation'}</div>
                  {img.clinicalNotes && (
                    <div className="p-2 rounded bg-[#00D084]/15 text-[#00D084] font-semibold">
                      Clinical Notes: {img.clinicalNotes}
                    </div>
                  )}
                  {isClinician && img.status !== 'CLINICIAN_REVIEWED' && (
                    <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                      <input
                        value={reviewNotes[img.id] || ''}
                        onChange={(e) => setReviewNotes((p) => ({ ...p, [img.id]: e.target.value }))}
                        placeholder="Enter clinical review impressions..."
                        className="flex-1 p-2 bg-[#03090C] border border-slate-700 text-white rounded-lg text-[11px]"
                      />
                      <button type="button" onClick={() => handleDoctorReview(img.id)} className="px-3 py-1.5 bg-[#00D084] text-[#03090C] font-bold rounded-lg text-[11px]">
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
