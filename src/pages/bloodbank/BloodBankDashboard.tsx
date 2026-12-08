import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import { Droplets, ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';

export const BloodBankDashboard: React.FC = () => {
  const { authUser, isAuthenticated, showToast } = useApp();
  const [inventory, setInventory] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [donors, setDonors] = useState<any[]>([]);

  const loadAll = async () => {
    const [invRes, reqRes, dnrRes]: any[] = await Promise.all([
      api.get('/blood-bank/inventory'),
      isAuthenticated ? api.get('/blood-bank/requests') : Promise.resolve({ requests: [] }),
      isAuthenticated ? api.get('/blood-bank/donors') : Promise.resolve({ donors: [] }),
    ]);
    if (invRes.success) setInventory(invRes.inventory || []);
    if (reqRes.success) setRequests(reqRes.requests || []);
    if (dnrRes.success) setDonors(dnrRes.donors || []);
  };

  useEffect(() => {
    loadAll();
  }, [isAuthenticated]);

  const adjustUnits = async (id: string, delta: number, current: number) => {
    const res = await api.patch(`/blood-bank/inventory/${id}`, { unitsAvailable: Math.max(0, current + delta) });
    if (res.success) {
      showToast('Updated blood unit count', 'success');
      loadAll();
    }
  };

  const handleIssueRequest = async (id: string) => {
    const res = await api.patch(`/blood-bank/requests/${id}/status`, { status: 'ISSUED' });
    if (res.success) {
      showToast('Blood units issued & inventory deducted atomically!', 'success');
      loadAll();
    } else {
      showToast(res.message || 'Insufficient stock to issue', 'error');
    }
  };

  const totalUnits = inventory.reduce((s, i) => s + (i.unitsAvailable || 0), 0);
  const expiringCount = inventory.filter((i) => i.expiringSoon).length;

  return (
    <div className="space-y-8 pb-12">
      <div className="bg-gradient-to-r from-red-900 via-slate-900 to-rose-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-500/20 text-red-200 border border-red-400/30">
            SBTC Licensed Blood Bank Operations
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Blood Bank Administrator Console</h1>
          <p className="text-xs text-slate-300">
            {authUser?.fullName || 'Blood Bank Officer'} &bull; Live component stock (PRBC / FFP / Platelets), expiry alerts & anonymized donor privacy
          </p>
        </div>

        <button onClick={loadAll} className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-white">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Stock Units" value={totalUnits} subtitle="Verified tested bags" icon={<Droplets className="w-5 h-5 text-red-600" />} iconBgColor="bg-red-50" />
        <StatCard title="Expiring Within 14d" value={expiringCount} subtitle="Component rotation alert" icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Emergency Requests" value={requests.filter((r) => r.status === 'PENDING').length} subtitle="Awaiting unit issue" icon={<CheckCircle2 className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
        <StatCard title="Anonymized Donors" value={donors.length} subtitle="DPDP PII-masked registry" icon={<ShieldCheck className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
          <h2 className="text-base font-bold text-slate-900">Blood Group & Component Inventory</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {inventory.map((item) => (
              <div key={item.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-lg font-black text-red-700">{item.bloodGroup}</span>
                  <span className="ml-2 px-2 py-0.5 bg-white border border-slate-200 rounded text-[10px] font-bold">{item.component}</span>
                  <div className="text-[10px] text-slate-500 mt-1">
                    Exp: {item.expiryDate} {item.expiringSoon && <strong className="text-amber-600">(Expiring Soon)</strong>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => adjustUnits(item.id, -1, item.unitsAvailable)} className="px-2 py-1 bg-white border rounded font-bold">-</button>
                  <span className="font-mono font-bold text-sm w-8 text-center">{item.unitsAvailable}</span>
                  <button onClick={() => adjustUnits(item.id, 1, item.unitsAvailable)} className="px-2 py-1 bg-white border rounded font-bold">+</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <h2 className="text-base font-bold text-slate-900">Hospital Transfusion Requests</h2>
          {requests.map((r) => (
            <div key={r.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-1.5">
              <div className="flex justify-between font-bold">
                <span className="font-mono">{r.requestRef}</span>
                <span className="text-red-700">{r.bloodGroup} {r.component} × {r.unitsRequested}</span>
              </div>
              <div className="text-slate-600">{r.hospitalName} • {r.patientCondition}</div>
              <div className="flex items-center justify-between pt-1">
                <span className="font-bold text-slate-700">{r.status}</span>
                {r.status === 'PENDING' && (
                  <button onClick={() => handleIssueRequest(r.id)} className="px-3 py-1 bg-red-600 text-white rounded-lg font-bold text-[11px]">
                    Issue Units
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
