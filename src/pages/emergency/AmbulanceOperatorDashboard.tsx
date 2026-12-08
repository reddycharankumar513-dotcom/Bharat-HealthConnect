import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import { Siren, Navigation, PhoneCall, Clock, RefreshCw } from 'lucide-react';

export const AmbulanceOperatorDashboard: React.FC = () => {
  const { authUser, isAuthenticated, showToast } = useApp();
  const [ambulances, setAmbulances] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);

  const loadFleet = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/emergency/ambulances');
    if (res.success) {
      setAmbulances(res.ambulances || []);
      setRequests(res.requests || []);
    }
  };

  useEffect(() => {
    loadFleet();
  }, [isAuthenticated]);

  const updateAmbStatus = async (id: string, status: string) => {
    const res = await api.patch(`/emergency/ambulances/${id}/status`, { status });
    if (res.success) {
      showToast(`Vehicle status set to ${status}`, 'success');
      loadFleet();
    }
  };

  const updateSosStatus = async (id: string, status: string) => {
    const res = await api.patch(`/emergency/requests/${id}/status`, { status });
    if (res.success) {
      showToast(`SOS ${status}`, 'success');
      loadFleet();
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="bg-gradient-to-r from-rose-900 via-slate-900 to-slate-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-200 border border-rose-400/30">
            108 / ALS Emergency Dispatch Fleet
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Ambulance Operator Console</h1>
          <p className="text-xs text-slate-300">
            {authUser?.fullName || 'Fleet Operator'} &bull; Zero-payment-gate SOS dispatch & hospital trauma handoff
          </p>
        </div>

        <div className="flex gap-2">
          <button onClick={loadFleet} className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-white">
            <RefreshCw className="w-4 h-4" />
          </button>
          <Link to="/emergency" className="px-4 py-2.5 bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs rounded-xl flex items-center gap-1.5">
            <PhoneCall className="w-4 h-4" />
            <span>Public SOS Hub</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Active Fleet" value={ambulances.length} subtitle="ALS / CARDIAC Units" icon={<Siren className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
        <StatCard title="Available Units" value={ambulances.filter((a) => a.status === 'AVAILABLE').length} subtitle="Ready for instant dispatch" icon={<Navigation className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="SOS Calls Logged" value={requests.length} subtitle="Zero-payment block" icon={<Clock className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
        <StatCard title="Helpline Bridge" value="112 / 108" subtitle="National toll-free" icon={<PhoneCall className="w-5 h-5 text-sky-600" />} iconBgColor="bg-sky-50" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
          <h2 className="text-base font-bold text-slate-900">Emergency SOS Queue</h2>
          {requests.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No active SOS calls right now.</p>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="p-4 bg-rose-50/60 border border-rose-200 rounded-2xl text-xs space-y-2">
                <div className="flex justify-between font-bold">
                  <span className="text-rose-800 font-mono">{r.sosRef}</span>
                  <span className="px-2 py-0.5 bg-white rounded border border-rose-200">{r.status}</span>
                </div>
                <div className="text-slate-900 font-bold">{r.callerName} ({r.callerPhone})</div>
                <div className="text-slate-600">Pickup: {r.pickupAddress}</div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['EN_ROUTE', 'ARRIVED_HOSPITAL', 'COMPLETED'].map((st) => (
                    <button
                      key={st}
                      onClick={() => updateSosStatus(r.id, st)}
                      className="px-2.5 py-1 bg-slate-900 text-white rounded-lg text-[10px] font-bold"
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
          <h2 className="text-base font-bold text-slate-900">Ambulance Fleet Status</h2>
          {ambulances.map((a) => (
            <div key={a.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono font-bold text-slate-900">{a.vehicleNumber} ({a.vehicleType})</div>
                <div className="text-slate-500">{a.driverName} • {a.city}</div>
              </div>
              <select
                value={a.status}
                onChange={(e) => updateAmbStatus(a.id, e.target.value)}
                className="p-1.5 bg-white border border-slate-200 rounded-xl font-bold"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="EN_ROUTE">EN_ROUTE</option>
                <option value="ON_SCENE">ON_SCENE</option>
                <option value="TRANSPORTING">TRANSPORTING</option>
                <option value="OFF_DUTY">OFF_DUTY</option>
              </select>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
