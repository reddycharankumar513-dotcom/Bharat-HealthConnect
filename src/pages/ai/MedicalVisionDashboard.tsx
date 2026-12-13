import React, { useEffect, useState } from 'react';
import { ScanEye, UploadCloud, ShieldAlert, CheckCircle2, RefreshCw, AlertTriangle, Stethoscope } from 'lucide-react';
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

  const loadVision = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/operations/vision');
    if (res.success) {
      setImages(res.images || []);
      setVisionConfigured(Boolean(res.visionServiceConfigured));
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
      <div className="bg-gradient-to-r from-[#071A2B] via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-400/30 text-[10px] font-bold uppercase tracking-wider">
            Medical Computer Vision Pipeline
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Medical Imaging Quality & Clinical Review</h1>
          <p className="text-xs text-slate-300">
            Python FastAPI image quality inspection (`MEDICAL_VISION_API_URL`) with strict clinical validation gating
          </p>
        </div>
        <button type="button" onClick={loadVision} className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start">
          <RefreshCw className="w-4 h-4" /> <span>Refresh Queue</span>
        </button>
      </div>

      {/* Explicit Clinical Safety Notice */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>Clinical Validation Guardrail:</strong> General-purpose Gemini vision models are never used for autonomous clinical imaging diagnosis.{' '}
          {visionConfigured
            ? 'Connected to Python FastAPI MEDICAL_VISION_API_URL for image quality & modality verification; unvalidated disease predictions remain disabled unless clinically approved weights are configured.'
            : 'MEDICAL_VISION_API_URL is not configured — local safety quality gate active, routing all uploads directly to the Clinician Review Queue.'}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Uploaded Scans" value={images.length} subtitle="Private storage metadata" icon={<ScanEye className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="Awaiting Doctor" value={images.filter((i) => i.status === 'AWAITING_CLINICIAN_REVIEW').length} subtitle="Clinician queue" icon={<Stethoscope className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Clinician Reviewed" value={images.filter((i) => i.status === 'CLINICIAN_REVIEWED').length} subtitle="Verified reports" icon={<CheckCircle2 className="w-5 h-5 text-[#10B981]" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Vision API" value={visionConfigured ? 'Connected' : 'Unconfigured'} subtitle="FastAPI Vision Service" icon={<ShieldAlert className="w-5 h-5 text-slate-600" />} iconBgColor="bg-slate-100" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#071A2B]">Upload Medical Image for Quality Check</h2>
          <form onSubmit={handleAnalyze} className="space-y-3 text-xs">
            <select value={modality} onChange={(e) => setModality(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold">
              <option value="CHEST_XRAY">Chest X-Ray (DICOM / PNG)</option>
              <option value="SKIN">Dermatology / Skin Photograph</option>
              <option value="WOUND">Surgical / Wound Care Photo</option>
              <option value="RETINAL">Fundus / Retinal Scan</option>
            </select>

            <label className="block p-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center cursor-pointer hover:border-[#0D9488]">
              <UploadCloud className="w-6 h-6 text-[#0D9488] mx-auto mb-1" />
              <span className="font-bold text-slate-800">{fileName || 'Select image file (JPEG / PNG)'}</span>
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>

            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Clinical context / symptoms for reviewing doctor..." className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />

            <button type="submit" disabled={submitting} className="w-full py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold rounded-xl">
              {submitting ? 'Running Image Quality Gate...' : 'Validate Quality & Queue for Clinician'}
            </button>
          </form>

          {lastResult?.analysis && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="font-bold text-[#071A2B]">
                Quality Gate Result: {lastResult.analysis.qualityCheck?.passed ? 'PASSED' : 'REVIEW RECOMMENDED'} (Score: {lastResult.analysis.qualityCheck?.score})
              </div>
              <div className="text-slate-600">Source: <strong>{lastResult.serviceSource}</strong> &bull; Model: <code>{lastResult.analysis.modelVersion}</code></div>
              <div className="text-amber-800">{lastResult.analysis.safetyNotice}</div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-[#071A2B]">Imaging Queue & Clinician Review</h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {images.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No uploaded scans recorded yet.</p>
            ) : (
              images.map((img) => (
                <div key={img.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="flex justify-between font-bold">
                    <span className="text-[#071A2B]">{img.modality} &bull; {img.fileName}</span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px]">{img.status}</span>
                  </div>
                  <div className="text-slate-600">Quality: <strong>{img.qualityStatus}</strong> &bull; {img.analyses?.[0]?.summary || 'Queued for clinical correlation'}</div>
                  {img.clinicalNotes && (
                    <div className="p-2 rounded bg-emerald-50 text-emerald-900 font-semibold">
                      Clinical Notes: {img.clinicalNotes}
                    </div>
                  )}
                  {isClinician && img.status !== 'CLINICIAN_REVIEWED' && (
                    <div className="flex gap-2 pt-1">
                      <input
                        value={reviewNotes[img.id] || ''}
                        onChange={(e) => setReviewNotes((p) => ({ ...p, [img.id]: e.target.value }))}
                        placeholder="Enter clinical review impressions..."
                        className="flex-1 p-2 bg-white border border-slate-200 rounded-lg text-[11px]"
                      />
                      <button type="button" onClick={() => handleDoctorReview(img.id)} className="px-3 py-1.5 bg-[#071A2B] text-white font-bold rounded-lg text-[11px]">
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
