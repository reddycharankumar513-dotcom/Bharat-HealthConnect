import React, { Suspense, lazy, useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import type { VoiceOrbState } from '../../components/3d/VoiceOrb3DCanvas';

const VoiceOrb3DCanvas = lazy(() =>
  import('../../components/3d/VoiceOrb3DCanvas').then((m) => ({
    default: m.VoiceOrb3DCanvas,
  }))
);
import {
  Bot,
  Send,
  Mic,
  MicOff,
  Plus,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Sparkles,
  Upload,
  Volume2,
  Activity,
  Database,
  BookOpen,
  ThumbsUp,
  ThumbsDown,
  Play,
  Siren,
  Cpu,
  Square,
  Network,
  Maximize2,
  Minimize2,
} from 'lucide-react';

const ROLE_PROMPTS: Record<string, string[]> = {
  patient: [
    'I have mild fever and cough for 2 days, which specialist should I consult?',
    'Analyze my lab report or check hemoglobin & glucose reference ranges',
    'Book an appointment with a Cardiology doctor tomorrow',
    'Search Dolo 650 availability and prices across nearby pharmacies',
    'Schedule a follow-up reminder for my upcoming checkup',
  ],
  doctor: [
    'Summarize active OPD appointments and consented patient records',
    'Review medical imaging clinician review queue status',
    'Check hospital bed and ICU capacity before inpatient admission',
  ],
  hospital: [
    'Summarize live hospital bed availability, ICU free beds, queues and OT schedules',
    'Identify hospital operational bottlenecks and admission backlog',
  ],
  pharmacy: [
    'Audit pharmacy inventory batches, expiring stock and low-stock reorders',
    'Check online medicine orders queue awaiting pharmacist review',
  ],
  pharmacy_admin: [
    'Audit pharmacy inventory batches, expiring stock and propose reorder PO',
  ],
  laboratory: [
    'List current diagnostic test bookings and sample collection stages',
  ],
  lab_staff: [
    'Check active diagnostic lab bookings and pending sample processing',
  ],
  admin: [
    'Summarize Central Platform KPIs, pending provider verifications and AI telemetry',
  ],
};

export const MultiAgentAssistantPage: React.FC = () => {
  const { currentRole, language, setLanguage, isAuthenticated, showToast } = useApp();

  const [tab, setTab] = useState<'chat' | 'agents' | 'privacy' | 'monitoring'>('chat');
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [consents, setConsents] = useState<any[]>([]);
  const [monitoring, setMonitoring] = useState<any | null>(null);
  const [evalReport, setEvalReport] = useState<any | null>(null);

  const [input, setInput] = useState('');
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [connectingMic, setConnectingMic] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceFullscreen, setVoiceFullscreen] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [rawLabText, setRawLabText] = useState('');
  const [showLabAttach, setShowLabAttach] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopWebAudioMonitor = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioStreamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setAudioLevel(0);
  };

  useEffect(() => {
    return () => stopWebAudioMonitor();
  }, []);

  const loadWorkspace = async () => {
    if (!isAuthenticated) return;
    try {
      const [convRes, appRes, agRes, modRes, conRes]: any[] = await Promise.all([
        api.get('/ai/conversations'),
        api.get('/ai/approvals'),
        api.get('/ai/agents'),
        api.get('/ai/models'),
        api.get('/ai/consents'),
      ]);
      if (convRes.success) {
        setConversations(convRes.conversations || []);
        if (!activeConvId && convRes.conversations?.length > 0) {
          setActiveConvId(convRes.conversations[0].id);
          setMessages(convRes.conversations[0].messages || []);
        }
      }
      if (appRes.success) setApprovals(appRes.approvals || []);
      if (agRes.success) setAgents(agRes.agents || []);
      if (modRes.success) setModels(modRes.capabilities || []);
      if (conRes.success) setConsents(conRes.consents || []);

      if (currentRole === 'admin' || currentRole === 'hospital') {
        const monRes: any = await api.get('/ai/monitoring');
        if (monRes.success) setMonitoring(monRes);
      }
    } catch {
      // Keep UI responsive
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [isAuthenticated, currentRole]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamStatus]);

  const handleSelectConversation = (conv: any) => {
    setActiveConvId(conv.id);
    setMessages(conv.messages || []);
  };

  const handleNewConversation = async () => {
    const res: any = await api.post('/ai/conversations', { title: 'New Multi-Agent Session', language });
    if (res.success && res.conversation) {
      setConversations((prev) => [res.conversation, ...prev]);
      setActiveConvId(res.conversation.id);
      setMessages([]);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    await api.delete(`/ai/conversations/${id}`);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConvId === id) {
      setActiveConvId(null);
      setMessages([]);
    }
    showToast('Conversation deleted from active view.', 'info');
  };

  const toggleVoiceInput = async () => {
    setVoiceError(null);
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      stopWebAudioMonitor();
      setListening(false);
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Web Speech microphone recognition is unavailable in this browser.');
      showToast('Speech recognition is unavailable in this browser.', 'info');
      return;
    }

    setConnectingMic(true);
    // Start real Web Audio API RMS metering only if user grants microphone access
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStreamRef.current = stream;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const norm = (data[i] - 128) / 128;
              sum += norm * norm;
            }
            const rms = Math.sqrt(sum / data.length);
            setAudioLevel(Math.min(1, rms * 3.2));
            rafRef.current = requestAnimationFrame(tick);
          };
          tick();
        }
      }
    } catch {
      stopWebAudioMonitor();
      setConnectingMic(false);
      setVoiceError('Microphone permission denied. Switch to text input or grant browser mic permission.');
      return;
    }

    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      rec.lang = language === 'hi' ? 'hi-IN' : language === 'te' ? 'te-IN' : language === 'ta' ? 'ta-IN' : language === 'kn' ? 'kn-IN' : 'en-IN';
      rec.onstart = () => {
        setConnectingMic(false);
        setMicMuted(false);
        setListening(true);
      };
      rec.onresult = (e: any) => {
        const t = e.results?.[0]?.[0]?.transcript || '';
        setInput((p) => (p ? `${p} ${t}` : t));
        stopWebAudioMonitor();
        setListening(false);
      };
      rec.onerror = (ev: any) => {
        stopWebAudioMonitor();
        setListening(false);
        setVoiceError(`Microphone unavailable (${ev?.error || 'permission denied'}). Use text chat instead.`);
      };
      rec.onend = () => {
        stopWebAudioMonitor();
        setListening(false);
      };
      rec.start();
    } catch {
      stopWebAudioMonitor();
      setListening(false);
      setVoiceError('Microphone permission is required for live voice input.');
    }
  };

  const handleStopAudioAndSpeech = () => {
    try {
      recognitionRef.current?.stop?.();
    } catch {
      // Ignore cleanup errors
    }
    stopWebAudioMonitor();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setListening(false);
    setSpeaking(false);
  };

  const handleFileUploadInChat = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('image/')) {
      const fd = new FormData();
      fd.append('medicalImage', file);
      fd.append('modality', 'OTHER');
      const upRes: any = await api.post('/ai/vision/upload', fd);
      if (upRes.success && upRes.image) {
        showToast('Medical image uploaded safely for clinician review.', 'success');
        await sendPrompt(`Analyze uploaded medical image (${file.name})`, 'FILE', upRes.image.id);
      } else {
        showToast(upRes.message || 'Image upload failed', 'error');
      }
      return;
    }

    // Text / PDF clinical file extraction prompt
    if (file.type === 'text/plain') {
      const text = await file.text();
      await sendPrompt(`Analyze uploaded lab report (${file.name})`, 'FILE', undefined, text);
    } else {
      setShowLabAttach(true);
      showToast('PDF selected. Paste extracted lab values with units & reference ranges below or use Report Analyzer.', 'info');
    }
  };

  const sendPrompt = async (customText?: string, inputMode: 'TEXT' | 'VOICE' | 'FILE' = 'TEXT', imageId?: string, overrideLabText?: string) => {
    const text = (customText ?? input).trim();
    if (!text) return;

    if (!isAuthenticated) {
      showToast('Please sign in to run authenticated Multi-Agent workflows.', 'error');
      return;
    }

    const tempUser = {
      id: `tmp-u-${Date.now()}`,
      sender: 'USER',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);
    if (!customText) setInput('');
    setStreamStatus('AI Orchestrator classifying intent & routing specialist agents...');

    try {
      const res: any = await api.post('/ai/orchestrator/chat', {
        conversationId: activeConvId || undefined,
        message: text,
        language,
        inputMode,
        imageId,
        rawReportText: overrideLabText || (rawLabText.trim() ? rawLabText.trim() : undefined),
      });

      if (res.success && res.message) {
        setActiveConvId(res.conversation?.id || activeConvId);
        setMessages((prev) => [...prev, res.message]);
        if (Array.isArray(res.pendingApprovals) && res.pendingApprovals.length > 0) {
          setApprovals((prev) => [...res.pendingApprovals, ...prev.filter((p) => !res.pendingApprovals.some((n: any) => n.id === p.id))]);
        }
        if (ttsEnabled && 'speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(String(res.message.content).slice(0, 320));
          utter.onstart = () => setSpeaking(true);
          utter.onend = () => setSpeaking(false);
          utter.onerror = () => setSpeaking(false);
          window.speechSynthesis.speak(utter);
        }
        setShowLabAttach(false);
        setRawLabText('');
        loadWorkspace();
      } else {
        showToast(res.message || 'Assistant could not process request', 'error');
      }
    } finally {
      setStreamStatus(null);
    }
  };

  const decideApproval = async (id: string, decision: 'APPROVE' | 'REJECT') => {
    const res: any = await api.post(`/ai/approvals/${id}/decide`, { decision });
    if (res.success) {
      showToast(decision === 'APPROVE' ? 'Action confirmed & executed safely!' : 'Action cancelled by user.', 'success');
      loadWorkspace();
    } else {
      showToast(res.message || 'Unable to execute approval', 'error');
    }
  };

  const toggleConsent = async (scope: string, nextGranted: boolean) => {
    const res: any = await api.put('/ai/consents', { scope, granted: nextGranted });
    if (res.success) {
      showToast(`Consent ${scope}: ${nextGranted ? 'GRANTED' : 'REVOKED'}`, 'info');
      loadWorkspace();
    }
  };

  const submitFeedback = async (messageId: string, helpful: boolean) => {
    if (!activeConvId) return;
    await api.post('/ai/feedback', { conversationId: activeConvId, messageId, rating: helpful ? 5 : 2, helpful });
    showToast('Thank you for rating the assistant response.', 'success');
  };

  const runClinicalEvaluation = async () => {
    const res: any = await api.post('/ai/monitoring/evaluate', {});
    if (res.success) {
      setEvalReport(res);
      showToast(res.summary, 'success');
      loadWorkspace();
    }
  };

  const quickPrompts = ROLE_PROMPTS[currentRole] || ROLE_PROMPTS.patient;

  const latestAssistantMsg = [...messages].reverse().find((m) => m.sender === 'ASSISTANT');
  let latestAgentsUsed: string[] = [];
  try {
    if (latestAssistantMsg?.cardsJson) {
      const parsed = JSON.parse(latestAssistantMsg.cardsJson);
      latestAgentsUsed = Array.isArray(parsed?.agents) ? parsed.agents.map((a: any) => String(a.name || '')) : [];
    }
  } catch {
    latestAgentsUsed = [];
  }

  const orbState: VoiceOrbState = latestAssistantMsg?.redFlagTriggered
    ? 'emergency'
    : voiceError
      ? 'error'
      : streamStatus
        ? 'processing'
        : micMuted
          ? 'muted'
          : connectingMic
            ? 'connecting'
            : listening
              ? 'listening'
              : speaking
                ? 'speaking'
                : 'idle';

  return (
    <div
      className={
        voiceFullscreen
          ? 'fixed inset-0 z-50 bg-gradient-to-br from-[#03090C] via-[#080F20] to-[#101C26] text-white overflow-y-auto p-4 sm:p-8 space-y-6'
          : 'space-y-6 pb-12'
      }
    >
      {/* Full-Screen / Dark Cinematic HealthConnect AI Studio Header */}
      <div className="bg-gradient-to-br from-[#03090C] via-[#080F20] to-[#101C26] text-white rounded-3xl p-6 shadow-elevated border border-[#22D3EE]/25">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-5 min-w-0">
            <Suspense fallback={<div className="w-36 h-36 rounded-full bg-[#00D084]/20" />}>
              <VoiceOrb3DCanvas state={orbState} size={voiceFullscreen ? 'xl' : 'sm'} audioLevel={audioLevel} />
            </Suspense>

            <div className="space-y-2 text-center sm:text-left min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-[#00D084]/15 text-[#00D084] border border-[#00D084]/35">
                HealthConnect AI &bull; Web Audio + Multi-Agent Sphere
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">HealthConnect AI Voice Assistant</h1>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                Informational health guidance in English, Hindi, Telugu, Tamil &amp; Kannada. Does not replace qualified physician evaluation.
              </p>

              {/* Real Web Audio API Waveform & Mic/Speech Controls */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                {listening && (
                  <div className="inline-flex items-end gap-1 h-7 px-3 py-1 rounded-lg bg-[#22D3EE]/15 border border-[#22D3EE]/40">
                    {[0.5, 0.85, 1.0, 0.75, 0.6].map((mult, i) => (
                      <span
                        key={i}
                        className="w-1 bg-[#22D3EE] rounded-full transition-[height] duration-75"
                        style={{ height: `${Math.max(4, Math.round((audioLevel || 0.08) * 20 * mult))}px` }}
                      />
                    ))}
                    <span className="text-[11px] font-mono font-bold text-[#00D084] ml-1.5">Live Audio</span>
                  </div>
                )}
                {(listening || speaking) && (
                  <button
                    type="button"
                    onClick={handleStopAudioAndSpeech}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-[11px] font-bold"
                  >
                    <Square className="w-3 h-3 fill-white" />
                    <span>Stop / Cancel</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !micMuted;
                    setMicMuted(nextMuted);
                    if (nextMuted && listening) handleStopAudioAndSpeech();
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    micMuted
                      ? 'bg-slate-700 text-amber-300 border-amber-400/40'
                      : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/20'
                  }`}
                >
                  {micMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  <span>{micMuted ? 'Mic Muted' : 'Mute Mic'}</span>
                </button>
                {voiceError && (
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className="text-[11px] text-amber-300 font-semibold underline"
                  >
                    {voiceError} (Retry)
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setVoiceFullscreen((v) => !v)}
              className="px-3.5 py-2 rounded-xl font-bold bg-white/10 hover:bg-white/20 text-[#22D3EE] border border-[#22D3EE]/30 inline-flex items-center gap-1.5"
            >
              {voiceFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{voiceFullscreen ? 'Exit Full-Screen Voice' : 'Full-Screen Voice Orb'}</span>
            </button>
            {(['chat', 'agents', 'privacy'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3.5 py-2 rounded-xl font-bold capitalize transition-colors ${
                  tab === t ? 'bg-[#00D084] text-[#03090C]' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {t === 'agents' ? `Agents Canvas (${agents.length})` : t === 'privacy' ? 'Consent & Privacy' : 'Workspace'}
              </button>
            ))}
            {(currentRole === 'admin' || currentRole === 'hospital') && (
              <button
                onClick={() => setTab('monitoring')}
                className={`px-3.5 py-2 rounded-xl font-bold transition-colors ${
                  tab === 'monitoring' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                Monitoring &amp; Eval
              </button>
            )}
          </div>
        </div>
      </div>

      {tab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Conversation History */}
          <div className="lg:col-span-3 bg-white rounded-3xl border border-slate-200 p-4 shadow-card space-y-3">
            <button
              onClick={handleNewConversation}
              className="w-full py-2.5 px-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>New Conversation</span>
            </button>

            <div className="space-y-1.5 max-h-96 overflow-y-auto">
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 cursor-pointer ${
                    activeConvId === c.id ? 'bg-teal-50 border-teal-500 text-teal-950 font-bold' : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                  onClick={() => handleSelectConversation(c)}
                >
                  <span className="truncate">{c.title}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteConversation(c.id);
                    }}
                    className="text-slate-400 hover:text-rose-600 shrink-0"
                    title="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Role Suggested Tasks</span>
              {quickPrompts.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => sendPrompt(q)}
                  className="w-full text-left p-2 rounded-xl bg-slate-50 hover:bg-teal-50 text-[11px] text-slate-700 border border-slate-100"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Center: Orchestrator Chat + Confirmation Cards */}
          <div className="lg:col-span-9 bg-white rounded-3xl border border-slate-200 shadow-card flex flex-col min-h-[580px] overflow-hidden">
            {/* Toolbar */}
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-teal-600" />
                <span className="font-bold text-slate-800">Role Context: {currentRole.toUpperCase()}</span>
              </div>
              <div className="flex items-center gap-2">
                <select value={language} onChange={(e) => setLanguage(e.target.value as any)} className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold">
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="te">తెలుగు (Telugu)</option>
                  <option value="ta">தமிழ் (Tamil)</option>
                  <option value="kn">ಕನ್ನಡ (Kannada)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setTtsEnabled(!ttsEnabled)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 ${
                    ttsEnabled ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Voice Reply</span>
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[420px] bg-slate-50/40">
              {messages.length === 0 && (
                <div className="text-center py-12 space-y-2 text-xs text-slate-400">
                  <Sparkles className="w-8 h-8 text-teal-500 mx-auto" />
                  <p className="font-bold text-slate-600">Ask the Multi-Agent Orchestrator anything permitted for your role.</p>
                  <p>Multiple specialist agents run in parallel and request your confirmation before any consequential write.</p>
                </div>
              )}

              {messages.map((m) => {
                const cardMeta = m.cardsJson ? JSON.parse(m.cardsJson) : null;
                const sources = m.sourcesJson ? JSON.parse(m.sourcesJson) : [];
                return (
                  <div key={m.id} className={`flex ${m.sender === 'USER' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[88%] rounded-2xl p-4 text-xs leading-relaxed space-y-2 ${
                        m.sender === 'USER'
                          ? 'bg-teal-600 text-white'
                          : m.redFlagTriggered
                            ? 'bg-rose-50 text-rose-950 border-2 border-rose-500'
                            : 'bg-white text-slate-800 border border-slate-200 shadow-xs'
                      }`}
                    >
                      {m.sender === 'ASSISTANT' && (
                        <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-slate-100">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                              m.dataSource === 'LIVE_PLATFORM_DATA'
                                ? 'bg-emerald-50 text-emerald-700'
                                : m.dataSource === 'EMERGENCY_PROTOCOL'
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {m.dataSource === 'EMERGENCY_PROTOCOL' ? <Siren className="w-3 h-3" /> : <Database className="w-3 h-3" />}
                            {String(m.dataSource || 'GENERAL_CLINICAL_GUIDANCE').replace(/_/g, ' ')}
                          </span>
                          {cardMeta?.agents?.map((ag: any) => (
                            <span key={ag.id} className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full text-[10px] font-semibold">
                              {ag.name.replace(' Agent', '')} ({ag.durationMs}ms)
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="whitespace-pre-line">{m.content}</p>

                      {sources.length > 0 && (
                        <div className="p-2 bg-slate-50 rounded-xl border border-slate-100 text-[10px] text-slate-600 space-y-0.5">
                          <span className="font-bold flex items-center gap-1 text-slate-700">
                            <BookOpen className="w-3 h-3 text-teal-600" /> Authorized Knowledge Sources:
                          </span>
                          {sources.map((s: any, idx: number) => (
                            <div key={idx}>• {s.title} ({s.authority}, Updated {s.versionDate})</div>
                          ))}
                        </div>
                      )}

                      {m.sender === 'ASSISTANT' && m.redFlagTriggered && (
                        <Link to="/emergency" className="inline-block px-4 py-2 bg-rose-600 text-white rounded-xl font-bold text-xs">
                          Open Emergency 108/112 Dispatch →
                        </Link>
                      )}

                      {m.sender === 'ASSISTANT' && !String(m.id).startsWith('tmp') && (
                        <div className="flex items-center gap-2 pt-1 text-[10px] text-slate-400">
                          <span>Helpful?</span>
                          <button onClick={() => submitFeedback(m.id, true)} className="hover:text-emerald-600"><ThumbsUp className="w-3.5 h-3.5" /></button>
                          <button onClick={() => submitFeedback(m.id, false)} className="hover:text-rose-600"><ThumbsDown className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Pending Consequential Action Confirmation Cards */}
              {approvals
                .filter((a) => a.status === 'PENDING')
                .map((appr) => (
                  <div key={appr.id} className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl text-xs space-y-2 shadow-sm">
                    <div className="flex items-center justify-between font-bold text-amber-950">
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-amber-700" />
                        Human Confirmation Required: {appr.title}
                      </span>
                      <span className="px-2 py-0.5 bg-amber-200/70 rounded text-[10px]">{appr.actionType}</span>
                    </div>
                    <p className="text-amber-900">{appr.summary}</p>
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => decideApproval(appr.id, 'APPROVE')}
                        className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirm & Execute
                      </button>
                      <button
                        onClick={() => decideApproval(appr.id, 'REJECT')}
                        className="px-4 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-xl font-bold flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel
                      </button>
                    </div>
                  </div>
                ))}

              {streamStatus && <div className="text-xs text-teal-700 font-semibold animate-pulse">{streamStatus}</div>}
              <div ref={endRef} />
            </div>

            {showLabAttach && (
              <div className="px-4 py-2 bg-slate-100 border-t border-slate-200 space-y-1 text-xs">
                <label className="font-bold text-slate-700">Paste Lab Analytes (must include units & reference range):</label>
                <textarea
                  value={rawLabText}
                  onChange={(e) => setRawLabText(e.target.value)}
                  rows={2}
                  placeholder="Hemoglobin: 11.2 g/dL (Ref: 13.0 - 17.0)"
                  className="w-full p-2 bg-white border border-slate-300 rounded-xl font-mono text-[11px]"
                />
              </div>
            )}

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt();
              }}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <label className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer" title="Upload Medical Image or Report">
                <Upload className="w-4 h-4" />
                <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.txt" onChange={handleFileUploadInChat} className="hidden" />
              </label>

              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`p-2.5 rounded-xl border ${listening ? 'bg-rose-600 text-white border-rose-600 animate-pulse' : 'bg-slate-100 text-slate-700 border-slate-200'}`}
                title="Voice Input"
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Bharat HealthConnect Multi-Agent Assistant..."
                className="flex-1 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
              />

              <button type="submit" className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5">
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'agents' && (
        <div className="space-y-6">
          {/* Dark Visual Connected Multi-Agent Execution Canvas */}
          <div className="bg-[#03090C] text-white rounded-3xl border border-slate-800 p-6 shadow-card space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Network className="w-5 h-5 text-[#22D3EE]" />
                  <span>Connected Multi-Agent Execution Canvas</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Live workflow execution status, tool telemetry, errors, and human approval gates (private prompts &amp; credentials never exposed)
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#101C26] border border-slate-700 font-mono text-[11px] font-bold text-[#00D084]">
                {approvals.some((a) => a.status === 'PENDING') ? 'HUMAN_APPROVAL_REQUIRED' : 'ORCHESTRATOR_ACTIVE'}
              </span>
            </div>

            {/* Connected Hub & Spokes SVG Topology */}
            <div className="p-4 rounded-2xl bg-[#080F20] border border-slate-800 space-y-4">
              <div className="flex items-center justify-center">
                <div className="px-5 py-2.5 rounded-2xl bg-[#00D084]/15 border border-[#00D084] font-mono text-xs font-bold text-[#00D084]">
                  CENTRAL ORCHESTRATOR &bull; {latestAssistantMsg ? 'LAST_RUN_TRACE' : 'STANDBY'}
                </div>
              </div>
              <div className="h-4 flex justify-center">
                <div className="w-px h-full bg-[#22D3EE]/50" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  { name: 'Patient Assistance', match: 'Patient' },
                  { name: 'Hospital Discovery', match: 'Doctor' },
                  { name: 'Appointment Agent', match: 'Appointment' },
                  { name: 'Clinical Support', match: 'Triage' },
                  { name: 'Pharmacy Agent', match: 'Pharmacy' },
                  { name: 'Diagnostic Agent', match: 'Diagnostic' },
                  { name: 'Notification Agent', match: 'Follow' },
                  { name: 'Administrative Agent', match: 'Hospital' },
                ].map((node) => {
                  const isExecuted = latestAgentsUsed.some((a) => a.toLowerCase().includes(node.match.toLowerCase()));
                  return (
                    <div
                      key={node.name}
                      className={`p-3.5 rounded-2xl border transition-all ${
                        isExecuted
                          ? 'bg-[#00D084]/15 border-[#00D084] shadow-lg'
                          : 'bg-[#101C26] border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">{node.name}</span>
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isExecuted ? 'bg-[#00D084] animate-pulse' : 'bg-slate-600'
                          }`}
                        />
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-1">
                        {isExecuted ? 'STATUS: EXECUTED ✓' : 'STATUS: READY_GATED'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Cpu className="w-5 h-5 text-teal-600" />
              Configurable AI Provider & Capability Registry (7 Channels)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {models.map((m) => (
                <div key={m.capability} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-slate-900">{m.capability}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] ${m.isConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {m.isConfigured ? 'CONFIGURED' : 'FALLBACK MODE'}
                    </span>
                  </div>
                  <div className="text-slate-600">{m.providerName}</div>
                  <div className="text-[11px] text-slate-400 font-mono">Env: {m.envKeyName}</div>
                  <p className="text-[11px] text-slate-500 pt-1">{m.fallbackMode}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-3">
            <h2 className="text-base font-bold text-slate-900">15 Registered Specialist Healthcare Agents (A–O)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {agents.map((ag) => (
                <div key={ag.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 bg-teal-600 text-white rounded font-bold text-[10px]">Agent {ag.code} • v{ag.version}</span>
                    <span className="text-[10px] text-slate-500">Timeout {ag.timeoutMs}ms</span>
                  </div>
                  <div className="font-bold text-slate-900">{ag.name}</div>
                  <p className="text-[11px] text-slate-600">{ag.description}</p>
                  <div className="text-[10px] text-slate-500">Tools: {ag.permittedTools.join(', ')}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'privacy' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-600" />
            AI Consent, Record Access & Data Retention Controls
          </h2>
          <p className="text-xs text-slate-500">
            Agents can only read personal profiles, medical history, or diagnostic reports when the corresponding consent scope is enabled below. Default retention: 90 days.
          </p>
          <div className="space-y-3">
            {consents.map((c) => (
              <div key={c.scope} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs">
                <div>
                  <strong className="text-slate-900">{c.scope.replace(/_/g, ' ')}</strong>
                  <div className="text-slate-500">Retention policy: {c.retentionDays} days</div>
                </div>
                <button
                  onClick={() => toggleConsent(c.scope, !c.granted)}
                  className={`px-4 py-2 rounded-xl font-bold ${c.granted ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}
                >
                  {c.granted ? 'Consent Granted' : 'Grant Consent'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'monitoring' && monitoring && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-card">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Agent Success Rate</span>
              <div className="text-2xl font-black text-emerald-700 mt-1">{monitoring.metrics.successRatePercent}%</div>
            </div>
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-card">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Avg Workflow Latency</span>
              <div className="text-2xl font-black text-slate-900 mt-1">{monitoring.metrics.avgLatencyMs} ms</div>
            </div>
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-card">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Total Tool Audits</span>
              <div className="text-2xl font-black text-teal-700 mt-1">{monitoring.metrics.totalToolCalls}</div>
            </div>
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-card">
              <span className="text-slate-400 font-bold uppercase text-[10px]">Emergency Escalations</span>
              <div className="text-2xl font-black text-rose-600 mt-1">{monitoring.metrics.emergencyEscalations}</div>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-5 h-5 text-teal-600" />
                  Synthetic Clinical Safety & Regression Evaluator
                </h2>
                <p className="text-xs text-slate-500">Validates emergency red-flag diversion, lab unit guardrails, and unconfigured CV safety using synthetic prompts</p>
              </div>
              <button onClick={runClinicalEvaluation} className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5" /> Run Safety Suite
              </button>
            </div>

            {evalReport && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-emerald-700">{evalReport.summary}</div>
                {evalReport.results.map((r: any, i: number) => (
                  <div key={i} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center text-xs">
                    <span>{r.testCase}</span>
                    <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${r.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                      {r.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
