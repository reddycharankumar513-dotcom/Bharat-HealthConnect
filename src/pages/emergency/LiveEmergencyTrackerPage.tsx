import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Siren,
  PhoneCall,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  ShieldCheck,
  Copy,
  RefreshCw,
  XCircle,
  Ambulance as AmbulanceIcon,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { subscribeEmergencyRequestFirestore } from '../../services/firebase';
import { LightweightEmergencyMap } from '../../components/emergency/LightweightEmergencyMap';

const TIMELINE_STEPS = [
  { key: 'SOS_ACTIVATED', label: 'SOS Activated' },
  { key: 'LOCATION_CAPTURED', label: 'Location Captured' },
  { key: 'SEARCHING_AMBULANCES', label: 'Searching Units' },
  { key: 'PROVIDERS_ALERTED', label: 'Providers Alerted' },
  { key: 'AMBULANCE_ASSIGNED', label: 'Ambulance Assigned' },
  { key: 'EN_ROUTE', label: 'En Route' },
  { key: 'ARRIVED_AT_PICKUP', label: 'Arrived Pickup' },
  { key: 'PATIENT_TRANSPORT', label: 'Patient Transport' },
  { key: 'HOSPITAL_ARRIVAL', label: 'Hospital Arrival' },
  { key: 'COMPLETED', label: 'Completed' },
];

export const LiveEmergencyTrackerPage: React.FC = () => {
  const { sosRef, token } = useParams<{ sosRef?: string; token?: string }>();
  const { showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any | null>(null);
  const [shareData, setShareData] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadTracker = async () => {
    try {
      if (token) {
        const res: any = await api.get(`/emergency/share/${token}`);
        if (res.success && res.shareView) {
          setShareData(res.shareView);
          setErrorMsg(null);
        } else {
          setErrorMsg(res.message || 'Shared tracking link unavailable.');
        }
      } else if (sosRef) {
        const storedTok = sessionStorage.getItem(`bhc_sos_token_${sosRef}`);
        const res: any = await api.get(
          `/emergency/track/${sosRef}`,
          storedTok ? { 'X-SOS-Token': storedTok } : undefined
        );
        if (res.success && res.request) {
          setData(res.request);
          setErrorMsg(null);
        } else {
          setErrorMsg(res.message || 'SOS request not found.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTracker();
  }, [sosRef, token]);

  // Real-time SSE + Firestore listener + 8s safety refresh
  useEffect(() => {
    const refKey = sosRef || shareData?.sosRef;
    if (!refKey) return;

    const baseUrl = (import.meta.env.VITE_API_URL as string) || '/api';
    const es = new EventSource(`${baseUrl}/emergency/stream?sosRef=${encodeURIComponent(refKey)}`);
    const onUpdate = () => loadTracker();
    es.addEventListener('SOS_UPDATE', onUpdate);
    es.addEventListener('AMBULANCE_ASSIGNED', onUpdate);
    es.addEventListener('STAGE_CHANGED', onUpdate);
    es.addEventListener('GPS_UPDATE', onUpdate);
    es.addEventListener('HOSPITAL_ACK', onUpdate);
    es.addEventListener('ESCALATED', onUpdate);
    es.addEventListener('CANCELLED', onUpdate);
    es.addEventListener('NO_AMBULANCE_AVAILABLE', onUpdate);

    let unsubFirestore = () => {};
    if (data?.id) {
      unsubFirestore = subscribeEmergencyRequestFirestore(data.id, () => loadTracker());
    }

    const poll = window.setInterval(loadTracker, 10000);
    return () => {
      es.close();
      unsubFirestore();
      window.clearInterval(poll);
    };
  }, [sosRef, shareData?.sosRef, data?.id]);

  const handleCancelSos = async () => {
    if (!data?.sosRef) return;
    setCancelling(true);
    try {
      const storedTok = sessionStorage.getItem(`bhc_sos_token_${data.sosRef}`);
      const res: any = await api.post(
        `/emergency/sos/${data.sosRef}/cancel`,
        { reason: 'Cancelled from live tracker by caller' },
        storedTok ? { 'X-SOS-Token': storedTok } : undefined
      );
      if (res.success) {
        showToast('Emergency SOS cancelled cleanly.', 'info');
        loadTracker();
      } else {
        showToast(res.message || 'Could not cancel request.', 'error');
      }
    } finally {
      setCancelling(false);
    }
  };

  const copyShareUrl = () => {
    if (!data?.trackingToken) return;
    const url = `${window.location.origin}/emergency/share/${data.trackingToken}`;
    navigator.clipboard?.writeText(url);
    showToast('Time-limited emergency contact tracking link copied.', 'success');
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-center py-16 text-sm text-slate-600">
        Loading real-time emergency dispatch tracker...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="max-w-2xl mx-auto p-6 my-8 bg-white rounded-2xl border border-rose-200 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-600 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">{errorMsg}</h2>
        <div className="flex justify-center gap-3">
          <a href="tel:112" className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold">
            Call 112 Now
          </a>
          <Link to="/emergency" className="px-4 py-2 bg-slate-100 text-slate-800 rounded-xl text-xs font-bold">
            Back to Emergency Hub
          </Link>
        </div>
      </div>
    );
  }

  // Normalize render view whether full requester view OR minimal-PHI emergency contact share view
  const activeState = data?.state || shareData?.state || 'SOS_ACTIVATED';
  const refCode = data?.sosRef || shareData?.sosRef;
  const activeStepIdx = TIMELINE_STEPS.findIndex((s) => s.key === activeState);
  const isConfirmedDispatch = ['AMBULANCE_ASSIGNED', 'EN_ROUTE', 'ARRIVED_AT_PICKUP', 'PATIENT_TRANSPORT', 'HOSPITAL_ARRIVAL', 'COMPLETED'].includes(activeState);
  const isNoAmbulance = activeState === 'NO_AMBULANCE_AVAILABLE' || activeState === 'DISPATCH_FAILURE';
  const isCancelled = activeState === 'CANCELLED';

  const pickupLat = data ? data.lat : shareData?.pickupLat;
  const pickupLng = data ? data.lng : shareData?.pickupLng;
  const ambLat = data ? data.ambulance?.lat : shareData?.ambulanceLat;
  const ambLng = data ? data.ambulance?.lng : shareData?.ambulanceLng;
  const etaMin = data ? data.etaMinutes : shareData?.etaMinutes;
  const etaSrc = data ? data.etaSource : shareData?.etaSource;
  const locationSharingActive = data ? Boolean(data.locationSharingActive) : Boolean(shareData?.locationSharingActive);

  let capabilities: string[] = [];
  try {
    capabilities = data?.ambulance?.capabilitiesJson ? JSON.parse(data.ambulance.capabilitiesJson) : [];
  } catch {
    capabilities = [];
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      {/* Live Status Header Banner */}
      <div
        className={`rounded-2xl p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isCancelled
            ? 'bg-slate-800'
            : isNoAmbulance
              ? 'bg-amber-700'
              : isConfirmedDispatch
                ? 'bg-emerald-800'
                : 'bg-rose-700'
        }`}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 font-mono font-bold">{refCode}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-white text-slate-900 font-black uppercase">
              {activeState.replace(/_/g, ' ')}
            </span>
            {token && (
              <span className="px-2.5 py-0.5 rounded-full bg-sky-950/60 text-sky-100 font-semibold">
                Emergency Contact Minimal-PHI View
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
            <Siren className="w-5 h-5 animate-pulse" />
            {isCancelled
              ? 'Emergency SOS Cancelled'
              : isNoAmbulance
                ? 'No Operator Responded — Call 112 or 108 Immediately'
                : isConfirmedDispatch
                  ? 'Ambulance Dispatch Confirmed & Active'
                  : 'Providers Alerted — Awaiting Operator Confirmation'}
          </h1>
          <p className="text-xs text-white/85">
            {isConfirmedDispatch
              ? 'An ambulance operator has atomically accepted this dispatch.'
              : isNoAmbulance
                ? 'Dial national emergency numbers 112 / 108 directly below while control room escalates.'
                : 'Alert notifications have been sent to eligible nearby ambulance operators. Confirmation is pending — this screen does not claim confirmed dispatch until accepted.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a href="tel:112" className="px-3.5 py-2 bg-white text-rose-700 font-black rounded-xl text-xs flex items-center gap-1.5">
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Call 112</span>
          </a>
          <a href="tel:108" className="px-3.5 py-2 bg-rose-950/60 border border-white/30 text-white font-bold rounded-xl text-xs flex items-center gap-1.5">
            <PhoneCall className="w-3.5 h-3.5" />
            <span>108</span>
          </a>
          <button
            type="button"
            onClick={loadTracker}
            aria-label="Refresh status"
            className="p-2 bg-white/15 hover:bg-white/25 rounded-xl text-white"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Emergency State Timeline */}
      {!isCancelled && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
          <div className="text-xs font-bold text-slate-700 mb-3">Emergency Dispatch Timeline</div>
          <div className="flex items-center justify-between gap-2 min-w-[680px]">
            {TIMELINE_STEPS.map((step, idx) => {
              const done = activeStepIdx >= idx || (activeStepIdx === -1 && idx <= 3 && !isNoAmbulance);
              const current = activeState === step.key;
              return (
                <div key={step.key} className="flex-1 flex flex-col items-center text-center">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black border ${
                      current
                        ? 'bg-rose-600 text-white border-rose-600 ring-4 ring-rose-100'
                        : done
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-100 text-slate-400 border-slate-200'
                    }`}
                  >
                    {done ? '✓' : idx + 1}
                  </div>
                  <span className={`mt-1.5 text-[10px] font-semibold leading-tight ${current ? 'text-rose-700 font-bold' : done ? 'text-slate-800' : 'text-slate-400'}`}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left 2 cols: Map + Dispatch Attempts */}
        <div className="lg:col-span-2 space-y-5">
          <LightweightEmergencyMap
            pickupLat={pickupLat}
            pickupLng={pickupLng}
            ambulanceLat={ambLat}
            ambulanceLng={ambLng}
            ambulanceLabel={data?.ambulance?.vehicleNumber || 'Ambulance'}
            hospitalName={data?.hospitalName || shareData?.hospitalName}
            gpsAccuracyM={data?.ambulance?.gpsAccuracyM ?? data?.gpsAccuracyM ?? shareData?.gpsAccuracyM}
            lastUpdatedAt={data?.ambulance?.lastGpsAt || data?.updatedAt || shareData?.lastUpdatedAt}
            locationSharingActive={locationSharingActive}
            locationSource={data?.ambulance?.locationSource}
          />

          {/* ETA & Operator Alerts Summary */}
          {data?.dispatchAttempts && data.dispatchAttempts.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Provider Dispatch Attempts ({data.dispatchAttempts.length})</h3>
              <div className="space-y-2">
                {data.dispatchAttempts.map((att: any) => (
                  <div key={att.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono font-bold text-slate-900">#{att.attemptRank} {att.ambulance?.vehicleNumber}</span>
                      <span className="ml-2 text-slate-500">({att.ambulance?.vehicleType})</span>
                      {att.ambulance?.isSynthetic && (
                        <span className="ml-2 px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px] font-bold">
                          SYNTHETIC DEMO
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-slate-600">
                        {att.etaMinutes != null ? `Est. ${att.etaMinutes} min (${att.etaSource})` : 'Calculating ETA'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          att.status === 'ACCEPTED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : att.status === 'ALERTED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {att.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right col: Confirmed Driver / Hospital ED / Actions */}
        <div className="space-y-4">
          {/* ETA Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 font-bold uppercase">
              <span>Estimated Arrival</span>
              <Clock className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-3xl font-black text-slate-900">
              {etaMin != null ? `${etaMin} mins` : isConfirmedDispatch ? 'Calculating...' : 'Awaiting Accept'}
            </div>
            <div className="text-[11px] text-slate-500">
              {etaSrc === 'GOOGLE_ROUTES_API'
                ? 'Source: Live Google Maps Routes API'
                : etaMin != null
                  ? 'Source: Distance Haversine Estimate (set GOOGLE_MAPS_SERVER_API_KEY for traffic ETA)'
                  : 'Operator confirmation triggers live GPS & ETA updates.'}
            </div>
          </div>

          {/* Assigned Ambulance & Driver Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <AmbulanceIcon className="w-4 h-4 text-rose-600" />
                Ambulance Details
              </h3>
              {data?.ambulance?.isSyntheticDemo && (
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">DEMO PROVIDER</span>
              )}
            </div>

            {data?.ambulance ? (
              <div className="text-xs space-y-2">
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div className="font-mono font-black text-emerald-900 text-sm">{data.ambulance.vehicleNumber}</div>
                  <div className="text-emerald-800">{data.ambulance.providerName}</div>
                </div>
                <div><strong>Driver:</strong> {data.ambulance.driverName}</div>
                <div>
                  <strong>Contact:</strong>{' '}
                  <a href={`tel:${data.ambulance.driverPhone}`} className="text-teal-700 font-bold underline">
                    {data.ambulance.driverPhone}
                  </a>
                </div>
                {capabilities.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {capabilities.map((c) => (
                      <span key={c} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No operator has confirmed assignment yet. You will see confirmed driver details here immediately upon acceptance.
              </p>
            )}
          </div>

          {/* Receiving Hospital ED Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-teal-600" />
              Receiving Hospital Emergency Dept
            </h3>
            <div className="font-bold text-slate-800">{data?.hospitalName || shareData?.hospitalName || 'Selecting clinically suitable ER...'}</div>
            <div className="flex items-center gap-1.5">
              {(data?.hospitalAckStatus || shareData?.hospitalAckStatus) === 'ACKNOWLEDGED' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Hospital ED Acknowledged {data?.hospitalAckBy ? `(${data.hospitalAckBy})` : ''}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Hospital ED Alert Sent (Status: {data?.hospitalAckStatus || shareData?.hospitalAckStatus || 'PENDING'})
                </span>
              )}
            </div>
          </div>

          {/* Share & Cancel Controls (Requester View Only) */}
          {!token && data && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              {data.trackingToken && (
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Time-Limited Share Link</span>
                </button>
              )}

              {!['COMPLETED', 'CANCELLED', 'PATIENT_TRANSPORT', 'HOSPITAL_ARRIVAL'].includes(data.state) && (
                <button
                  type="button"
                  onClick={handleCancelSos}
                  disabled={cancelling}
                  className="w-full py-2.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{cancelling ? 'Cancelling...' : 'Cancel SOS Request'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
