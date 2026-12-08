import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { Video, MessageSquare, Send, ShieldAlert, CheckCircle2, CalendarPlus } from 'lucide-react';

export const TelemedicinePage: React.FC = () => {
  const { currentRole, isAuthenticated, showToast } = useApp();
  const [doctors, setDoctors] = useState<Array<{ id: string; fullName: string; specialty: string }>>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSession, setSelectedSession] = useState<any | null>(null);
  const [videoConfigured, setVideoConfigured] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [chatText, setChatText] = useState('');
  const [summaryText, setSummaryText] = useState('');

  const loadSessions = async () => {
    if (!isAuthenticated) return;
    const [sessRes, docRes]: any[] = await Promise.all([
      api.get('/telemedicine/sessions'),
      api.get('/appointments/doctors'),
    ]);
    if (docRes.success && Array.isArray(docRes.doctors)) {
      const normalized = docRes.doctors.map((d: any) => ({
        id: d.id,
        fullName: d.user?.fullName || d.fullName || 'Specialist',
        specialty: d.specialty || 'Medicine',
      }));
      setDoctors(normalized);
      if (normalized.length > 0 && !selectedDoctorId) setSelectedDoctorId(normalized[0].id);
    }
    if (sessRes.success && Array.isArray(sessRes.sessions)) {
      setSessions(sessRes.sessions);
      setVideoConfigured(Boolean(sessRes.videoProviderConfigured));
      if (sessRes.sessions.length > 0 && !selectedSession) {
        setSelectedSession(sessRes.sessions[0]);
      }
    }
  };

  useEffect(() => {
    loadSessions();
  }, [isAuthenticated]);

  const handleStartSession = async () => {
    const res: any = await api.post('/telemedicine/sessions', {
      doctorId: selectedDoctorId || doctors[0]?.id,
      scheduledTime: new Date().toISOString().slice(0, 16).replace('T', ' '),
    });
    if (res.success && res.session) {
      showToast('Telemedicine consultation room initialized!', 'success');
      setSelectedSession(res.session);
      loadSessions();
    } else {
      showToast(res.message || 'Unable to start consultation', 'error');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || !chatText.trim()) return;
    const res: any = await api.post(`/telemedicine/sessions/${selectedSession.id}/chat`, { text: chatText });
    if (res.success && res.session) {
      setSelectedSession(res.session);
      setChatText('');
    }
  };

  const handleComplete = async () => {
    if (!selectedSession) return;
    const res: any = await api.patch(`/telemedicine/sessions/${selectedSession.id}/complete`, {
      clinicalSummary: summaryText || 'Remote clinical review completed.',
      followUpDate: new Date(Date.now() + 7 * 86400_000).toISOString().split('T')[0],
    });
    if (res.success && res.session) {
      showToast('Telemedicine session completed!', 'success');
      setSelectedSession(res.session);
      loadSessions();
    }
  };

  const transcript: Array<{ sender: string; text: string; at: string }> = selectedSession
    ? JSON.parse(selectedSession.chatTranscriptJson || '[]')
    : [];

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Video className="w-6 h-6 text-teal-600" />
            Telemedicine Remote Consultation Hub
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Structured clinician-patient consultation room with live chat transcript, PHR sharing, and follow-up scheduling
          </p>
        </div>

        <div className="flex items-center gap-2">
          {doctors.length > 0 && currentRole === 'patient' && (
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="p-2 bg-white border border-slate-200 rounded-xl text-xs"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.specialty})
                </option>
              ))}
            </select>
          )}
          <button
            onClick={handleStartSession}
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Start Telemedicine Room</span>
          </button>
        </div>
      </div>

      {!videoConfigured && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>WebRTC Video Configuration Required:</strong> Live A/V video streaming activates when `AGORA_APP_ID` or `TWILIO_ACCOUNT_SID` is configured in the server environment. Real-time consultation messaging, shared records, and clinician summary notes are fully active below.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Consultation Rooms ({sessions.length})</h2>
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSession(s)}
              className={`w-full p-3.5 rounded-2xl border text-left text-xs transition-all ${
                selectedSession?.id === s.id ? 'bg-teal-50 border-teal-500 ring-1 ring-teal-500' : 'bg-white border-slate-200'
              }`}
            >
              <div className="font-bold text-slate-900">{s.doctorName}</div>
              <div className="text-slate-500">Patient: {s.patientName}</div>
              <div className="flex justify-between mt-1 text-[10px]">
                <span>{s.scheduledTime}</span>
                <span className="font-bold text-teal-700">{s.status}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          {selectedSession ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedSession.doctorName} ↔ {selectedSession.patientName}
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">{selectedSession.providerMode}</span>
                </div>
                <span className="px-2.5 py-1 bg-teal-50 text-teal-800 rounded-lg text-xs font-bold">{selectedSession.status}</span>
              </div>

              <div className="h-64 overflow-y-auto p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-2.5">
                {transcript.map((m, i) => (
                  <div key={i} className="p-2.5 bg-white rounded-xl border border-slate-200 text-xs">
                    <div className="flex justify-between font-bold text-slate-800 mb-0.5">
                      <span className="flex items-center gap-1">
                        <MessageSquare className="w-3 h-3 text-teal-600" />
                        {m.sender}
                      </span>
                      <span className="text-[10px] text-slate-400">{new Date(m.at).toLocaleTimeString('en-IN')}</span>
                    </div>
                    <p className="text-slate-700">{m.text}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write clinical observation or patient question..."
                  className="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
                <button type="submit" className="px-4 py-2.5 bg-teal-600 text-white rounded-xl text-xs font-bold flex items-center gap-1">
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>

              {currentRole === 'doctor' && selectedSession.status !== 'COMPLETED' && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                  <input
                    value={summaryText}
                    onChange={(e) => setSummaryText(e.target.value)}
                    placeholder="Doctor consultation summary & advice..."
                    className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                  <button
                    onClick={handleComplete}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete Consultation</span>
                  </button>
                </div>
              )}

              {selectedSession.clinicalSummary && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                  <strong>Clinical Summary:</strong> {selectedSession.clinicalSummary}
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">Select or start a Telemedicine session room.</div>
          )}
        </div>
      </div>
    </div>
  );
};
