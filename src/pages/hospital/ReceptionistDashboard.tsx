import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { Ticket, Users, BedDouble, CreditCard, Clock, Megaphone, UserPlus, ArrowRight, Monitor, Minimize2 } from 'lucide-react';

export const ReceptionistDashboard: React.FC = () => {
  const { authUser, showToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bedStats, setBedStats] = useState<any>(null);
  const [tokens, setTokens] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [tvDisplayMode, setTvDisplayMode] = useState(false);
  const [walkIn, setWalkIn] = useState({ patientName: '', patientPhone: '', department: 'Cardiology', queueType: 'OPD', priority: 'NORMAL' });

  const loadDesk = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [bRes, qRes, aRes] = await Promise.all([
        api.get('/beds/analytics'),
        api.get('/queues?status=WAITING'),
        api.get('/v1/appointments'),
      ]);
      if (bRes.success) setBedStats(bRes.analytics);
      if (qRes.success) setTokens(qRes.tokens || []);
      if (aRes.success) setAppointments(aRes.appointments || []);
      if (!bRes.success && !qRes.success && !aRes.success) {
        setLoadError(bRes.message || qRes.message || aRes.message || 'Failed to load OPD reception desk.');
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to load OPD reception desk.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOrCheckIn = async (aptId: string, nextStatus: 'Confirmed' | 'Checked In') => {
    const res: any = await api.patch(`/v1/appointments/${aptId}/status`, { status: nextStatus });
    if (res.success) {
      showToast(`Appointment status updated to ${nextStatus}`, 'success');
      loadDesk();
    } else {
      showToast(res.message || 'Unable to update appointment status', 'error');
    }
  };

  useEffect(() => {
    loadDesk();
  }, []);

  const handleWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/queues/generate', walkIn);
    if (res.success) {
      showToast(`Issued walk-in token ${res.token?.tokenNumber}`, 'success');
      setWalkIn(prev => ({ ...prev, patientName: '', patientPhone: '' }));
      loadDesk();
    } else {
      showToast(res.message || 'Failed to register walk-in token', 'error');
    }
  };

  const handleCallNext = async (id: string) => {
    const res = await api.patch(`/queues/${id}/call`, {});
    if (res.success) {
      showToast(res.message || 'Token called', 'success');
      loadDesk();
    }
  };

  if (tvDisplayMode) {
    return (
      <div className="fixed inset-0 z-50 bg-[#03090C] text-white p-6 sm:p-10 overflow-y-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#00D084]">
              Public Reception Waiting Area Display &bull; Patient Privacy Masked
            </span>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold mt-1">
              OPD &amp; Service Counter Token Board
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setTvDisplayMode(false)}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Minimize2 className="w-4 h-4" />
            <span>Exit Display Mode</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {tokens.slice(0, 12).map((t) => (
            <div key={t.id} className="p-5 rounded-2xl bg-[#101C26] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-2xl font-black text-[#00D084]">{t.tokenNumber}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#2563EB]/20 text-[#22D3EE] text-[10px] font-bold">
                  {t.status}
                </span>
              </div>
              <div className="text-xs font-bold text-white">{t.department} &bull; {t.queueType}</div>
              <div className="text-[11px] text-slate-400">
                Counter: {t.counterNumber || 'OPD Reception'} &bull; Priority: {t.priority}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="hospital-hero rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 min-w-0">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/30">
            OPD Front Desk & Token Reception
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Hospital Receptionist Console</h1>
          <p className="text-xs text-slate-300">
            {authUser?.fullName || 'Reception Desk'} &bull; Walk-in check-in, smart queue tokens, visitor clearance & counter billing
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setTvDisplayMode(true)}
            className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white font-bold text-xs rounded-xl border border-white/20 flex items-center gap-1.5"
          >
            <Monitor className="w-4 h-4 text-[#22D3EE]" />
            <span>Public Waiting Display</span>
          </button>
          <Link to="/hospital/queues" className="px-4 py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5">
            <Ticket className="w-4 h-4" />
            <span>Full Queue Board</span>
          </Link>
          <Link to="/staff/finance" className="px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5">
            <CreditCard className="w-4 h-4" />
            <span>Cashier Desk</span>
          </Link>
        </div>
      </div>

      {loading && (
        <div className="p-3 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500 animate-pulse">
          Loading reception desk tokens and bed availability...
        </div>
      )}
      {loadError && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{loadError}</span>
          <button type="button" onClick={loadDesk} className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Waiting Tokens" value={tokens.length} subtitle="Active desk queue" icon={<Clock className="w-5 h-5 text-sky-600" />} iconBgColor="bg-sky-50" />
        <StatCard title="Available Beds" value={bedStats?.availableBeds ?? '--'} subtitle={`${bedStats?.waitingListCount ?? 0} on waiting list`} icon={<BedDouble className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
        <StatCard title="Active IPD" value={bedStats?.activeAdmissions ?? '--'} subtitle="Currently admitted" icon={<Users className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
        <StatCard title="Counter Status" value="OPEN" subtitle="OPD + Billing Live" icon={<Ticket className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Live Waiting Tokens</h2>
            <Link to="/hospital/queues" className="text-xs font-bold text-teal-700 flex items-center gap-1">
              <span>Manage All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {tokens.slice(0, 8).map(t => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono font-black text-teal-700 text-sm">{t.tokenNumber}</span>
                  <span className="ml-2 font-bold text-slate-900">{t.patientName}</span>
                  <span className="block text-[11px] text-slate-500">{t.queueType} &bull; {t.department} &bull; {t.priority}</span>
                </div>
                <button
                  onClick={() => handleCallNext(t.id)}
                  className="px-3 py-1.5 bg-teal-600 text-white font-bold rounded-xl text-[11px] flex items-center gap-1"
                >
                  <Megaphone className="w-3 h-3" />
                  <span>Call</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleWalkIn} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card space-y-3 h-fit">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-sky-600" />
            <span>Walk-In Registration & Token</span>
          </h3>
          <input type="text" required placeholder="Patient Full Name" value={walkIn.patientName} onChange={e => setWalkIn(p => ({ ...p, patientName: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <input type="text" placeholder="Phone Number" value={walkIn.patientPhone} onChange={e => setWalkIn(p => ({ ...p, patientPhone: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
          <select value={walkIn.queueType} onChange={e => setWalkIn(p => ({ ...p, queueType: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
            <option value="OPD">OPD Consultation</option>
            <option value="REGISTRATION">Registration Desk</option>
            <option value="BILLING">Billing Counter</option>
            <option value="EMERGENCY_TRIAGE">Emergency Triage (Staff)</option>
          </select>
          <select value={walkIn.priority} onChange={e => setWalkIn(p => ({ ...p, priority: e.target.value }))} className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
            <option value="NORMAL">Normal</option>
            <option value="SENIOR_CITIZEN">Senior Citizen</option>
            <option value="URGENT">Urgent</option>
            <option value="EMERGENCY">Emergency Triage</option>
          </select>
          <button type="submit" className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl">Issue Walk-In Token</button>
        </form>
      </div>

      {/* Synchronized OPD Appointments */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Hospital OPD Appointments Schedule ({appointments.length})</h2>
          <span className="text-xs text-slate-500">Live Firestore Sync</span>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {appointments.slice(0, 8).map((apt: any) => (
            <div key={apt.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">{apt.patient?.user?.fullName || 'Patient'}</span>
                  {apt.queueTokenNumber && (
                    <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-mono text-[10px] font-bold">
                      {apt.queueTokenNumber}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">{apt.status}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {apt.doctor?.user?.fullName} &bull; {apt.category?.name || 'Specialty OPD'} &bull; {apt.date} {apt.timeSlot}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {apt.status === 'Scheduled' && (
                  <button
                    type="button"
                    onClick={() => handleConfirmOrCheckIn(apt.id, 'Confirmed')}
                    className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 font-bold text-[11px]"
                  >
                    Confirm
                  </button>
                )}
                {['Scheduled', 'Confirmed', 'Rescheduled'].includes(apt.status) && (
                  <button
                    type="button"
                    onClick={() => handleConfirmOrCheckIn(apt.id, 'Checked In')}
                    className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-bold text-[11px]"
                  >
                    Check In
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
