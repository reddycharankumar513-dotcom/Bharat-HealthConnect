import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { t, speakClinicalText, SPEECH_LANG_MAP } from '../../utils/i18n';
import { ClinicalVoiceBar } from '../../components/common/ClinicalVoiceBar';
import { Volume2 } from 'lucide-react';
import {
  PhoneCall,
  MapPin,
  ShieldAlert,
  Navigation,
  Car,
  HeartHandshake,
  AlertTriangle,
  ExternalLink,
  Compass,
  CheckCircle2,
  Droplets,
  Siren,
  Users,
  Trash2,
  Plus,
} from 'lucide-react';

const NATIONAL_HELPLINES = [
  { number: '112', service: 'National Emergency Number', description: 'Unified police, fire & medical disaster dispatch' },
  { number: '108', service: 'Emergency Ambulance (EMRI)', description: '24x7 ALS / BLS cardiac & trauma ambulance' },
  { number: '102', service: 'Maternal & Neonatal Care', description: 'Free emergency transport for pregnancy & infants' },
  { number: '1075', service: 'Health & Epidemic Helpline', description: 'MoHFW National Infectious Disease Desk' },
];

const EMERGENCY_TYPES = [
  { value: 'GENERAL_EMERGENCY', label: 'General Medical Emergency' },
  { value: 'CARDIAC', label: 'Cardiac / Chest Pain' },
  { value: 'TRAUMA_ACCIDENT', label: 'Road Accident / Severe Trauma' },
  { value: 'RESPIRATORY', label: 'Difficulty Breathing' },
  { value: 'STROKE', label: 'Stroke / Sudden Weakness' },
  { value: 'OBSTETRIC', label: 'Maternal / Obstetric' },
];

export const EmergencyPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, authUser, showToast, language } = useApp();

  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracyM: number | null; label: string; locked: boolean }>({
    lat: 17.4156,
    lng: 78.4347,
    accuracyM: null,
    label: 'Hyderabad Reference',
    locked: false,
  });
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [bloodStock, setBloodStock] = useState<any[]>([]);
  const [emergencyType, setEmergencyType] = useState('GENERAL_EMERGENCY');
  const [forSelf, setForSelf] = useState(true);
  const [recipientName, setRecipientName] = useState('');
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [dispatching, setDispatching] = useState(false);

  const [contacts, setContacts] = useState<any[]>([]);
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactRel, setNewContactRel] = useState('Family');

  const loadEmergencyResources = async (lat = coords.lat, lng = coords.lng, type = emergencyType) => {
    try {
      const [nearRes, bbRes] = await Promise.all([
        api.get(`/emergency/nearby?lat=${lat}&lng=${lng}&emergencyType=${encodeURIComponent(type)}`),
        api.get('/blood-bank/inventory'),
      ]);
      if (nearRes.success && Array.isArray(nearRes.hospitals)) setHospitals(nearRes.hospitals);
      if (bbRes.success && Array.isArray(bbRes.inventory)) setBloodStock(bbRes.inventory.slice(0, 6));
    } catch {
      // Fallback handled cleanly
    }
  };

  const loadContacts = async () => {
    if (!isAuthenticated) return;
    const res: any = await api.get('/emergency/contacts');
    if (res.success && Array.isArray(res.contacts)) {
      setContacts(res.contacts);
    }
  };

  useEffect(() => {
    loadEmergencyResources();
    if (authUser) {
      setCallerName((prev) => prev || authUser.fullName || '');
      setCallerPhone((prev) => prev || authUser.phone || '');
    }
    loadContacts();
  }, [isAuthenticated, authUser]);

  const detectGps = () => {
    if (!navigator.geolocation) {
      showToast('Browser geolocation unavailable; enter pickup address manually.', 'info');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: Math.round(pos.coords.accuracy || 20),
          label: `Live GPS (±${Math.round(pos.coords.accuracy || 20)}m)`,
          locked: true,
        };
        setCoords(next);
        loadEmergencyResources(next.lat, next.lng, emergencyType);
        showToast('Live GPS captured & verified hospitals re-ranked by clinical suitability.', 'success');
      },
      () => showToast('GPS access denied; manual pickup address fallback enabled.', 'info'),
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleDispatchSos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coords.locked && !pickupAddress.trim()) {
      showToast('Please enter pickup location or detect GPS coordinates.', 'error');
      return;
    }
    setDispatching(true);
    try {
      const res: any = await api.post('/emergency/sos', {
        callerName: callerName.trim() || 'Emergency Caller',
        callerPhone: callerPhone.trim() || 'Not Provided (112 Recommended)',
        forSelf,
        recipientName: forSelf ? null : recipientName.trim() || 'Assisted Person',
        emergencyType,
        pickupAddress: pickupAddress.trim() || `GPS ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
        lat: coords.locked ? coords.lat : null,
        lng: coords.locked ? coords.lng : null,
        gpsAccuracyM: coords.accuracyM,
        locationSource: coords.locked ? 'GPS' : 'MANUAL',
        notes: notes.trim() || null,
        severity: 'CRITICAL',
      });
      if (res.success && res.request?.sosRef) {
        if (res.request.trackingToken) {
          sessionStorage.setItem(`bhc_sos_token_${res.request.sosRef}`, String(res.request.trackingToken));
        }
        showToast(res.message || 'Emergency alerts sent to verified providers!', 'success');
        navigate(`/emergency/track/${res.request.sosRef}`);
      } else {
        showToast(res.message || 'Please call 112 / 108 directly.', 'error');
      }
    } finally {
      setDispatching(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    const res: any = await api.post('/emergency/contacts', {
      name: newContactName,
      phone: newContactPhone,
      relationship: newContactRel,
      notifyOnSos: true,
    });
    if (res.success) {
      setNewContactName('');
      setNewContactPhone('');
      showToast('Emergency contact saved for automatic SOS alerts.', 'success');
      loadContacts();
    }
  };

  const handleDeleteContact = async (id: string) => {
    await api.delete(`/emergency/contacts/${id}`);
    loadContacts();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
      {/* Critical Lightweight Banner (Zero 3D rendering) */}
      <ClinicalVoiceBar
        compact
        title={t('emergency', language)}
        defaultLanguage={language}
        text={`${t('needEmergencyHelp', language)} ${t('dial112', language)}. ${t('dial108', language)}.`}
      />
      <div className="bg-rose-700 text-white rounded-2xl p-6 sm:p-8 shadow-md">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-900/70 text-white text-xs font-bold uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4" />
              <span>Zero Login &bull; Zero Payment Gate &bull; Direct 112 / 108 Access</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              {t('needEmergencyHelp', language)}
            </h1>
            <p className="text-white text-sm sm:text-base leading-relaxed">
              For trauma, chest pain, or strokes, call <strong className="underline">112</strong> or <strong className="underline">108</strong> immediately, or send an instant SOS alert to participating ambulances below.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 w-full md:w-auto">
            <a
              href="tel:112"
              className="flex-1 md:flex-none px-6 py-4 bg-white text-rose-700 hover:bg-rose-50 font-extrabold text-base rounded-2xl shadow-sm flex items-center justify-center gap-3"
            >
              <PhoneCall className="w-6 h-6" />
              <div className="text-left">
                <span className="text-[10px] uppercase block font-bold text-rose-800">Toll Free India</span>
                <span>{t('dial112', language)}</span>
              </div>
            </a>
            <a
              href="tel:108"
              className="flex-1 md:flex-none px-6 py-4 bg-rose-900 hover:bg-rose-950 text-white font-extrabold text-base rounded-2xl border border-rose-400 flex items-center justify-center gap-3"
            >
              <Siren className="w-6 h-6" />
              <div className="text-left">
                <span className="text-[10px] uppercase block font-bold text-rose-200">EMRI Ambulance</span>
                <span>{t('dial108', language)}</span>
              </div>
            </a>
            <button
              type="button"
              onClick={() => {
                speakClinicalText(
                  `${t('needEmergencyHelp', language)} Call 112 or 108 immediately.`,
                  language,
                  1.0,
                  undefined,
                  (warn) => showToast(warn, 'info')
                );
              }}
              aria-label={`Hear emergency guidance in ${SPEECH_LANG_MAP[language]}`}
              className="px-4 py-3 bg-rose-800/80 hover:bg-rose-900 text-white font-bold text-xs rounded-2xl border border-rose-300 flex items-center gap-2"
            >
              <Volume2 className="w-4 h-4" />
              <span>{t('listenSummary', language)}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Transparent Synthetic Provider Notice */}
      <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <span>
          <strong>Provider Status Notice:</strong> Pre-seeded fleet units on this platform are labeled <strong>SYNTHETIC DEMO</strong> providers for testing and workflow verification. Real emergency dispatch requires external verified EMS provider onboarding. Always call <strong>112 / 108</strong> for urgent clinical emergencies.
        </span>
      </div>

      {/* Zero-Gate Instant Ambulance SOS Dispatch Form */}
      <div className="bg-white rounded-2xl border-2 border-rose-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Siren className="w-5 h-5 text-rose-600" />
            <h2 className="text-lg font-bold text-slate-900">{t('instantSosAlert', language)}</h2>
          </div>
          <button
            type="button"
            onClick={detectGps}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
              coords.locked ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-900 text-white border-slate-900'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>{coords.locked ? coords.label : 'Detect Live GPS Coordinates'}</span>
          </button>
        </div>

        <form onSubmit={handleDispatchSos} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setForSelf(true)}
                className={`flex-1 py-2.5 rounded-xl font-bold border ${
                  forSelf ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                For Myself
              </button>
              <button
                type="button"
                onClick={() => setForSelf(false)}
                className={`flex-1 py-2.5 rounded-xl font-bold border ${
                  !forSelf ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                For Someone Else
              </button>
            </div>

            <select
              value={emergencyType}
              aria-label="Select emergency type"
              onChange={(e) => {
                setEmergencyType(e.target.value);
                loadEmergencyResources(coords.lat, coords.lng, e.target.value);
              }}
              className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
            >
              {EMERGENCY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>

            <input
              value={callerPhone}
              onChange={(e) => setCallerPhone(e.target.value)}
              placeholder="Callback Phone (+91 ...) — optional"
              className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              value={callerName}
              onChange={(e) => setCallerName(e.target.value)}
              placeholder="Caller Name"
              className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
            />
            {!forSelf && (
              <input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Patient Name"
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
              />
            )}
            <input
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              placeholder={coords.locked ? 'Optional extra landmark note (GPS locked)' : 'Exact Street / Landmark Pickup Address'}
              className={`p-2.5 bg-slate-50 border border-slate-200 rounded-xl ${forSelf ? 'md:col-span-2' : ''}`}
            />
            <button
              type="submit"
              disabled={dispatching}
              className="p-3 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl flex items-center justify-center gap-1.5"
            >
              <Car className="w-4 h-4" />
              <span>{dispatching ? 'ALERTING PROVIDERS...' : 'SEND SOS ALERT'}</span>
            </button>
          </div>

          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Brief situation details (e.g., conscious, breathing, accident floor) — optional"
            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </form>
      </div>

      {/* National Helplines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {NATIONAL_HELPLINES.map((contact, idx) => (
          <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-rose-600">National Helpline</span>
              <h3 className="text-3xl font-extrabold text-slate-900 mt-1">{contact.number}</h3>
              <h4 className="font-bold text-sm text-slate-800 mt-1">{contact.service}</h4>
              <p className="text-xs text-slate-500 mt-1">{contact.description}</p>
            </div>
            <a
              href={`tel:${contact.number}`}
              className="w-full py-2.5 bg-slate-100 hover:bg-rose-600 hover:text-white text-slate-800 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call {contact.number}</span>
            </a>
          </div>
        ))}
      </div>

      {/* Authenticated Emergency Contacts Manager */}
      {isAuthenticated && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-teal-600" />
              Emergency Contact Notifications ({contacts.length})
            </h3>
            <span className="text-[11px] text-slate-500">Receives time-limited live tracking links automatically when you trigger SOS</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            {contacts.map((c) => (
              <div key={c.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{c.name} <span className="text-slate-500 font-normal">({c.relationship})</span></div>
                  <div className="text-slate-600 font-mono">{c.phone}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteContact(c.id)}
                  aria-label="Delete emergency contact"
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs pt-1">
            <input
              required
              placeholder="Contact Name"
              value={newContactName}
              onChange={(e) => setNewContactName(e.target.value)}
              className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
            />
            <input
              required
              placeholder="Phone (+91 ...)"
              value={newContactPhone}
              onChange={(e) => setNewContactPhone(e.target.value)}
              className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
            />
            <input
              placeholder="Relationship (Spouse/Parent)"
              value={newContactRel}
              onChange={(e) => setNewContactRel(e.target.value)}
              className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
            />
            <button type="submit" className="p-2.5 bg-slate-900 text-white font-bold rounded-xl flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Add Contact</span>
            </button>
          </form>
        </div>
      )}

      {/* Clinically Appropriate Emergency Hospitals */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-teal-600" />
            Clinically Verified Receiving Hospitals ({emergencyType.replace(/_/g, ' ')})
          </h3>
          {isAuthenticated && ['CENTRAL_ADMIN', 'HOSPITAL_ADMIN', 'AMBULANCE_OPERATOR', 'HOSPITAL_RECEPTIONIST', 'HOSPITAL_STAFF'].includes(authUser?.role || '') && (
            <Link to="/emergency/control-room" className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold">
              Open Control Room
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hospitals.map((hosp) => (
            <div key={hosp.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                    {hosp.erUnit?.traumaLevel || '24x7 Casualty'}
                  </span>
                  {hosp.clinicallyAppropriate && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                      <CheckCircle2 className="w-3 h-3" /> Clinically Matched
                    </span>
                  )}
                  {hosp.distanceKm != null && <span className="font-mono font-bold text-teal-700">{hosp.distanceKm} km away</span>}
                </div>
                <h4 className="font-bold text-base text-slate-900 mt-1">{hosp.name}</h4>
                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {hosp.address}, {hosp.city}
                </p>
                {hosp.erUnit && (
                  <div className="text-[11px] text-slate-600 mt-1.5">
                    ER Beds Free: <strong>{hosp.erUnit.erBedsAvailable}</strong> &bull; ICU Free: <strong>{hosp.erUnit.icuBedsAvailable}</strong>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <a href={`tel:${hosp.erUnit?.edDirectPhone || hosp.emergencyPhone || '108'}`} className="flex-1 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold text-center">
                  Call Trauma Desk
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hosp.name + ' ' + hosp.city)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-3 bg-slate-100 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Blood Bank Snapshot */}
      {bloodStock.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Droplets className="w-5 h-5 text-red-600" />
            Verified Blood Bank Unit Availability
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs">
            {bloodStock.map((item) => (
              <div key={item.id} className="p-3 bg-red-50/70 border border-red-200 rounded-2xl text-center">
                <div className="text-lg font-black text-red-700">{item.bloodGroup}</div>
                <div className="text-[10px] text-slate-500 font-bold">{item.component}</div>
                <div className="text-xs font-bold text-slate-900 mt-1">{item.unitsAvailable} Units</div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
            <HeartHandshake className="w-4 h-4 text-teal-600" />
            <span>Emergency blood release prioritizes critical hospital requisitions through SBTC blood banks.</span>
          </div>
        </div>
      )}
    </div>
  );
};
