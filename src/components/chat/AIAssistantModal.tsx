import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { Bot, X, Send, User, AlertTriangle, Mic, MicOff, ShieldCheck, Siren, Volume2, Square } from 'lucide-react';
import { SPEECH_LANG_MAP, speakClinicalText, stopClinicalSpeech, t } from '../../utils/i18n';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  redFlag?: boolean;
  followUps?: string[];
  links?: Array<{ label: string; path: string }>;
}

export const AIAssistantModal: React.FC = () => {
  const { isAiModalOpen, setIsAiModalOpen, isAuthenticated, showToast, language } = useApp();
  const [speechRate, setSpeechRate] = useState(1.0);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [consentHistory, setConsentHistory] = useState(false);
  const [severity, setSeverity] = useState<'MILD' | 'MODERATE' | 'SEVERE'>('MILD');
  const [duration, setDuration] = useState('1-2 days');
  const [emergencyLocked, setEmergencyLocked] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Namaste! I am Bharat HealthConnect AI. Describe your symptoms by typing or tapping the microphone, and I will help with follow-up questions, differential care navigation, and verified doctor suggestions.\n\nDisclaimer: Care navigation only — not a medical diagnosis or prescription.',
      timestamp: 'Just now',
      links: [
        { label: 'Analyze Lab Report', path: '/patient/report-analyzer' },
        { label: 'Upload Medical Image for Review', path: '/patient/imaging' },
      ],
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  if (!isAiModalOpen) return null;

  const toggleVoiceInput = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Web Speech voice recognition is not supported in this browser.', 'info');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = SPEECH_LANG_MAP[language] || 'en-IN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleSend = async (customText?: string, inputMode: 'TEXT' | 'VOICE' = 'TEXT') => {
    const text = (customText ?? input).trim();
    if (!text || emergencyLocked) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      if (isAuthenticated) {
        const res: any = await api.post('/ai/orchestrator/chat', {
          message: text,
          inputMode,
          language,
          consentHistoryUsed: consentHistory,
          symptomDuration: duration,
          severity,
        });
        if (res.success && res.message) {
          if (res.redFlagTriggered) setEmergencyLocked(true);
          const aiContent = typeof res.message === 'string' ? res.message : res.message.content;
          const aiId = typeof res.message === 'object' && res.message?.id ? res.message.id : `ai-${Date.now()}`;
          setMessages((prev) => [
            ...prev,
            {
              id: aiId,
              sender: 'assistant',
              text: aiContent,
              redFlag: Boolean(res.redFlagTriggered),
              links: [
                { label: 'Open Full Multi-Agent Copilot Console (/assistant)', path: '/assistant' },
                ...(res.redFlagTriggered ? [{ label: 'EMERGENCY SOS DISPATCH (112/108)', path: '/emergency' }] : []),
              ],
              timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
          setIsTyping(false);
          return;
        }
      }

      // Offline emergency guard fallback
      const isEmergency = /chest pain|breathe|unconscious|stroke|bleeding|heart attack/i.test(text) || severity === 'SEVERE';
      if (isEmergency) setEmergencyLocked(true);
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'assistant',
          redFlag: isEmergency,
          text: isEmergency
            ? '🚨 EMERGENCY SYMPTOMS DETECTED: Call 112 / 108 immediately and go to the nearest Emergency Room.'
            : 'Please sign in as a Patient for personalized AI triage history. Meanwhile, use Find Doctors or Diagnostic Lab Catalog below.',
          links: isEmergency
            ? [{ label: 'OPEN EMERGENCY SOS', path: '/emergency' }]
            : [{ label: 'Book Doctor Consultation', path: '/doctors' }],
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      showToast('Failed to contact AI assistant service', 'error');
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[88vh] overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-teal-700 to-medblue-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
              <Bot className="w-6 h-6 text-teal-200" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Bharat HealthConnect AI Assistant</h3>
              <p className="text-[11px] text-teal-100">Voice & Text Symptom Triage • Emergency Red-Flag Guard</p>
            </div>
          </div>
          <button onClick={() => setIsAiModalOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-2 text-[11px] text-amber-800">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <p>
            <strong>Safety Notice:</strong> Educational triage only (not medical diagnosis/prescription). For chest pain or breathing trouble, call <strong>112</strong> / <strong>108</strong>.
          </p>
        </div>

        {/* Context & Consent Controls */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <label className="flex items-center gap-1.5 text-slate-700 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={consentHistory}
              onChange={(e) => setConsentHistory(e.target.checked)}
              className="rounded text-teal-600"
            />
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>Consent to include PHR context</span>
          </label>

          <div className="flex items-center gap-2">
            <select value={speechRate} onChange={(e) => setSpeechRate(parseFloat(e.target.value))} aria-label="Speech Speed" className="px-2 py-1 border border-slate-200 rounded-lg bg-white">
              <option value={0.85}>0.85x Voice</option>
              <option value={1.0}>1.0x Voice</option>
              <option value={1.15}>1.15x Voice</option>
            </select>
            <select value={duration} onChange={(e) => setDuration(e.target.value)} className="px-2 py-1 border border-slate-200 rounded-lg bg-white">
              <option value="Today">Started Today</option>
              <option value="1-2 days">1-2 Days</option>
              <option value="3-7 days">3-7 Days</option>
              <option value="> 1 week">&gt; 1 Week</option>
            </select>
            <select value={severity} onChange={(e) => setSeverity(e.target.value as any)} className="px-2 py-1 border border-slate-200 rounded-lg bg-white">
              <option value="MILD">Mild</option>
              <option value="MODERATE">Moderate</option>
              <option value="SEVERE">Severe (Urgent)</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              {msg.sender === 'assistant' && (
                <div className={`w-7 h-7 rounded-lg text-white flex items-center justify-center flex-shrink-0 mt-1 ${msg.redFlag ? 'bg-rose-600' : 'bg-teal-600'}`}>
                  {msg.redFlag ? <Siren className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>
              )}

              <div
                className={`max-w-[82%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-teal-600 text-white'
                    : msg.redFlag
                      ? 'bg-rose-50 text-rose-950 border-2 border-rose-500'
                      : 'bg-white text-slate-800 border border-slate-200'
                }`}
              >
                <p className="whitespace-pre-line">{msg.text}</p>

                {msg.sender === 'assistant' && (
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (speakingId === msg.id) {
                          stopClinicalSpeech();
                          setSpeakingId(null);
                        } else {
                          setSpeakingId(msg.id);
                          const ok = speakClinicalText(
                            msg.text,
                            language,
                            speechRate,
                            () => setSpeakingId(null),
                            (warn) => showToast(warn, 'info')
                          );
                          if (!ok) {
                            setSpeakingId(null);
                          }
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700 text-[11px] font-bold"
                    >
                      {speakingId === msg.id ? <Square className="w-3 h-3 text-rose-600" /> : <Volume2 className="w-3 h-3 text-teal-600" />}
                      <span>{speakingId === msg.id ? t('stopSpeaking', language) : t('listenSummary', language)} ({SPEECH_LANG_MAP[language]})</span>
                    </button>
                  </div>
                )}

                {msg.followUps && msg.followUps.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-400">Follow-up Prompts:</span>
                    {msg.followUps.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSend(q)}
                        className="block w-full text-left text-[11px] px-2.5 py-1 bg-slate-50 hover:bg-teal-50 text-slate-700 rounded-lg"
                      >
                        • {q}
                      </button>
                    ))}
                  </div>
                )}

                {msg.links && msg.links.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 flex flex-col gap-1.5">
                    {msg.links.map((link, idx) => (
                      <Link
                        key={idx}
                        to={link.path}
                        onClick={() => setIsAiModalOpen(false)}
                        className={`inline-flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                          msg.redFlag ? 'bg-rose-600 text-white' : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                        }`}
                      >
                        <span>{link.label}</span>
                        <span>→</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {msg.sender === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center flex-shrink-0 mt-1">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
          {isTyping && <div className="text-xs text-slate-500">Analyzing symptoms & checking safety rules...</div>}
          <div ref={messagesEndRef} />
        </div>

        {emergencyLocked ? (
          <div className="p-4 bg-rose-600 text-white flex items-center justify-between gap-3">
            <span className="text-xs font-bold">Emergency Divert Active — Please use 112/108 or Emergency SOS</span>
            <Link to="/emergency" onClick={() => setIsAiModalOpen(false)} className="px-4 py-2 bg-white text-rose-700 rounded-xl text-xs font-black">
              Open Emergency Dispatch
            </Link>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`p-2.5 rounded-xl border transition-colors ${listening ? 'bg-rose-600 text-white border-rose-600 animate-pulse' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
              title="Voice Symptom Input"
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type symptoms or tap mic to speak..."
              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
            />
            <button type="submit" className="p-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl">
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
