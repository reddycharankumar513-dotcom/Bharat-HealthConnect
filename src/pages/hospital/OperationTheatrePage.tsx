import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { Activity, Calendar, Plus, Clock, CheckCircle2, Stethoscope, ShieldAlert } from 'lucide-react';

export const OperationTheatrePage: React.FC = () => {
  const { showToast } = useApp();
  const [theatres, setTheatres] = useState<any[]>([]);
  const [surgeries, setSurgeries] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    theatreId: '',
    patientName: '',
    surgeonName: 'Dr. Arvind Swaminathan',
    anesthetistName: 'Dr. P. Madhavi',
    procedureName: '',
    scheduledDate: new Date().toISOString().split('T')[0],
    startTime: '10:00 AM',
    endTime: '12:00 PM',
    priority: 'ELECTIVE',
    preOpChecklist: 'NPO confirmed; consent signed; lab panel verified'
  });

  const loadOT = async () => {
    const res = await api.get('/hospital/ot');
    if (res.success) {
      setTheatres(res.theatres || []);
      setSurgeries(res.surgeries || []);
      if (res.theatres?.length && !form.theatreId) {
        setForm(prev => ({ ...prev, theatreId: res.theatres[0].id }));
      }
    }
  };

  useEffect(() => {
    loadOT();
  }, []);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/hospital/surgeries', form);
    if (res.success) {
      showToast('Surgery scheduled in Operation Theatre', 'success');
      setShowModal(false);
      setForm(prev => ({ ...prev, patientName: '', procedureName: '' }));
      loadOT();
    } else {
      showToast(res.message || 'Unable to schedule surgery', 'error');
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const res = await api.patch(`/hospital/surgeries/${id}/status`, { status });
    if (res.success) {
      showToast(`Surgery moved to ${status}`, 'success');
      loadOT();
    } else {
      showToast(res.message || 'Failed to update surgery workflow', 'error');
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-teal-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
            Surgical Wing & Sterile OT Control
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Operation Theatre Management</h1>
          <p className="text-xs text-slate-300">
            OT suite availability, surgeon assignments, equipment readiness, and Pre-Op to Post-Op surgical tracking
          </p>
        </div>

        <button
          onClick={() => setShowModal(!showModal)}
          className="px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Surgery</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total OT Suites" value={theatres.length} subtitle="Modular theatres" icon={<Activity className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
        <StatCard title="Available OTs" value={theatres.filter(t => t.status === 'AVAILABLE').length} subtitle="Sterile & ready" icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="In Surgery" value={theatres.filter(t => t.status === 'IN_SURGERY').length} subtitle="Active procedures" icon={<Stethoscope className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
        <StatCard title="Scheduled Today" value={surgeries.filter(s => s.status !== 'COMPLETED' && s.status !== 'CANCELLED').length} subtitle="Pre-Op / Active" icon={<Clock className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
      </div>

      {showModal && (
        <form onSubmit={handleSchedule} className="bg-white rounded-3xl border border-teal-200 p-6 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Schedule Surgical Procedure</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600">Operation Theatre</label>
              <select
                value={form.theatreId}
                onChange={e => setForm(prev => ({ ...prev, theatreId: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                {theatres.map(t => (
                  <option key={t.id} value={t.id}>{t.code} - {t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600">Patient Name</label>
              <input
                type="text"
                required
                value={form.patientName}
                onChange={e => setForm(prev => ({ ...prev, patientName: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600">Primary Surgeon</label>
              <input
                type="text"
                required
                value={form.surgeonName}
                onChange={e => setForm(prev => ({ ...prev, surgeonName: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold text-slate-600">Procedure Name</label>
              <input
                type="text"
                required
                value={form.procedureName}
                onChange={e => setForm(prev => ({ ...prev, procedureName: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600">Priority</label>
              <select
                value={form.priority}
                onChange={e => setForm(prev => ({ ...prev, priority: e.target.value }))}
                className="w-full mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="ELECTIVE">Elective</option>
                <option value="URGENT">Urgent</option>
                <option value="EMERGENCY">Emergency</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold">Cancel</button>
            <button type="submit" className="px-5 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold">Confirm OT Slot</button>
          </div>
        </form>
      )}

      {/* OT Room Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {theatres.map(t => (
          <div key={t.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-xs text-indigo-700">{t.code}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                t.status === 'AVAILABLE' ? 'bg-emerald-50 text-emerald-700' :
                t.status === 'IN_SURGERY' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'
              }`}>{t.status}</span>
            </div>
            <h3 className="text-sm font-bold text-slate-900">{t.name}</h3>
            <p className="text-[11px] text-slate-500">{t.specialty} &bull; {t.floor}</p>
            <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-xl border border-slate-100">{t.equipmentSummary}</p>
          </div>
        ))}
      </div>

      {/* Surgery Schedule Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-card">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-teal-600" />
            <span>Surgical Schedule & Pre-Op / Post-Op Workflow</span>
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-3 px-4">OT / Time</th>
                <th className="py-3 px-4">Procedure & Patient</th>
                <th className="py-3 px-4">Surgeon & Anesthesia</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Workflow Transition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {surgeries.map(s => (
                <tr key={s.id}>
                  <td className="py-3 px-4">
                    <span className="font-bold text-indigo-700">{s.theatre?.code}</span>
                    <span className="block text-[11px] text-slate-500">{s.scheduledDate} &bull; {s.startTime}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-slate-900">{s.procedureName}</span>
                    <span className="block text-[11px] text-slate-600">Patient: {s.patientName} ({s.priority})</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-semibold">{s.surgeonName}</span>
                    <span className="block text-[11px] text-slate-400">{s.anesthetistName || 'Anesthesia Assigned'}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{s.status}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex justify-end gap-1.5">
                      {s.status === 'SCHEDULED' && (
                        <button onClick={() => handleStatusChange(s.id, 'PRE_OP')} className="px-2.5 py-1 bg-sky-600 text-white rounded-lg font-bold text-[11px]">Start Pre-Op</button>
                      )}
                      {s.status === 'PRE_OP' && (
                        <button onClick={() => handleStatusChange(s.id, 'IN_PROGRESS')} className="px-2.5 py-1 bg-rose-600 text-white rounded-lg font-bold text-[11px]">Begin Surgery</button>
                      )}
                      {s.status === 'IN_PROGRESS' && (
                        <button onClick={() => handleStatusChange(s.id, 'POST_OP')} className="px-2.5 py-1 bg-amber-600 text-white rounded-lg font-bold text-[11px]">Move Post-Op</button>
                      )}
                      {s.status === 'POST_OP' && (
                        <button onClick={() => handleStatusChange(s.id, 'COMPLETED')} className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold text-[11px]">Complete</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
