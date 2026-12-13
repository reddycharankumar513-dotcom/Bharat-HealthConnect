import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Siren,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Building2,
  Ambulance,
  Clock,
  Activity,
  PhoneCall,
  ArrowUpRight,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatCard } from '../../components/common/StatCard';
import { LightweightEmergencyMap } from '../../components/emergency/LightweightEmergencyMap';

export const EmergencyControlRoomPage: React.FC = () => {
  const { isAuthenticated, showToast } = useApp();
  const [snapshot, setSnapshot] = useState<any | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState<string>('');
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadControlRoom = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/emergency/control-room');
    if (res.success) {
      setSnapshot(res);
    }
  };

  useEffect(() => {
    loadControlRoom();
    const baseUrl = (import.meta.env.VITE_API_URL as string) || '/api';
    const es = new EventSource(`${baseUrl}/emergency/stream?sosRef=*`);
    const refresh = () => loadControlRoom();
    es.addEventListener('SOS_UPDATE', refresh);
    es.addEventListener('AMBULANCE_ASSIGNED', refresh);
    es.addEventListener('STAGE_CHANGED', refresh);
    es.addEventListener('GPS_UPDATE', refresh);
    es.addEventListener('DISPATCH_DECLINED', refresh);
    es.addEventListener('ESCALATED', refresh);
    es.addEventListener('HOSPITAL_ACK', refresh);
    es.addEventListener('CANCELLED', refresh);
    return () => es.close();
  }, [isAuthenticated]);

  const handleEscalate = async (requestId: string) => {
    setBusyId(requestId);
    try {
      const res: any = await api.post(`/emergency/requests/${requestId}/escalate`, {});
      if (res.success) {
        showToast(res.escalated ? 'Escalated to next available verified provider.' : 'No additional providers available — advise 112/108.', 'info');
        loadControlRoom();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleManualDispatch = async (requestId: string) => {
    if (!selectedAmbulanceId) {
      showToast('Select an AVAILABLE ambulance unit first.', 'error');
      return;
    }
    setBusyId(requestId);
    try {
      const res: any = await api.post('/emergency/control-room/manual-dispatch', {
        requestId,
        ambulanceId: selectedAmbulanceId,
      });
      if (res.success) {
        showToast('Manual ambulance dispatch confirmed cleanly.', 'success');
        setSelectedRequestId('');
        setSelectedAmbulanceId('');
        loadControlRoom();
      } else {
        showToast(res.message || 'Manual dispatch conflict.', 'error');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleHospitalAck = async (requestId: string) => {
    setBusyId(requestId);
    try {
      const res: any = await api.patch(`/emergency/hospital-ack/${requestId}`, { status: 'ACKNOWLEDGED' });
      if (res.success) {
        showToast('Receiving hospital ED acknowledgement recorded.', 'success');
        loadControlRoom();
      }
    } finally {
      setBusyId(null);
    }
  };

  const metrics = snapshot?.metrics || {};
  const activeRequests: any[] = snapshot?.activeRequests || [];
  const unanswered: any[] = snapshot?.unansweredRequests || [];
  const failures: any[] = snapshot?.dispatchFailures || [];
  const availableFleet: any[] = (snapshot?.ambulances || []).filter((a: any) => a.status === 'AVAILABLE' && a.isOnline);
  const focusRequest = activeRequests[0] || snapshot?.requests?.[0] || null;

  return (
    <div className="space-y-6 pb-12">
      {/* Lightweight Command Header (No 3D rendering) */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2.5 py-0.5 rounded bg-rose-600 font-black uppercase tracking-wider">Emergency Control Room</span>
            <span className="px-2.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
              {snapshot?.firebaseStatus?.configured ? 'Firestore Mirror Live' : 'DB + SSE Live Stream'}
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight">SOS Dispatch & Hospital ED Coordination</h1>
          <p className="text-xs text-slate-300">
            Real-time queue monitoring, unanswered escalation controls, manual override & trauma bed readiness
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadControlRoom}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </button>
          <a href="tel:112" className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 rounded-xl text-xs font-black flex items-center gap-1.5">
            <PhoneCall className="w-4 h-4" />
            <span>Bridge 112</span>
          </a>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <StatCard title="Active SOS" value={metrics.activeSosCount ?? 0} subtitle="Live incidents" icon={<Siren className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
        <StatCard title="Unanswered" value={metrics.unansweredCount ?? 0} subtitle="Awaiting accept" icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} iconBgColor="bg-amber-50" />
        <StatCard title="Free Ambulances" value={metrics.availableAmbulances ?? 0} subtitle="Online & ready" icon={<Ambulance className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Assigned Fleet" value={metrics.assignedAmbulances ?? 0} subtitle="On active trips" icon={<Activity className="w-5 h-5 text-sky-600" />} iconBgColor="bg-sky-50" />
        <StatCard title="Avg Response" value={metrics.avgAssignResponseSec != null ? `${metrics.avgAssignResponseSec}s` : '—'} subtitle="Alert to accept" icon={<Clock className="w-5 h-5 text-indigo-600" />} iconBgColor="bg-indigo-50" />
        <StatCard title="Hospital Acks" value={metrics.hospitalAckCount ?? 0} subtitle={`${metrics.dispatchFailureCount ?? 0} failures`} icon={<Building2 className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
      </div>

      {/* Live Map + Manual / Escalation Dispatch Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Live Incident Telemetry Map</h2>
          {focusRequest ? (
            <LightweightEmergencyMap
              pickupLat={focusRequest.lat}
              pickupLng={focusRequest.lng}
              ambulanceLat={focusRequest.ambulance?.lat}
              ambulanceLng={focusRequest.ambulance?.lng}
              ambulanceLabel={focusRequest.ambulance?.vehicleNumber || 'Fleet'}
              hospitalName={focusRequest.hospitalName}
              gpsAccuracyM={focusRequest.ambulance?.gpsAccuracyM ?? focusRequest.gpsAccuracyM}
              lastUpdatedAt={focusRequest.updatedAt}
              locationSharingActive={!['COMPLETED', 'CANCELLED'].includes(focusRequest.state)}
            />
          ) : (
            <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
              No SOS incidents recorded yet. Use the red SOS button to initiate a test workflow.
            </div>
          )}
        </div>

        {/* Unanswered Alerts & Manual Override Console */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Unanswered & Escalation Queue ({unanswered.length + failures.length})</h2>
            <span className="text-[11px] text-slate-500">{availableFleet.length} online free unit(s)</span>
          </div>

          {unanswered.length + failures.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">All emergency requests are confirmed, completed, or closed.</p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {[...unanswered, ...failures].map((req) => (
                <div key={req.id} className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-rose-800">{req.sosRef}</span>
                    <span className="px-2 py-0.5 rounded bg-white border border-amber-300 font-bold text-[10px]">
                      {req.state}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900">
                    {req.callerName} &bull; {req.emergencyType}
                  </div>
                  <div className="text-slate-600">{req.pickupAddress}</div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleEscalate(req.id)}
                      className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px]"
                    >
                      Escalate Next Provider
                    </button>

                    {selectedRequestId === req.id ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={selectedAmbulanceId}
                          onChange={(e) => setSelectedAmbulanceId(e.target.value)}
                          className="p-1.5 border border-slate-300 rounded-lg bg-white text-[11px]"
                        >
                          <option value="">Choose free unit...</option>
                          {availableFleet.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.vehicleNumber} ({a.vehicleType} - {a.city})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleManualDispatch(req.id)}
                          className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-bold"
                        >
                          Assign Now
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedRequestId(req.id)}
                        className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-[11px]"
                      >
                        Manual Dispatch
                      </button>
                    )}

                    <Link
                      to={`/emergency/track/${req.sosRef}`}
                      className="ml-auto text-teal-700 font-bold inline-flex items-center gap-0.5 hover:underline"
                    >
                      Track <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active Incidents + Hospital ED Acknowledgements Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">All SOS Incidents & Receiving Hospital Acknowledgements</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
              <tr>
                <th className="py-2 pr-3">SOS Ref</th>
                <th className="py-2 pr-3">Type / Caller</th>
                <th className="py-2 pr-3">State</th>
                <th className="py-2 pr-3">Assigned Unit</th>
                <th className="py-2 pr-3">Receiving Hospital ED</th>
                <th className="py-2 pr-3">Ack Action</th>
                <th className="py-2">Live</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(snapshot?.requests || []).slice(0, 15).map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">{r.sosRef}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-800">{r.emergencyType}</div>
                    <div className="text-[11px] text-slate-500">{r.callerName} &bull; {r.callerPhone}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px]">{r.state}</span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono">
                    {r.ambulance ? `${r.ambulance.vehicleNumber} (${r.etaMinutes ?? '?'}m)` : 'Pending'}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-800">{r.hospitalName || '—'}</div>
                    <div className="text-[10px] text-slate-500">Status: {r.hospitalAckStatus}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    {r.hospitalAckStatus === 'ACKNOWLEDGED' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => handleHospitalAck(r.id)}
                        className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-[10px] font-bold"
                      >
                        Acknowledge ED
                      </button>
                    )}
                  </td>
                  <td className="py-2.5">
                    <Link to={`/emergency/track/${r.sosRef}`} className="text-rose-700 font-bold hover:underline">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log Trail */}
      {snapshot?.recentAudits && snapshot.recentAudits.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Dispatch Audit Log Trail</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
            {snapshot.recentAudits.slice(0, 12).map((log: any) => (
              <div key={log.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-800">{log.event}</span>
                  <div className="text-slate-600">{log.details}</div>
                </div>
                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
