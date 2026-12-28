import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, FileWarning, Search } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const PublicHealthSurveillancePage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [trends, setTrends] = useState<any>(null);
  const [category, setCategory] = useState('FEBRILE_ILLNESS');
  const [classification, setClassification] = useState('CLINICIAN_SUSPECTED');
  const [caseCount, setCaseCount] = useState('16');
  const [reviewNotes, setReviewNotes] = useState('');

  const loadTrends = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/v1/surveillance/trends').catch(() => null);
    if (res?.success) setTrends(res);
  };

  useEffect(() => {
    loadTrends();
  }, [isAuthenticated]);

  const handleLogEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res: any = await api.post('/v1/surveillance/events', {
      category,
      caseClassification: classification,
      caseCount: Number(caseCount),
    });
    if (res.success) {
      showToast(
        res.signal
          ? `Event logged & EWMA/CUSUM anomaly signal detected (${res.signal.signalCode}) — awaiting Public Health Officer review.`
          : `Surveillance event logged (${res.event.eventCode}).`,
        res.signal ? 'warning' : 'success'
      );
      loadTrends();
    } else {
      showToast(res.message || 'Unable to log surveillance event.', 'error');
    }
  };

  const handleSignalTransition = async (id: string, action: 'review' | 'investigate' | 'resolve', stage?: string) => {
    const res: any = await api.post(`/v1/surveillance/signals/${id}/${action}`, {
      stage: stage || undefined,
      notes: reviewNotes || `Officer action: ${action}`,
      responseActionType: action === 'investigate' ? 'DISPATCH_FIELD_TEAM_AND_MMU' : undefined,
    });
    if (res.success) {
      showToast(`Signal updated (${res.signal.lifecycleStage}).`, 'success');
      setReviewNotes('');
      loadTrends();
    } else {
      showToast(res.message || 'Only authorized public health officials can confirm/investigate signals.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-[#071B33] via-[#0E2942] to-[#DC2626] rounded-3xl p-5 sm:p-6 text-white shadow-sm">
        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
          Module 5 · EWMA &amp; CUSUM Early Warning · Signals Never Auto-Declare Outbreaks
        </span>
        <h1 className="text-xl sm:text-2xl font-extrabold mt-1 flex items-center gap-2">
          <Activity className="w-6 h-6 text-amber-300" />
          Public Health Surveillance &amp; Early Warning
        </h1>
        <p className="text-xs sm:text-sm text-slate-200 mt-1">
          Separates lab/clinician-confirmed cases from suspected/self-reported trends, enforces &lt;3 small-cell suppression, and requires official authority review.
        </p>
      </div>

      {trends && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Confirmed Cases', val: trends.confirmedCases },
            { label: 'Clinician Suspected', val: trends.suspectedCases },
            { label: 'Self-Reported', val: trends.selfReportedSymptoms },
            { label: 'Detected Signals', val: trends.detectedSignalsCount },
            { label: 'Authority Confirmed', val: trends.confirmedOutbreaksCount },
            { label: 'Completeness', val: `${trends.reportingCompletenessPct}%` },
          ].map((k) => (
            <div key={k.label} className="p-3.5 rounded-2xl bg-white dark:bg-[#071B33] border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 font-semibold">{k.label}</p>
              <p className="text-lg font-extrabold text-[#071B33] dark:text-white mt-0.5">{k.val}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Daily Trend Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white">
            14-Day Confirmed vs Suspected Trend (Guntur Pilot District)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends?.dailyTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="confirmed" stroke="#0D9488" fill="rgba(13,148,136,0.2)" name="Confirmed" />
                <Area type="monotone" dataKey="suspected" stroke="#DC2626" fill="rgba(220,38,38,0.18)" name="Suspected" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {(trends?.mandalBreakdown || []).map((mb: any) => (
              <span key={mb.mandalId} className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {mb.mandalId}: {mb.suppressedSmallCell ? 'Suppressed (<3)' : `${mb.totalReported} cases`}
              </span>
            ))}
          </div>
        </div>

        {/* Log Event Form */}
        <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-[#0D9488]" />
            Submit De-Identified Health Event
          </h2>
          <form onSubmit={handleLogEvent} className="space-y-2.5 text-xs">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            >
              {(trends?.categories || ['FEBRILE_ILLNESS', 'DENGUE', 'MALARIA', 'RESPIRATORY_ILLNESS', 'ACUTE_DIARRHOEAL']).map((c: string) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            >
              <option value="CLINICIAN_SUSPECTED">CLINICIAN_SUSPECTED</option>
              <option value="LAB_CONFIRMED">LAB_CONFIRMED</option>
              <option value="CLINICIAN_CONFIRMED">CLINICIAN_CONFIRMED</option>
              <option value="SELF_REPORTED">SELF_REPORTED (Never Auto-Confirmed)</option>
            </select>
            <input
              type="number"
              min={1}
              value={caseCount}
              onChange={(e) => setCaseCount(e.target.value)}
              placeholder="Case count"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617]"
            />
            <button type="submit" className="w-full py-2 rounded-xl bg-[#0D9488] text-white font-bold">
              Log Event &amp; Evaluate EWMA/CUSUM Baseline
            </button>
          </form>

          <div className="pt-2 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Government Reporting Adapters</p>
            {(trends?.externalReportingAdapters || []).map((ad: any) => (
              <div key={ad.system} className="flex justify-between text-[11px] p-2 rounded-lg bg-slate-50 dark:bg-[#020617]">
                <span className="truncate font-semibold">{ad.system}</span>
                <span className="text-amber-600 font-bold shrink-0">{ad.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Signals Queue */}
      <div className="bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#071B33] dark:text-white flex items-center gap-2">
            <Search className="w-4 h-4 text-[#0D9488]" />
            Public Health Signals Queue ({trends?.signals?.length || 0})
          </h2>
          <input
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            placeholder="Officer review / investigation notes..."
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#020617] text-xs w-full sm:w-72"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(trends?.signals || []).map((s: any) => (
            <div key={s.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#020617] border border-slate-200 dark:border-slate-800 text-xs space-y-2">
              <div className="flex justify-between font-bold">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                  {s.signalCode || s.id} · {s.category}
                </span>
                <span className="text-[#0D9488]">{s.lifecycleStage || s.reviewStatus}</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Observed {s.observedCases} vs Baseline {s.baselineCases} · EWMA {s.ewmaValue ?? '—'} · CUSUM {s.cusumValue ?? '—'} ·{' '}
                {s.outbreakConfirmedByAuthority ? 'Authority Confirmed' : 'Pending Authority Review'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => handleSignalTransition(s.id, 'review', 'UNDER_REVIEW')} className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-800 font-bold">
                  Review
                </button>
                <button type="button" onClick={() => handleSignalTransition(s.id, 'investigate')} className="px-2.5 py-1 rounded bg-[#2563EB] text-white font-bold">
                  Dispatch Investigation
                </button>
                <button type="button" onClick={() => handleSignalTransition(s.id, 'resolve', 'DISMISSED')} className="px-2.5 py-1 rounded bg-slate-600 text-white font-bold">
                  Dismiss False Alert
                </button>
                <button type="button" onClick={() => handleSignalTransition(s.id, 'resolve', 'CONFIRMED_BY_AUTHORITY')} className="px-2.5 py-1 rounded bg-[#DC2626] text-white font-bold">
                  Officer Confirm Event
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
