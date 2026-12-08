import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Camera, UploadCloud, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';

export const MedicalImagingPage: React.FC = () => {
  const { showToast, isAuthenticated } = useApp();
  const [modality, setModality] = useState<'SKIN' | 'WOUND' | 'XRAY' | 'EYE' | 'OTHER'>('SKIN');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [images, setImages] = useState<any[]>([]);

  const loadImages = async () => {
    if (!isAuthenticated) return;
    const res = await api.get('/ai/vision/images');
    if (res.success && Array.isArray(res.images)) setImages(res.images);
  };

  useEffect(() => {
    loadImages();
  }, [isAuthenticated]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      showToast('Please select a JPG, PNG, or WEBP medical image.', 'error');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('medicalImage', file);
      fd.append('modality', modality);
      fd.append('clinicalNotes', notes);
      const res = await api.post('/ai/vision/upload', fd);
      if (res.success) {
        showToast(res.message || 'Image uploaded privately & queued for clinician review!', 'success');
        setFile(null);
        setNotes('');
        loadImages();
      } else {
        showToast(res.message || 'Upload failed', 'error');
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Camera className="w-6 h-6 text-teal-600" />
          Private Medical Imaging & Clinician Review Queue
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Encrypted server upload with quality validation; reviewed by licensed clinicians
        </p>
      </div>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
        <div>
          <strong>Clinical Validation Guardrail:</strong> Unless an approved clinical vision endpoint (`CLINICAL_VISION_MODEL_URL`) is configured, Bharat HealthConnect never generates synthetic disease predictions on medical photos or X-rays and routes uploads strictly for clinician review.
        </div>
      </div>

      <form onSubmit={handleUpload} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Upload Medical Photo / Scan</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Imaging Modality</label>
            <select value={modality} onChange={(e) => setModality(e.target.value as any)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
              <option value="SKIN">Dermatology / Skin Lesion</option>
              <option value="WOUND">Wound Healing Check</option>
              <option value="XRAY">Radiograph / X-Ray Scan</option>
              <option value="EYE">Ophthalmology / Eye Photo</option>
              <option value="OTHER">Other Clinical Photo</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Select Image File (JPG/PNG/WEBP)</label>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Symptom Context for Reviewing Doctor</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Describe location, duration, pain/itching..." className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
        </div>
        <button type="submit" disabled={uploading} className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-2">
          <UploadCloud className="w-4 h-4" />
          <span>{uploading ? 'Encrypting & Uploading...' : 'Upload to Private Review Queue'}</span>
        </button>
      </form>

      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Uploaded Images ({images.length})</h2>
        {images.map((img) => {
          const latest = img.analyses?.[0];
          return (
            <div key={img.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 bg-teal-50 text-teal-800 rounded font-bold mr-2">{img.modality}</span>
                  <strong className="text-slate-900">{img.fileName}</strong>
                  <span className="text-slate-400 ml-2">({img.fileSize})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-slate-100 rounded font-bold">Quality: {img.qualityStatus}</span>
                  <span className={`px-2 py-0.5 rounded font-bold flex items-center gap-1 ${img.status === 'CLINICIAN_REVIEWED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                    {img.status === 'CLINICIAN_REVIEWED' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    {img.status.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>
              {latest && <p className="p-2.5 bg-slate-50 rounded-xl text-slate-700">{latest.summary}</p>}
              {img.clinicalNotes && <p className="text-slate-600">Notes: {img.clinicalNotes}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
};
