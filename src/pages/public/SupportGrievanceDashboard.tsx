import React, { useEffect, useState } from 'react';
import { LifeBuoy, MessageSquareWarning, CheckCircle2, RefreshCw, Plus, ArrowUpCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';

export const SupportGrievanceDashboard: React.FC = () => {
  const { authUser, isAuthenticated, showToast } = useApp();
  const [tickets, setTickets] = useState<any[]>([]);
  const [category, setCategory] = useState('GRIEVANCE');
  const [priority, setPriority] = useState('MEDIUM');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);

  const loadTickets = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res: any = await api.get('/operations/support');
      if (res.success) setTickets(res.tickets || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, [isAuthenticated]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const res: any = await api.post('/operations/support', { category, priority, subject, description });
    if (res.success) {
      showToast(`Ticket ${res.ticket?.ticketNumber} raised cleanly.`, 'success');
      setSubject('');
      setDescription('');
      loadTickets();
    }
  };

  const updateTicketStatus = async (id: string, status: string) => {
    const res: any = await api.patch(`/operations/support/${id}`, {
      status,
      ...(status === 'RESOLVED' ? { resolutionNotes: `Resolved by ${authUser?.fullName || 'Support Lead'}` } : {}),
    });
    if (res.success) {
      showToast(`Ticket updated to ${status}`, 'success');
      loadTickets();
    }
  };

  const canManage = ['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'HOSPITAL_STAFF'].includes(authUser?.role || '');

  return (
    <div className="space-y-6 pb-12">
      <div className="bg-gradient-to-r from-[#071A2B] via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-elevated">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/30 text-[10px] font-bold uppercase tracking-wider">
            Patient & Provider Redressal
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Support, Grievance & SLA Desk</h1>
          <p className="text-xs text-slate-300">
            Track support tickets, clinical/billing grievances, 24h SLA escalations & resolution audit history
          </p>
        </div>
        <button type="button" onClick={loadTickets} className="px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Tickets" value={tickets.length} subtitle="Tracked grievances" icon={<LifeBuoy className="w-5 h-5 text-[#2563EB]" />} iconBgColor="bg-blue-50" />
        <StatCard title="Open / Active" value={tickets.filter((t) => ['OPEN', 'IN_PROGRESS'].includes(t.status)).length} subtitle="Within SLA target" icon={<MessageSquareWarning className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Escalated" value={tickets.filter((t) => t.status === 'ESCALATED').length} subtitle="Admin review priority" icon={<ArrowUpCircle className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
        <StatCard title="Resolved" value={tickets.filter((t) => t.status === 'RESOLVED').length} subtitle="Closed cases" icon={<CheckCircle2 className="w-5 h-5 text-[#10B981]" />} iconBgColor="bg-emerald-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-[#071A2B]">Raise Support Ticket / Grievance</h2>
          <form onSubmit={handleSubmitTicket} className="space-y-2.5 text-xs">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold">
              <option value="GRIEVANCE">Hospital / Service Grievance</option>
              <option value="BILLING">Offline Billing / Invoice Query</option>
              <option value="CLINICAL_ACCESS">Consent / Records Access</option>
              <option value="AMBULANCE_FEEDBACK">Ambulance / Emergency Feedback</option>
              <option value="TECHNICAL">Technical Support</option>
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold">
              <option value="LOW">Low Priority</option>
              <option value="MEDIUM">Medium Priority</option>
              <option value="HIGH">High Priority</option>
              <option value="URGENT">Urgent Escalation</option>
            </select>
            <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Brief subject summary" className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the issue clearly..." className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl" />
            <button type="submit" className="w-full py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white font-bold rounded-xl flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> Submit Ticket
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-[#071A2B]">Active Support & Grievance Queue</h2>
          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {tickets.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No support tickets found.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#071A2B]">{t.ticketNumber} &bull; {t.category}</span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-bold text-[10px]">
                      {t.priority} &bull; {t.status}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900">{t.subject}</div>
                  <div className="text-slate-600">{t.description}</div>
                  {canManage && t.status !== 'RESOLVED' && (
                    <div className="flex gap-2 pt-1">
                      <button type="button" onClick={() => updateTicketStatus(t.id, 'ESCALATED')} className="px-3 py-1 bg-rose-600 text-white font-bold rounded-lg text-[10px]">Escalate</button>
                      <button type="button" onClick={() => updateTicketStatus(t.id, 'RESOLVED')} className="px-3 py-1 bg-emerald-600 text-white font-bold rounded-lg text-[10px]">Resolve</button>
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
