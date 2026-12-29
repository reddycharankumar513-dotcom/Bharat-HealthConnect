import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Siren, PhoneCall, MapPin, Navigation, X, AlertTriangle, ShieldAlert, CheckCircle2, UserCheck } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

export const triggerOpenSosModal = () => {
  window.dispatchEvent(new CustomEvent('bharat-open-sos'));
};

const EMERGENCY_TYPES = [
  { value: 'GENERAL_EMERGENCY', label: 'General Medical Emergency' },
  { value: 'CARDIAC', label: 'Cardiac / Chest Pain' },
  { value: 'TRAUMA_ACCIDENT', label: 'Road Accident / Severe Trauma' },
  { value: 'RESPIRATORY', label: 'Breathing Difficulty / Asthma' },
  { value: 'STROKE', label: 'Stroke / Sudden Weakness' },
  { value: 'OBSTETRIC', label: 'Pregnancy / Maternal Care' },
];

export const GlobalSosWidget: React.FC = () => {
  const navigate = useNavigate();
  const { authUser, showToast } = useApp();

  const [open, setOpen] = useState(false);
  const [forSelf, setForSelf] = useState(true);
  const [emergencyType, setEmergencyType] = useState('GENERAL_EMERGENCY');
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracyM: number | null; status: 'DETECTING' | 'LOCKED' | 'UNAVAILABLE' }>({
    lat: 17.4156,
    lng: 78.4347,
    accuracyM: null,
    status: 'UNAVAILABLE',
  });
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<string>('');
  const countdownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener('bharat-open-sos', handler);
    return () => window.removeEventListener('bharat-open-sos', handler);
  }, []);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setGps((prev) => ({ ...prev, status: 'UNAVAILABLE' }));
      return;
    }
    setGps((prev) => ({ ...prev, status: 'DETECTING' }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: Math.round(pos.coords.accuracy || 25),
          status: 'LOCKED',
        });
      },
      () => {
        setGps((prev) => ({ ...prev, status: 'UNAVAILABLE' }));
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
    );
  };

  useEffect(() => {
    if (!open) return;
    idempotencyRef.current = `sos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (authUser) {
      setCallerName((prev) => prev || authUser.fullName || '');
      setCallerPhone((prev) => prev || authUser.phone || '');
    }
    detectLocation();
  }, [open, authUser]);

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) window.clearInterval(countdownTimerRef.current);
    };
  }, []);

  const executeSosDispatch = async (skipGrace = false) => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSec(null);

    if (gps.status !== 'LOCKED' && !pickupAddress.trim()) {
      showToast('Share manual address or enable GPS so responders can find you, or call 112 / 108 now.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        callerName: callerName.trim() || 'Emergency Caller',
        callerPhone: callerPhone.trim() || 'Not Provided (112 Recommended)',
        forSelf,
        recipientName: forSelf ? null : recipientName.trim() || 'Assisted Patient',
        emergencyType,
        pickupAddress: pickupAddress.trim() || `GPS ${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}`,
        lat: gps.status === 'LOCKED' ? gps.lat : null,
        lng: gps.status === 'LOCKED' ? gps.lng : null,
        gpsAccuracyM: gps.accuracyM,
        locationSource: gps.status === 'LOCKED' ? 'GPS' : 'MANUAL',
        severity: 'CRITICAL',
        skipCancelGrace: skipGrace,
        idempotencyKey: idempotencyRef.current,
      };
      const res: any = await api.post('/emergency/sos', payload);
      if (res.success && res.request?.sosRef) {
        if (res.request.trackingToken) {
          sessionStorage.setItem(`bhc_sos_token_${res.request.sosRef}`, String(res.request.trackingToken));
        }
        setOpen(false);
        showToast(res.message || 'Emergency alerts sent to verified providers!', 'success');
        navigate(`/emergency/track/${res.request.sosRef}`);
      } else {
        showToast(res.message || 'Please dial 112 / 108 immediately.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startCountdownDispatch = () => {
    if (gps.status !== 'LOCKED' && !pickupAddress.trim()) {
      showToast('Enter pickup landmark/address or tap Retry GPS first.', 'error');
      return;
    }
    setCountdownSec(5);
    let remaining = 5;
    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        executeSosDispatch(true);
      } else {
        setCountdownSec(remaining);
      }
    }, 1000);
  };

  const cancelCountdown = () => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSec(null);
    showToast('Accidental SOS activation cancelled.', 'info');
  };

  return (
    <>
      {/* Prominent Mobile Floating Red SOS Action (always visible on small viewports; Navbar handles desktop/header) */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open Emergency SOS Dispatch"
        className="fixed bottom-5 left-5 z-40 sm:hidden flex items-center gap-2 px-4 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-black text-xs tracking-wider shadow-lg border-2 border-white focus:outline-none focus:ring-4 focus:ring-rose-300"
      >
        <Siren className="w-4 h-4 animate-pulse" />
        <span>SOS 108</span>
      </button>

      {/* Lightweight Zero-Login Zero-Payment SOS Modal (strictly NO 3D effects) */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Emergency SOS Dispatch Modal"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border-2 border-rose-500 shadow-2xl overflow-hidden my-auto">
            {/* Emergency Header */}
            <div className="bg-rose-600 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Siren className="w-6 h-6 animate-pulse flex-shrink-0" />
                <div>
                  <h2 className="text-base sm:text-lg font-black tracking-tight">EMERGENCY SOS DISPATCH</h2>
                  <p className="text-[11px] text-rose-100">No login or payment required • Immediate alert</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelCountdown();
                  setOpen(false);
                }}
                aria-label="Close SOS Modal"
                className="p-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              {/* Direct National Helpline Bridge */}
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href="tel:112"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs"
                >
                  <PhoneCall className="w-4 h-4 text-rose-400" />
                  <span>Call 112 National</span>
                </a>
                <a
                  href="tel:108"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-bold rounded-xl text-xs"
                >
                  <PhoneCall className="w-4 h-4 text-rose-600" />
                  <span>Call 108 Ambulance</span>
                </a>
              </div>

              {/* Demo Mode Safety Notice */}
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  Registered fleet providers on this environment are labeled <strong>Synthetic Demo Providers</strong> unless verified live 108 EMRI credentials are connected. Always call <strong>112 / 108</strong> in a life-threatening emergency.
                </span>
              </div>

              {/* Countdown Active Confirmation Screen */}
              {countdownSec !== null ? (
                <div className="p-5 rounded-2xl bg-rose-50 border-2 border-rose-400 text-center space-y-3">
                  <div className="text-4xl font-black text-rose-700 tabular-nums">{countdownSec}</div>
                  <p className="text-xs font-bold text-rose-900">
                    Alerting verified ambulance operators & receiving emergency units...
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => executeSosDispatch(true)}
                      disabled={submitting}
                      className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl text-xs"
                    >
                      DISPATCH IMMEDIATELY
                    </button>
                    <button
                      type="button"
                      onClick={cancelCountdown}
                      className="flex-1 py-3 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold rounded-xl text-xs"
                    >
                      Cancel Accidental SOS
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* For Self / Another Person */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setForSelf(true)}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border ${
                        forSelf ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      For Myself
                    </button>
                    <button
                      type="button"
                      onClick={() => setForSelf(false)}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border ${
                        !forSelf ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      For Another Person
                    </button>
                  </div>

                  {/* GPS Location Status */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className={`w-4 h-4 flex-shrink-0 ${gps.status === 'LOCKED' ? 'text-emerald-600' : 'text-amber-600'}`} />
                      <div className="truncate">
                        {gps.status === 'LOCKED' ? (
                          <span className="font-semibold text-slate-800">
                            GPS Locked: {gps.lat.toFixed(4)}, {gps.lng.toFixed(4)} {gps.accuracyM ? `(±${gps.accuracyM}m)` : ''}
                          </span>
                        ) : gps.status === 'DETECTING' ? (
                          <span className="text-slate-600 font-medium">Requesting GPS location permission...</span>
                        ) : (
                          <span className="text-amber-800 font-medium">GPS unavailable — enter pickup address below</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={detectLocation}
                      className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-slate-100 flex-shrink-0"
                    >
                      <Navigation className="w-3 h-3 inline mr-1" />
                      GPS
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Emergency Type</label>
                      <select
                        value={emergencyType}
                        onChange={(e) => setEmergencyType(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs font-medium bg-white"
                      >
                        {EMERGENCY_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Callback Phone</label>
                      <input
                        type="tel"
                        placeholder="+91 98XXXXXXXX (optional)"
                        value={callerPhone}
                        onChange={(e) => setCallerPhone(e.target.value)}
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>

                  {!forSelf && (
                    <input
                      type="text"
                      placeholder="Patient / Person in distress name (optional)"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                    />
                  )}

                  <input
                    type="text"
                    placeholder="Manual pickup landmark / street / floor (required if GPS unavailable)"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  />

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <button
                      type="button"
                      onClick={startCountdownDispatch}
                      disabled={submitting}
                      className="flex-1 py-3.5 px-4 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white font-black rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      <span>{submitting ? 'SENDING ALERT...' : 'ACTIVATE EMERGENCY SOS'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Zero payment gate
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigate('/emergency');
                      }}
                      className="font-bold text-teal-700 hover:underline flex items-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Full Emergency Hub & Contacts
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
