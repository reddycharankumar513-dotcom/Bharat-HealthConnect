import React, { useEffect, useState } from 'react';
import { Wrench, Sparkles, Trash2, CheckCircle2, RefreshCw, Plus, ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';

export const MaintenanceHousekeepingDashboard: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [schedules, setSchedules] = useState<any[]>([]);
  const [cleaningTasks, setCleaningTasks] = useState<any[]>([]);
  const [wasteLogs, setWasteLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [equipmentName, setEquipmentName] = useState('');
  const [department, setDepartment] = useState('ICU Critical Care');
  const [calibrationDueDate, setCalibrationDueDate] = useState('2027-01-15');

  const [categoryColor, setCategoryColor] = useState('YELLOW');
  const [weightKg, setWeightKg] = useState('12.5');
  const [handlerName, setHandlerName] = useState('');

  const loadData = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res: any = await api.get('/operations/maintenance');
      if (res.success) {
        setSchedules(res.schedules || []);
        setCleaningTasks(res.cleaningTasks || []);
        setWasteLogs(res.wasteLogs || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAuthenticated]);

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    const res: any = await api.post('/operations/maintenance/schedules', {
      equipmentName,
      department,
      calibrationDueDate,
      maintenanceType: 'CALIBRATION',
      priority: 'HIGH',
    });
    if (res.success) {
      showToast('Preventive maintenance & calibration scheduled.', 'success');
      setEquipmentName('');
      loadData();
    }
  };

  const completeSchedule = async (id: string) => {
    const res: any = await api.patch(`/operations/maintenance/schedules/${id}`, { status: 'COMPLETED' });
    if (res.success) {
      showToast('Calibration marked completed.', 'success');
      loadData();
    }
  };

  const handleAddWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    const res: any = await api.post('/operations/waste', {
      categoryColor,
      weightKg: Number(weightKg),
      handlerName: handlerName || 'Housekeeping Bio-Waste Supervisor',
    });
    if (res.success) {
      showToast('Biomedical waste manifest recorded.', 'success');
      setHandlerName('');
      loadData();
    }
  };

  const verifyBedCleaning = async (taskId: string) => {
    const res: any = await api.patch(`/beds/cleaning/${taskId}`, { status: 'VERIFIED' });
    if (res.success) {
      showToast('Bed sanitization VERIFIED — bed released to AVAILABLE pool.', 'success');
      loadData();
    } else {
      showToast(res.message || 'Verification update failed.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="bg-gradient-to-r from-[#071A2B] via-slate-900 to-emerald-950 text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[10px] font-bold uppercase tracking-wider">
            Hospital Facilities & Bio-Safety
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Preventive Maintenance, Housekeeping & Bio-Waste</h1>
          <p className="text-xs text-slate-300">
            Equipment calibration, bed sanitization gates, and CPCB color-coded biomedical waste manifests
          </p>
        </div>
        <button type="button" onClick={loadData} className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Equipment Schedules" value={schedules.length} subtitle="Preventive & calibration" icon={<Wrench className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="Bed Cleaning Queue" value={cleaningTasks.filter((t) => t.status !== 'VERIFIED').length} subtitle="Awaiting sanitization" icon={<Sparkles className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Bio-Waste Manifests" value={wasteLogs.length} subtitle="Yellow / Red / White / Blue" icon={<Trash2 className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
        <StatCard title="Calibrations Done" value={schedules.filter((s) => s.status === 'COMPLETED').length} subtitle="Verified QA assets" icon={<CheckCircle2 className="w-5 h-5 text-[#10B981]" />} iconBgColor="bg-emerald-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Preventive Maintenance */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#071A2B]">Biomedical Calibration & Preventive Maintenance</h2>
          <form onSubmit={handleAddMaintenance} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <input required value={equipmentName} onChange={(e) => setEquipmentName(e.target.value)} placeholder="Device / Asset Name" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl sm:col-span-2" />
            <input required type="date" value={calibrationDueDate} onChange={(e) => setCalibrationDueDate(e.target.value)} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <input required value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Department" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl sm:col-span-2" />
            <button type="submit" className="py-2.5 bg-[#2563EB] text-white font-bold rounded-xl flex items-center justify-center gap-1">
              <Plus className="w-4 h-4" /> Schedule
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {schedules.map((s) => (
              <div key={s.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{s.equipmentName} <span className="font-mono text-[10px] text-slate-500">({s.assetCode})</span></div>
                  <div className="text-slate-500">{s.department} &bull; Due: {s.calibrationDueDate}</div>
                </div>
                {s.status !== 'COMPLETED' ? (
                  <button type="button" onClick={() => completeSchedule(s.id)} className="px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg font-bold text-[10px]">
                    Complete QA
                  </button>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">COMPLETED</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Housekeeping & Bio-Waste Manifests */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#071A2B] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" /> Biomedical Waste CBWTF Manifest
            </h2>
            <form onSubmit={handleAddWaste} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <select value={categoryColor} onChange={(e) => setCategoryColor(e.target.value)} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold">
                <option value="YELLOW">YELLOW (Infectious)</option>
                <option value="RED">RED (Tubing/Plastics)</option>
                <option value="WHITE">WHITE (Sharps)</option>
                <option value="BLUE">BLUE (Glassware)</option>
              </select>
              <input required type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="Weight (kg)" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
              <input value={handlerName} onChange={(e) => setHandlerName(e.target.value)} placeholder="Handler Name" className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
              <button type="submit" className="sm:col-span-3 py-2.5 bg-[#071A2B] text-white font-bold rounded-xl">Log Manifest & Handover</button>
            </form>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {wasteLogs.map((w) => (
                <div key={w.id} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl flex justify-between text-[11px]">
                  <span className="font-mono font-bold">{w.manifestNumber} ({w.categoryColor})</span>
                  <span>{w.weightKg} kg &bull; <strong>{w.disposalStatus}</strong></span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-[#071A2B]">Bed Cleaning Verification Queue</h2>
            {cleaningTasks.length === 0 ? (
              <p className="text-xs text-slate-400">No pending bed cleaning tasks.</p>
            ) : (
              cleaningTasks.slice(0, 6).map((t) => (
                <div key={t.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                  <span>Bed <strong>{t.bed?.bedNumber || t.bedId}</strong> &bull; Status: {t.status}</span>
                  {t.status !== 'VERIFIED' && (
                    <button type="button" onClick={() => verifyBedCleaning(t.id)} className="px-2.5 py-1 bg-[#0D9488] text-white rounded-lg font-bold text-[10px]">
                      Verify Sanitized
                    </button>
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
