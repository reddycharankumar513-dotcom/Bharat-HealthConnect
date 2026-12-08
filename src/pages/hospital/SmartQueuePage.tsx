import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import {
  Ticket,
  Monitor,
  Megaphone,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Plus,
  RefreshCw,
  Users
} from 'lucide-react';

interface QueueToken {
  id: string;
  tokenNumber: string;
  queueType: string;
  department: string;
  patientName: string;
  patientPhone?: string;
  position: number;
  priority: string;
  triageLevel?: string;
  status: string;
  estimatedWaitMins: number;
  counterNumber?: string;
  calledBy?: string;
  displayName?: string;
}

const QUEUE_TYPES = [
  { id: 'ALL', label: 'All Queues' },
  { id: 'OPD', label: 'OPD Consultation' },
  { id: 'LAB', label: 'Diagnostic Lab' },
  { id: 'PHARMACY', label: 'Pharmacy Counter' },
  { id: 'REGISTRATION', label: 'Registration Desk' },
  { id: 'BILLING', label: 'Billing Counter' },
  { id: 'EMERGENCY_TRIAGE', label: 'Emergency Triage' }
];

export const SmartQueuePage: React.FC = () => {
  const { currentRole, showToast } = useApp();
  const isStaff = !['patient'].includes(currentRole);

  const [mode, setMode] = useState<'manage' | 'display'>('manage');
  const [queueFilter, setQueueFilter] = useState('ALL');
  const [tokens, setTokens] = useState<QueueToken[]>([]);
  const [displayTokens, setDisplayTokens] = useState<QueueToken[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  // Token Generator Modal / Form
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    queueType: 'OPD',
    department: 'Cardiology',
    patientName: '',
    patientPhone: '',
    priority: 'NORMAL',
    triageLevel: '',
    counterNumber: 'Room 104'
  });

  const fetchAll = async () => {
    setLoading(true);
    try {
      const qParam = queueFilter !== 'ALL' ? `?queueType=${queueFilter}` : '';
      const [listRes, dispRes, statsRes] = await Promise.all([
        api.get(`/queues${qParam}`),
        api.get(`/queues/display${qParam}`),
        api.get('/queues/analytics')
      ]);
      if (listRes.success) setTokens(listRes.tokens || []);
      if (dispRes.success) setDisplayTokens(dispRes.tokens || []);
      if (statsRes.success) setAnalytics(statsRes.analytics);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [queueFilter]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/queues/generate', form);
    if (res.success) {
      showToast(res.message || `Token ${res.token?.tokenNumber} issued`, 'success');
      setShowForm(false);
      setForm(prev => ({ ...prev, patientName: '', patientPhone: '' }));
      fetchAll();
    } else {
      showToast(res.message || 'Unable to issue queue token', 'error');
    }
  };

  const handleCallToken = async (id: string) => {
    const res = await api.patch(`/queues/${id}/call`, {});
    if (res.success) {
      showToast(res.message || 'Token called on waiting screen', 'success');
      fetchAll();
    } else {
      showToast(res.message || 'Failed to call token', 'error');
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const res = await api.patch(`/queues/${id}/status`, { status });
    if (res.success) {
      showToast(`Token updated to ${status}`, 'info');
      fetchAll();
    } else {
      showToast(res.message || 'Failed to update token', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-900 via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-500/20 text-teal-300 border border-teal-500/30">
            Centralized Digital Queue Engine
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Smart Queue & Token Command</h1>
          <p className="text-xs text-slate-300">
            Live OPD, Lab, Pharmacy, Registration, Billing & Emergency Triage queues with waiting-room TV board
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setMode(mode === 'manage' ? 'display' : 'manage')}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl border border-slate-700 flex items-center gap-1.5"
          >
            <Monitor className="w-4 h-4 text-teal-300" />
            <span>{mode === 'manage' ? 'Waiting Area Display Mode' : 'Back to Queue Console'}</span>
          </button>

          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Issue New Token</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Waiting Now" value={analytics?.waitingCount ?? 0} subtitle="Active queue depth" icon={<Users className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
        <StatCard title="Avg Est. Wait" value={`${analytics?.avgEstimatedWaitMins ?? 0} min`} subtitle="Dynamic queue ETA" icon={<Clock className="w-5 h-5 text-sky-600" />} iconBgColor="bg-sky-50" />
        <StatCard title="Served Today" value={analytics?.completedCount ?? 0} subtitle="Completed tokens" icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Missed / Requeue" value={analytics?.missedCount ?? 0} subtitle="Tracked no-shows" icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
      </div>

      {/* Issue Token Form */}
      {showForm && (
        <form onSubmit={handleGenerate} className="bg-white rounded-3xl border border-teal-200 p-6 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Generate Digital Queue Token</h3>
            {!isStaff && (
              <span className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full font-semibold">
                Emergency triage priority is strictly controlled by clinical staff
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600">Queue Type</label>
              <select
                value={form.queueType}
                onChange={e => setForm(prev => ({ ...prev, queueType: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                {QUEUE_TYPES.filter(t => t.id !== 'ALL' && (isStaff || t.id !== 'EMERGENCY_TRIAGE')).map(t => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600">Department / Counter</label>
              <input
                type="text"
                required
                value={form.department}
                onChange={e => setForm(prev => ({ ...prev, department: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600">Patient Name</label>
              <input
                type="text"
                required={isStaff}
                placeholder={isStaff ? 'Walk-in or registered patient' : 'Defaults to your account'}
                value={form.patientName}
                onChange={e => setForm(prev => ({ ...prev, patientName: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600">Phone</label>
              <input
                type="text"
                placeholder="+91 98765 ..."
                value={form.patientPhone}
                onChange={e => setForm(prev => ({ ...prev, patientPhone: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600">Priority Tier</label>
              <select
                value={form.priority}
                onChange={e => setForm(prev => ({ ...prev, priority: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="NORMAL">Normal</option>
                <option value="SENIOR_CITIZEN">Senior Citizen</option>
                {isStaff && <option value="URGENT">Urgent (Clinical Staff)</option>}
                {isStaff && <option value="EMERGENCY">Emergency Triage (Staff Only)</option>}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl">
                Generate Token
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter Pills */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex flex-wrap gap-1.5">
          {QUEUE_TYPES.map(qt => (
            <button
              key={qt.id}
              onClick={() => setQueueFilter(qt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                queueFilter === qt.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {qt.label}
            </button>
          ))}
        </div>
        <button onClick={fetchAll} className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 flex items-center gap-1">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* WAITING ROOM DISPLAY SCREEN MODE */}
      {mode === 'display' ? (
        <div className="bg-slate-950 text-white rounded-3xl p-6 sm:p-8 border border-slate-800 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-teal-400 font-bold">Live Waiting Lounge Display</span>
              <h2 className="text-2xl font-black">Now Serving Tokens</h2>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold">
              Patient PII Masked
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayTokens.map(tok => (
              <div
                key={tok.id}
                className={`p-5 rounded-2xl border ${
                  tok.status === 'CALLED' || tok.status === 'IN_SERVICE'
                    ? 'bg-emerald-950/60 border-emerald-500/60 ring-2 ring-emerald-500/30'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-black text-teal-300 font-mono">{tok.tokenNumber}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/10">{tok.status}</span>
                </div>
                <p className="text-sm font-bold mt-2">{tok.counterNumber || tok.department}</p>
                <p className="text-xs text-slate-400 mt-1">
                  {tok.queueType} &bull; {tok.displayName} &bull; Est. {tok.estimatedWaitMins}m
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* QUEUE MANAGEMENT TABLE */
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-3.5 px-4">Token</th>
                  <th className="py-3.5 px-4">Queue & Dept</th>
                  <th className="py-3.5 px-4">Patient</th>
                  <th className="py-3.5 px-4">Priority / Triage</th>
                  <th className="py-3.5 px-4">Position / ETA</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tokens.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No tokens in this queue right now.
                    </td>
                  </tr>
                ) : (
                  tokens.map(tok => (
                    <tr key={tok.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 font-mono font-black text-teal-700 text-sm">{tok.tokenNumber}</td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-900">{tok.queueType}</span>
                        <span className="block text-[11px] text-slate-500">{tok.department}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-800">{tok.patientName}</span>
                        {tok.patientPhone && <span className="block text-[10px] text-slate-400">{tok.patientPhone}</span>}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          tok.priority === 'EMERGENCY' ? 'bg-rose-100 text-rose-700' :
                          tok.priority === 'URGENT' ? 'bg-amber-100 text-amber-800' :
                          tok.priority === 'SENIOR_CITIZEN' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {tok.priority}{tok.triageLevel ? ` (${tok.triageLevel})` : ''}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {tok.status === 'WAITING' ? `#${tok.position} (~${tok.estimatedWaitMins} min)` : tok.counterNumber || '--'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                          {tok.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex justify-end gap-1.5">
                          {isStaff && tok.status === 'WAITING' && (
                            <button
                              onClick={() => handleCallToken(tok.id)}
                              className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-[11px] flex items-center gap-1"
                            >
                              <Megaphone className="w-3 h-3" />
                              <span>Call</span>
                            </button>
                          )}
                          {isStaff && (tok.status === 'CALLED' || tok.status === 'IN_SERVICE') && (
                            <>
                              <button
                                onClick={() => handleStatusChange(tok.id, 'COMPLETED')}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px]"
                              >
                                Complete
                              </button>
                              <button
                                onClick={() => handleStatusChange(tok.id, 'MISSED')}
                                className="px-2 py-1 bg-amber-100 text-amber-800 font-bold rounded-lg text-[11px]"
                              >
                                Missed
                              </button>
                            </>
                          )}
                          {isStaff && tok.status === 'MISSED' && (
                            <button
                              onClick={() => handleStatusChange(tok.id, 'REQUEUE')}
                              className="px-2.5 py-1 bg-sky-600 text-white font-bold rounded-lg text-[11px] flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Requeue</span>
                            </button>
                          )}
                          {tok.status === 'WAITING' && (
                            <button
                              onClick={() => handleStatusChange(tok.id, 'CANCELLED')}
                              title="Cancel token"
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
