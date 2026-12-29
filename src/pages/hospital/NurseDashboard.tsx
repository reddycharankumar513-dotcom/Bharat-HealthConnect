import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { HeartPulse, BedDouble, Sparkles, Activity, Users, CheckCircle2, Plus } from 'lucide-react';

export const NurseDashboard: React.FC = () => {
  const { authUser, showToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bedStats, setBedStats] = useState<any>(null);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [taskForm, setTaskForm] = useState({ patientName: '', bedNumber: '', title: '', category: 'VITALS', bp: '120/80', spo2: '98%' });

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [bRes, aRes, tRes] = await Promise.all([
        api.get('/beds/analytics'),
        api.get('/beds/admissions?status=ADMITTED'),
        api.get('/hospital/nurse-tasks')
      ]);
      if (bRes.success) setBedStats(bRes.analytics);
      if (aRes.success) setAdmissions(aRes.admissions || []);
      if (tRes.success) setTasks(tRes.tasks || []);
      if (!bRes.success && !aRes.success && !tRes.success) {
        setLoadError(bRes.message || aRes.message || tRes.message || 'Unable to load nursing station data.');
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load nursing station data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/hospital/nurse-tasks', {
      patientName: taskForm.patientName,
      bedNumber: taskForm.bedNumber,
      title: taskForm.title,
      category: taskForm.category,
      vitalsSnapshot: { bp: taskForm.bp, spo2: taskForm.spo2 }
    });
    if (res.success) {
      showToast('Nursing task & vitals logged', 'success');
      setTaskForm({ patientName: '', bedNumber: '', title: '', category: 'VITALS', bp: '120/80', spo2: '98%' });
      loadData();
    }
  };

  const handleCompleteTask = async (id: string) => {
    const res = await api.patch(`/hospital/nurse-tasks/${id}`, { status: 'COMPLETED' });
    if (res.success) {
      showToast('Nursing task completed', 'success');
      loadData();
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 min-w-0">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-pink-500/20 text-pink-200 border border-pink-400/30">
            Ward Nursing & ICU Telemetry
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Nursing Station & Care Hub</h1>
          <p className="text-xs text-slate-300">
            {authUser?.fullName || 'Nursing Officer'} &bull; Active inpatient monitoring, vitals documentation &amp; ward tasks
          </p>
        </div>

        <Link to="/hospital/icu" className="px-4 py-2.5 bg-pink-500 hover:bg-pink-400 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5">
          <HeartPulse className="w-4 h-4" />
          <span>ICU Telemetry Hub</span>
        </Link>
      </div>

      {loading && (
        <div className="p-3 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500 animate-pulse">
          Loading ward occupancy, inpatient admissions, and nursing tasks...
        </div>
      )}
      {loadError && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{loadError}</span>
          <button type="button" onClick={loadData} className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Admitted Patients" value={admissions.length} subtitle="Under ward care" icon={<Users className="w-5 h-5 text-pink-600" />} iconBgColor="bg-pink-50" />
        <StatCard title="Open Nursing Tasks" value={tasks.filter(t => t.status !== 'COMPLETED').length} subtitle="Vitals & meds due" icon={<Activity className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
        <StatCard title="Occupied Beds" value={bedStats?.occupiedBeds ?? '--'} subtitle={`${bedStats?.occupancyRate ?? 0}% occupancy`} icon={<BedDouble className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
        <StatCard title="Cleaning Pending" value={bedStats?.pendingCleaningTasks ?? '--'} subtitle="Terminal turnarounds" icon={<Sparkles className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <h2 className="text-base font-bold text-slate-900">Nursing Tasks & Bedside Vitals</h2>
          <div className="divide-y divide-slate-100">
            {tasks.map(t => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-bold text-slate-900">{t.title}</span>
                  <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">{t.bedNumber || 'Ward'}</span>
                  <p className="text-slate-500 mt-0.5">Patient: {t.patientName} &bull; Category: {t.category}</p>
                </div>
                {t.status !== 'COMPLETED' ? (
                  <button
                    onClick={() => handleCompleteTask(t.id)}
                    className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-xl text-[11px] flex items-center gap-1 shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete</span>
                  </button>
                ) : (
                  <span className="text-emerald-600 font-bold text-[11px]">Completed</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleAddTask} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card space-y-3 h-fit">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-pink-600" />
            <span>Log Vitals / Task</span>
          </h3>
          <input type="text" required placeholder="Patient Name" value={taskForm.patientName} onChange={e => setTaskForm(p => ({ ...p, patientName: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <input type="text" placeholder="Bed Number (e.g. ICU-101-A)" value={taskForm.bedNumber} onChange={e => setTaskForm(p => ({ ...p, bedNumber: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <input type="text" required placeholder="Task / Clinical Note" value={taskForm.title} onChange={e => setTaskForm(p => ({ ...p, title: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="BP (120/80)" value={taskForm.bp} onChange={e => setTaskForm(p => ({ ...p, bp: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <input type="text" placeholder="SpO2 (98%)" value={taskForm.spo2} onChange={e => setTaskForm(p => ({ ...p, spo2: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          </div>
          <button type="submit" className="w-full py-2.5 bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs rounded-xl">Record Nursing Entry</button>
        </form>
      </div>
    </div>
  );
};
