import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, ComposedChart } from 'recharts';
import { TrendingUp, RefreshCw, AlertTriangle, BedDouble, Pill, FlaskConical, Siren, Users, Calendar } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';

export const PredictiveAnalyticsDashboard: React.FC = () => {
  const { isAuthenticated } = useApp();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res: any = await api.get('/operations/analytics/predictive');
      if (res.success) setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [isAuthenticated]);

  const m = data?.predictiveMetrics || {};
  const fc = data?.admissionForecast || {};
  const chartData = (fc.forecast || []).map((pt: any) => ({
    day: `+Day ${pt.dayOffset}`,
    predicted: pt.predicted,
    lower95: pt.lower95,
    upper95: pt.upper95,
  }));

  return (
    <div className="space-y-6 pb-12">
      <div className="bg-gradient-to-r from-[#071A2B] via-blue-950 to-teal-950 text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-400/30 text-[10px] font-bold uppercase tracking-wider">
            Forecasting & Confidence Intervals
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Predictive Healthcare Operations Analytics</h1>
          <p className="text-xs text-slate-300">
            Admissions, ICU occupancy, stock shortages, expiry losses, appointment no-shows, queue waits & ambulance demand
          </p>
        </div>
        <button type="button" onClick={loadAnalytics} className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Recompute Forecasts</span>
        </button>
      </div>

      {/* Honest Synthetic / Sufficiency Disclosure */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>Data Provenance & Evaluation Disclosure:</strong> {fc.notice || 'Computing live operational baseline metrics...'}{' '}
          {fc.evaluationMetrics && (
            <span className="font-mono ml-1">
              (MAE: {fc.evaluationMetrics.mae}, RMSE: {fc.evaluationMetrics.rmse}, Model: {fc.evaluationMetrics.modelType})
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard title="Bed Occupancy" value={`${m.occupancyPct ?? 0}%`} subtitle={`ICU ${m.icuOccupancyPct ?? 0}% occupied`} icon={<BedDouble className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="Low Stock SKUs" value={m.lowStockSkuCount ?? 0} subtitle={`${m.expiringBatchCount ?? 0} expiring <=90d`} icon={<Pill className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Lab & OPD Queue" value={m.labDemandVolume ?? 0} subtitle={`${m.activeQueueLoad ?? 0} queue tokens`} icon={<FlaskConical className="w-5 h-5 text-[#0D9488]" />} iconBgColor="bg-teal-50" />
        <StatCard title="Emergency & Staff" value={m.emergencyDemandEvents ?? 0} subtitle={`Avg workload ${m.avgStaffWorkloadScore ?? 0}%`} icon={<Siren className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
      </div>

      {/* 7-Day Forecast Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#071A2B] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#0D9488]" />
              7-Day Admission Demand Forecast (with 95% Confidence Bounds)
            </h2>
            <p className="text-xs text-slate-500">Powered by authorized historical counts {data?.dataDisclosure?.pythonMlServiceConnected ? '+ Python FastAPI ML Service' : '+ Local Linear Trend Model'}</p>
          </div>
          {data?.dataDisclosure?.isSyntheticAugmented && (
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
              SYNTHETIC TREND AUGMENTED
            </span>
          )}
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Area type="monotone" dataKey="upper95" stroke="none" fill="#ccfbf1" name="Upper 95%" />
              <Line type="monotone" dataKey="predicted" stroke="#0D9488" strokeWidth={3} name="Predicted Admissions" />
              <Line type="monotone" dataKey="lower95" stroke="#94a3b8" strokeDasharray="4 4" name="Lower 95%" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="font-bold text-[#071A2B] flex items-center gap-2"><Calendar className="w-4 h-4 text-[#2563EB]" /> Appointment Volume</div>
          <div className="text-2xl font-black text-slate-900">{m.appointmentVolume ?? 0}</div>
          <p className="text-slate-500">Tracked OPD & telemedicine schedules feeding no-show reminder models.</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="font-bold text-[#071A2B] flex items-center gap-2"><Pill className="w-4 h-4 text-amber-600" /> Expiry Risk Batches</div>
          <div className="text-2xl font-black text-slate-900">{m.expiringBatchCount ?? 0}</div>
          <p className="text-slate-500">Medicine lots expiring within 90 days flagged to avoid expiry write-offs.</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
          <div className="font-bold text-[#071A2B] flex items-center gap-2"><Users className="w-4 h-4 text-[#10B981]" /> Workforce Capacity</div>
          <div className="text-2xl font-black text-slate-900">{m.avgStaffWorkloadScore ?? 0}%</div>
          <p className="text-slate-500">Average hospital staff utilization across ICU, OT, and ward rosters.</p>
        </div>
      </div>
    </div>
  );
};
