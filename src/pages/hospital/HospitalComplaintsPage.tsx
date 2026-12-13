import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { AlertCircle, CheckCircle2, Users, Package, Plus, LogOut } from 'lucide-react';

export const HospitalComplaintsPage: React.FC = () => {
  const { showToast } = useApp();
  const [tab, setTab] = useState<'complaints' | 'visitors' | 'consumables'>('complaints');

  const [complaints, setComplaints] = useState<any[]>([]);
  const [visitors, setVisitors] = useState<any[]>([]);
  const [consumables, setConsumables] = useState<any[]>([]);

  const [visitorForm, setVisitorForm] = useState({ visitorName: '', visitorPhone: '', relation: 'Family', patientName: '', wardOrBed: '' });

  const loadAll = async () => {
    const [cmpRes, visRes, conRes] = await Promise.all([
      api.get('/hospital/complaints'),
      api.get('/hospital/visitors'),
      api.get('/hospital/consumables')
    ]);
    if (cmpRes.success) setComplaints(cmpRes.complaints || []);
    if (visRes.success) setVisitors(visRes.visitors || []);
    if (conRes.success) setConsumables(conRes.items || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleResolveComplaint = async (id: string) => {
    const res = await api.patch(`/hospital/complaints/${id}`, {
      status: 'RESOLVED',
      resolutionNotes: 'Resolution verified by Hospital Patient Relations Officer.'
    });
    if (res.success) {
      showToast('Complaint resolved & logged', 'success');
      loadAll();
    }
  };

  const handleAddVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.post('/hospital/visitors', visitorForm);
    if (res.success) {
      showToast(`Visitor pass ${res.visitor.passCode} issued`, 'success');
      setVisitorForm({ visitorName: '', visitorPhone: '', relation: 'Family', patientName: '', wardOrBed: '' });
      loadAll();
    } else {
      showToast(res.message || 'Unable to issue visitor pass', 'error');
    }
  };

  const handleVisitorCheckout = async (id: string) => {
    const res = await api.patch(`/hospital/visitors/${id}/checkout`, {});
    if (res.success) {
      showToast('Visitor checked out', 'info');
      loadAll();
    }
  };

  const handleAdjustConsumable = async (id: string, quantity: number) => {
    const res = await api.patch(`/hospital/consumables/${id}`, { quantity });
    if (res.success) {
      showToast('Consumable stock updated', 'success');
      loadAll();
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <AlertCircle className="w-6 h-6 text-teal-600" />
          Hospital Quality, Visitor Pass & Consumables Desk
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          NABH patient grievance redressal, ward visitor clearance logs, and clinical consumable stock tracking
        </p>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'complaints', label: `Grievances (${complaints.length})`, icon: <AlertCircle className="w-4 h-4" /> },
          { id: 'visitors', label: `Visitor Passes (${visitors.filter(v => v.status === 'CHECKED_IN').length} inside)`, icon: <Users className="w-4 h-4" /> },
          { id: 'consumables', label: `Consumables (${consumables.length})`, icon: <Package className="w-4 h-4" /> }
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              tab === t.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {tab === 'complaints' && (
        <div className="space-y-4">
          {complaints.map(comp => (
            <div key={comp.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-xs font-mono font-bold text-slate-500">{comp.ticketNumber}</span>
                  <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{comp.status}</span>
                  <h3 className="font-bold text-sm text-slate-900 mt-1">{comp.department} &bull; {comp.category}</h3>
                </div>
                <span className="text-xs text-slate-500">{comp.patientName}</span>
              </div>
              <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl">{comp.description}</p>
              {comp.resolutionNotes && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                  <strong>Resolution:</strong> {comp.resolutionNotes}
                </div>
              )}
              {comp.status !== 'RESOLVED' && (
                <button
                  onClick={() => handleResolveComplaint(comp.id)}
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Resolved</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'visitors' && (
        <div className="space-y-6">
          <form onSubmit={handleAddVisitor} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-card grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <input type="text" required placeholder="Visitor Name" value={visitorForm.visitorName} onChange={e => setVisitorForm(p => ({ ...p, visitorName: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <input type="text" required placeholder="Visitor Phone" value={visitorForm.visitorPhone} onChange={e => setVisitorForm(p => ({ ...p, visitorPhone: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <input type="text" required placeholder="Relation" value={visitorForm.relation} onChange={e => setVisitorForm(p => ({ ...p, relation: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <input type="text" required placeholder="Patient Name" value={visitorForm.patientName} onChange={e => setVisitorForm(p => ({ ...p, patientName: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <input type="text" required placeholder="Ward/Bed (e.g. ICU-101-A)" value={visitorForm.wardOrBed} onChange={e => setVisitorForm(p => ({ ...p, wardOrBed: e.target.value }))} className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            <button type="submit" className="py-2 bg-teal-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              <span>Issue Pass</span>
            </button>
          </form>

          <div className="bg-white rounded-3xl border border-slate-200 overflow-x-auto shadow-card">
            <table className="w-full text-left text-xs min-w-[600px]">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-3 px-4">Pass #</th>
                  <th className="py-3 px-4">Visitor</th>
                  <th className="py-3 px-4">Visiting Patient</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visitors.map(v => (
                  <tr key={v.id}>
                    <td className="py-3 px-4 font-mono font-bold text-teal-700">{v.passCode}</td>
                    <td className="py-3 px-4">{v.visitorName} ({v.relation}) &bull; {v.visitorPhone}</td>
                    <td className="py-3 px-4">{v.patientName} ({v.wardOrBed})</td>
                    <td className="py-3 px-4"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100">{v.status}</span></td>
                    <td className="py-3 px-4 text-right">
                      {v.status === 'CHECKED_IN' && (
                        <button onClick={() => handleVisitorCheckout(v.id)} className="px-2.5 py-1 bg-slate-800 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1">
                          <LogOut className="w-3 h-3" />
                          <span>Check Out</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'consumables' && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-x-auto shadow-card">
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Consumable Item</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {consumables.map(c => (
                <tr key={c.id}>
                  <td className="py-3 px-4 font-mono font-bold text-slate-600">{c.sku}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                  <td className="py-3 px-4">{c.category}</td>
                  <td className="py-3 px-4 font-bold">{c.quantity} {c.unit}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      c.status === 'IN_STOCK' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                    }`}>{c.status}</span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-1.5">
                    <button onClick={() => handleAdjustConsumable(c.id, Math.max(0, c.quantity - 5))} className="px-2 py-1 bg-slate-100 rounded text-[11px] font-bold">-5</button>
                    <button onClick={() => handleAdjustConsumable(c.id, c.quantity + 25)} className="px-2 py-1 bg-teal-600 text-white rounded text-[11px] font-bold">+25 Restock</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
