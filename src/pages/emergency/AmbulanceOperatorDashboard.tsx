import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import {
  Siren,
  Navigation,
  PhoneCall,
  Clock,
  RefreshCw,
  Volume2,
  VolumeX,
  CheckCircle2,
  XCircle,
  MapPin,
  Power,
  ExternalLink,
} from 'lucide-react';

const TRIP_STAGES = [
  'EN_ROUTE',
  'ARRIVED_AT_PICKUP',
  'PATIENT_TRANSPORT',
  'HOSPITAL_ARRIVAL',
  'COMPLETED',
];

export const AmbulanceOperatorDashboard: React.FC = () => {
  const { authUser, isAuthenticated, showToast } = useApp();
  const [ambulances, setAmbulances] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [pendingAttempts, setPendingAttempts] = useState<any[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const lastAlertCountRef = useRef<number>(0);

  const playEmergencyBeep = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // Browser audio gesture policy ignored cleanly
    }
  };

  const loadFleet = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/emergency/ambulances');
    if (res.success) {
      setAmbulances(res.ambulances || []);
      setRequests(res.requests || []);
      const alerts = res.pendingAttempts || [];
      setPendingAttempts(alerts);
      if (soundEnabled && alerts.length > lastAlertCountRef.current) {
        playEmergencyBeep();
      }
      lastAlertCountRef.current = alerts.length;
    }
  };

  useEffect(() => {
    loadFleet();
    const baseUrl = (import.meta.env.VITE_API_URL as string) || '/api';
    const es = new EventSource(`${baseUrl}/emergency/stream?sosRef=operators`);
    const refresh = () => loadFleet();
    es.addEventListener('SOS_UPDATE', refresh);
    es.addEventListener('ESCALATED', refresh);
    es.addEventListener('AMBULANCE_ASSIGNED', refresh);
    es.addEventListener('CANCELLED', refresh);
    es.addEventListener('STAGE_CHANGED', refresh);
    return () => es.close();
  }, [isAuthenticated, soundEnabled]);

  const handleDispatchResponse = async (attemptId: string, action: 'ACCEPT' | 'DECLINE') => {
    setBusyId(attemptId);
    try {
      const res: any = await api.post(`/emergency/dispatch/${attemptId}/respond`, {
        action,
        reason: action === 'DECLINE' ? 'Unit unavailable / Busy on scene' : undefined,
      });
      if (res.success) {
        showToast(
          action === 'ACCEPT'
            ? 'Atomic dispatch confirmed! Navigate to pickup now.'
            : 'Alert declined — automatically escalated to next nearest unit.',
          action === 'ACCEPT' ? 'success' : 'info'
        );
        loadFleet();
      } else {
        showToast(res.message || 'Could not process dispatch response.', 'error');
      }
    } finally {
      setBusyId(null);
    }
  };

  const toggleOnline = async (amb: any) => {
    const res: any = await api.patch(`/emergency/ambulances/${amb.id}/status`, {
      isOnline: !amb.isOnline,
      status: !amb.isOnline ? 'AVAILABLE' : 'OFF_DUTY',
    });
    if (res.success) {
      showToast(`${amb.vehicleNumber} is now ${!amb.isOnline ? 'ONLINE' : 'OFFLINE'}`, 'success');
      loadFleet();
    }
  };

  const updateSosStatus = async (requestId: string, status: string) => {
    setBusyId(requestId);
    try {
      const res: any = await api.patch(`/emergency/requests/${requestId}/status`, { status });
      if (res.success) {
        showToast(`Trip stage set to ${status.replace(/_/g, ' ')}`, 'success');
        loadFleet();
      }
    } finally {
      setBusyId(null);
    }
  };

  const sendLiveGps = (amb: any, simulateToward?: { lat: number; lng: number } | null) => {
    if (simulateToward) {
      // Clearly labeled synthetic simulation step moving 30% closer to pickup
      const nextLat = amb.lat + (simulateToward.lat - amb.lat) * 0.35;
      const nextLng = amb.lng + (simulateToward.lng - amb.lng) * 0.35;
      api.post('/emergency/location', {
        ambulanceId: amb.id,
        lat: nextLat,
        lng: nextLng,
        accuracyM: 8,
        speedKmph: 42,
        source: 'SYNTHETIC_SIMULATOR',
      }).then((r: any) => {
        if (r.success) {
          showToast(`Simulated GPS step broadcast (${nextLat.toFixed(4)}, ${nextLng.toFixed(4)})`, 'info');
          loadFleet();
        }
      });
      return;
    }

    if (!navigator.geolocation) {
      showToast('Browser GPS unavailable — use synthetic movement test button if testing.', 'info');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res: any = await api.post('/emergency/location', {
          ambulanceId: amb.id,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: Math.round(pos.coords.accuracy || 15),
          source: 'OPERATOR_GPS',
        });
        if (res.success) {
          showToast('Operator GPS telemetry updated.', 'success');
          loadFleet();
        }
      },
      () => showToast('GPS permission denied by browser.', 'error')
    );
  };

  const activeTrips = requests.filter((r) =>
    ['AMBULANCE_ASSIGNED', 'EN_ROUTE', 'ARRIVED_AT_PICKUP', 'PATIENT_TRANSPORT', 'HOSPITAL_ARRIVAL'].includes(r.state)
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Lightweight Command Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2.5 py-0.5 rounded bg-rose-600 text-white font-black uppercase tracking-wider">
              108 / ALS Operator Console
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold">
              Demo Fleet Mode Supported
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Ambulance Operator Dispatch Hub</h1>
          <p className="text-xs text-slate-300">
            {authUser?.fullName || 'Fleet Operator'} &bull; Atomic dispatch acceptance, live GPS telemetry & hospital handoff
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playEmergencyBeep();
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
              soundEnabled ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{soundEnabled ? 'Alert Sound ON' : 'Muted'}</span>
          </button>
          <button type="button" onClick={loadFleet} className="p-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-white">
            <RefreshCw className="w-4 h-4" />
          </button>
          <Link to="/emergency/control-room" className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5">
            <span>Control Room</span>
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Incoming Alerts" value={pendingAttempts.length} subtitle="Awaiting accept / decline" icon={<Siren className="w-5 h-5 text-rose-600" />} iconBgColor="bg-rose-50" />
        <StatCard title="Active Trips" value={activeTrips.length} subtitle="Confirmed dispatches" icon={<Navigation className="w-5 h-5 text-emerald-600" />} iconBgColor="bg-emerald-50" />
        <StatCard title="Online Units" value={ambulances.filter((a) => a.isOnline).length} subtitle={`of ${ambulances.length} fleet units`} icon={<Clock className="w-5 h-5 text-teal-600" />} iconBgColor="bg-teal-50" />
        <StatCard title="Helpline Bridge" value="112 / 108" subtitle="Toll-free escalation" icon={<PhoneCall className="w-5 h-5 text-sky-600" />} iconBgColor="bg-sky-50" />
      </div>

      {/* Incoming Dispatch Alerts */}
      <div className="bg-white rounded-2xl border-2 border-rose-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Siren className={`w-5 h-5 text-rose-600 ${pendingAttempts.length > 0 ? 'animate-pulse' : ''}`} />
            Incoming Emergency Dispatch Alerts ({pendingAttempts.length})
          </h2>
        </div>

        {pendingAttempts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No unacknowledged dispatch alerts right now.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingAttempts.map((att) => (
              <div key={att.id} className="p-4 rounded-2xl bg-rose-50 border border-rose-300 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-rose-800">{att.request?.sosRef} &bull; #{att.attemptRank}</span>
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]">
                    {att.request?.emergencyType}
                  </span>
                </div>
                <div className="font-bold text-slate-900">
                  Target Unit: {att.ambulance?.vehicleNumber} ({att.ambulance?.vehicleType})
                </div>
                <div className="text-slate-700">
                  <strong>Pickup:</strong> {att.request?.pickupAddress}
                </div>
                <div className="text-slate-600">
                  <strong>Est. Distance/ETA:</strong> {att.distanceKm ?? '?'} km &bull; {att.etaMinutes ?? '?'} mins ({att.etaSource})
                </div>
                <div className="text-slate-600">
                  <strong>Hospital Dest:</strong> {att.request?.hospitalName || 'TBD'}
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyId === att.id}
                    onClick={() => handleDispatchResponse(att.id, 'ACCEPT')}
                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ACCEPT DISPATCH</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === att.id}
                    onClick={() => handleDispatchResponse(att.id, 'DECLINE')}
                    className="px-4 py-2.5 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold rounded-xl flex items-center justify-center gap-1"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Decline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Confirmed Trips + Fleet Units */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Active Emergency Trips & Lifecycle</h2>
          {activeTrips.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No active assigned trips right now.</p>
          ) : (
            activeTrips.map((r) => (
              <div key={r.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-2.5">
                <div className="flex justify-between font-bold">
                  <span className="text-rose-800 font-mono">{r.sosRef} ({r.ambulance?.vehicleNumber})</span>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded">{r.state}</span>
                </div>
                <div className="text-slate-900 font-bold">{r.callerName} ({r.callerPhone})</div>
                <div className="text-slate-600">Pickup: {r.pickupAddress} &bull; Dest: {r.hospitalName || 'Assigned ED'}</div>

                <div className="flex flex-wrap gap-1.5">
                  {r.lat != null && r.lng != null && (
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}&travelmode=driving`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 bg-sky-600 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" /> Navigate <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {r.ambulance && (
                    <>
                      <button
                        type="button"
                        onClick={() => sendLiveGps(r.ambulance, null)}
                        className="px-2.5 py-1.5 bg-teal-600 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3" /> Live GPS Ping
                      </button>
                      {r.lat != null && r.lng != null && (
                        <button
                          type="button"
                          onClick={() => sendLiveGps(r.ambulance, { lat: r.lat, lng: r.lng })}
                          className="px-2.5 py-1.5 bg-amber-600 text-white rounded-lg text-[10px] font-bold"
                        >
                          Simulate Route Step (Demo)
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200">
                  {TRIP_STAGES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => updateSosStatus(r.id, st)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                        r.state === st ? 'bg-rose-600 text-white' : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Fleet Online Duty & Capabilities */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Fleet Availability & Capabilities</h2>
          {ambulances.map((a) => {
            let caps: string[] = [];
            try {
              caps = JSON.parse(a.capabilitiesJson || '[]');
            } catch {
              caps = [];
            }
            return (
              <div key={a.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-slate-900 flex items-center gap-2">
                      <span>{a.vehicleNumber} ({a.vehicleType})</span>
                      {a.isSynthetic && (
                        <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px]">SYNTHETIC</span>
                      )}
                    </div>
                    <div className="text-slate-500">
                      {a.driverName} ({a.driverPhone}) &bull; {a.city}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleOnline(a)}
                      className={`px-2.5 py-1.5 rounded-xl font-bold inline-flex items-center gap-1 ${
                        a.isOnline ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>{a.isOnline ? 'ONLINE' : 'OFFLINE'}</span>
                    </button>
                  </div>
                </div>
                {caps.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {caps.map((c) => (
                      <span key={c} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[10px] font-semibold">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
