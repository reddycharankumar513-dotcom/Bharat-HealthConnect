import React, { useEffect, useState } from 'react';
import { FlaskConical, QrCode, CheckCircle2, XCircle, RefreshCw, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';

export const LabTechnicianDashboard: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [bookings, setBookings] = useState<any[]>([]);
  const [barcodeFilter, setBarcodeFilter] = useState('');
  const [qcPassedMap, setQcPassedMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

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
    const res: any = await api.patch(`/lab/bookings/${bookingId}/status`, { status });
    if (res.success) {
      showToast(`Sample ${status.replace(/_/g, ' ')} recorded cleanly.`, 'success');
      loadBench();
    } else {
      showToast(res.message || 'Status update failed.', 'error');
    }
  };

  const filtered = bookings.filter((b) => {
    const q = barcodeFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      String(b.bookingRef || '').toLowerCase().includes(q) ||
      String(b.test?.name || '').toLowerCase().includes(q) ||
      String(b.sample?.barcode || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-12">
      <div className="bg-gradient-to-r from-[#071A2B] via-cyan-950 to-teal-950 text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-400/30 text-[10px] font-bold uppercase tracking-wider">
            NABL Diagnostic Bench
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Laboratory Technician Sample Bench</h1>
          <p className="text-xs text-slate-300">
            Barcode scan tracking, specimen acceptance/rejection, quality control (QC) sign-off & result verification submission
          </p>
        </div>
        <button type="button" onClick={loadBench} className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Bench</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Assigned Queue" value={bookings.length} subtitle="All lab specimens" icon={<FlaskConical className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="In Processing" value={bookings.filter((b) => ['SAMPLE_COLLECTED', 'PROCESSING'].includes(b.status)).length} subtitle="Active analyzers" icon={<ClipboardCheck className="w-5 h-5 text-[#0D9488]" />} iconBgColor="bg-teal-50" />
        <StatCard title="QC Checked" value={Object.values(qcPassedMap).filter(Boolean).length} subtitle="Bench control pass" icon={<ShieldCheck className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Ready for Pathologist" value={bookings.filter((b) => b.status === 'COMPLETED' || b.status === 'REPORT_READY').length} subtitle="Submitted for sign-off" icon={<CheckCircle2 className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#071A2B]">Sample Barcodes & Processing Queue</h2>
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs w-full sm:w-72">
            <QrCode className="w-4 h-4 text-[#0D9488]" />
            <input
              value={barcodeFilter}
              onChange={(e) => setBarcodeFilter(e.target.value)}
              placeholder="Scan/Enter barcode or ref..."
              className="bg-transparent flex-1 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No diagnostic sample bookings match the current filter.</p>
          ) : (
            filtered.map((b) => (
              <div key={b.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#071A2B]">{b.bookingRef}</span>
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                      {b.sample?.barcode || `BC-${b.bookingRef}`}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold text-[10px]">{b.status}</span>
                  </div>
                  <div className="font-semibold text-slate-900">{b.test?.name || 'Diagnostic Panel'}</div>
                  <div className="text-slate-500">
                    Patient: {b.patient?.user?.fullName || 'Authorized Patient'} &bull; Collection: {b.collectionType}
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
                  <button type="button" onClick={() => updateStage(b.id, 'SAMPLE_COLLECTED')} className="px-2.5 py-1.5 bg-sky-600 text-white rounded-xl font-bold">
                    Accept Sample
                  </button>
                  <button type="button" onClick={() => updateStage(b.id, 'PROCESSING')} className="px-2.5 py-1.5 bg-[#0D9488] text-white rounded-xl font-bold">
                    Run Analyzer
                  </button>
                  <button type="button" onClick={() => updateStage(b.id, 'COMPLETED')} className="px-2.5 py-1.5 bg-[#071A2B] text-white rounded-xl font-bold">
                    Submit Results
                  </button>
                  <button type="button" onClick={() => updateStage(b.id, 'SAMPLE_REJECTED')} className="px-2.5 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl font-bold inline-flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
