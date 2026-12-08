import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { Ticket, Users, BedDouble, CreditCard, Clock, Megaphone, UserPlus, ArrowRight } from 'lucide-react';

export const ReceptionistDashboard: React.FC = () => {
  const { authUser, showToast } = useApp();
  const [bedStats, setBedStats] = useState<any>(null);
  const [tokens, setTokens] = useState<any[]>([]);
  const [walkIn, setWalkIn] = useState({ patientName: '', patientPhone: '', department: 'Cardiology', queueType: 'OPD', priority: 'NORMAL' });

  const loadDesk = async () => {
    const [bRes, qRes] = await Promise.all([
      api.get('/beds/analytics'),
      api.get('/queues?status=WAITING')
    ]);
    if (bRes.success) setBedStats(bRes.analytics);
    if (qRes.success) setTokens(qRes.tokens || []);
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

  return (
    <div className="space-y-8 pb-12">
      <div className="bg-gradient-to-r from-sky-900 via-slate-900 to-teal-900 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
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
    </div>
  );
};
