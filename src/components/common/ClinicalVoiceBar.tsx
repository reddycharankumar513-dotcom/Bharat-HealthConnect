import React, { useEffect, useState } from 'react';
import { Volume2, Pause, Play, Square, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Language } from '../../types';
import {
  SPEECH_LANG_MAP,
  getSpeechVoiceStatus,
  pauseClinicalSpeech,
  resumeClinicalSpeech,
  speakClinicalText,
  stopClinicalSpeech,
  subscribeVoicesChanged,
  t,
} from '../../utils/i18n';

interface ClinicalVoiceBarProps {
  text: string;
  title?: string;
  defaultLanguage?: Language;
  compact?: boolean;
}

export const ClinicalVoiceBar: React.FC<ClinicalVoiceBarProps> = ({
  text,
  title,
  defaultLanguage = 'en',
  compact = false,
}) => {
  const [voiceLang, setVoiceLang] = useState<Language>(defaultLanguage);
  const [speed, setSpeed] = useState<number>(1.0);
  const [state, setState] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [fallbackError, setFallbackError] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState(() => getSpeechVoiceStatus(defaultLanguage));

  useEffect(() => {
    setVoiceLang(defaultLanguage);
    setVoiceStatus(getSpeechVoiceStatus(defaultLanguage));
  }, [defaultLanguage]);

  useEffect(() => {
    const refresh = () => setVoiceStatus(getSpeechVoiceStatus(voiceLang));
    refresh();
    return subscribeVoicesChanged(refresh);
  }, [voiceLang]);

  const handleSpeak = () => {
    setFallbackError(null);
    setState('speaking');
    const started = speakClinicalText(
      text,
      voiceLang,
      speed,
      () => setState('idle'),
      (msg) => {
        setFallbackError(msg);
        setState('idle');
      }
    );
    if (!started) setState('idle');
  };

  const handlePause = () => {
    pauseClinicalSpeech();
    setState('paused');
  };

  const handleResume = () => {
    resumeClinicalSpeech();
    setState('speaking');
  };

  const handleStop = () => {
    stopClinicalSpeech();
    setState('idle');
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-50/90 ${compact ? 'p-2.5' : 'p-3.5'} space-y-2`}
      role="region"
      aria-label={t('voiceControls', voiceLang)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Volume2 className="w-4 h-4 text-teal-600 shrink-0" />
          <span className="text-xs font-bold text-slate-800 truncate">
            {title || t('voiceControls', voiceLang)}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
              voiceStatus.supported && voiceStatus.nativeVoiceFound
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {voiceStatus.supported && voiceStatus.nativeVoiceFound ? (
              <>
                <CheckCircle2 className="w-3 h-3" />
                <span>{voiceStatus.voiceName || `${t('voiceAvailableLabel', voiceLang)} (${voiceStatus.langTag})`}</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-3 h-3" />
                <span>{t('voiceUnavailableLabel', voiceLang)} ({voiceStatus.langTag})</span>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label={t('voiceLanguage', voiceLang)}
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value as Language)}
            className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="en">English ({SPEECH_LANG_MAP.en})</option>
            <option value="hi">हिन्दी ({SPEECH_LANG_MAP.hi})</option>
            <option value="te">తెలుగు ({SPEECH_LANG_MAP.te})</option>
          </select>

          <select
            aria-label={t('speechSpeed', voiceLang)}
            value={speed}
            onChange={(e) => setSpeed(parseFloat(e.target.value))}
            className="px-2 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value={0.8}>0.8x</option>
            <option value={1.0}>1.0x</option>
            <option value={1.2}>1.2x</option>
          </select>

          {state === 'idle' && (
            <button
              type="button"
              onClick={handleSpeak}
              className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Play className="w-3 h-3" />
              <span>{t('speakLabel', voiceLang)}</span>
            </button>
          )}

          {state === 'speaking' && (
            <button
              type="button"
              onClick={handlePause}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Pause className="w-3 h-3" />
              <span>{t('pauseLabel', voiceLang)}</span>
            </button>
          )}

          {state === 'paused' && (
            <button
              type="button"
              onClick={handleResume}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Play className="w-3 h-3" />
              <span>{t('resumeLabel', voiceLang)}</span>
            </button>
          )}

          {state !== 'idle' && (
            <button
              type="button"
              onClick={handleStop}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Square className="w-3 h-3" />
              <span>{t('stopLabel', voiceLang)}</span>
            </button>
          )}
        </div>
      </div>

      {fallbackError && (
        <div role="status" className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
          {fallbackError}
        </div>
      )}
    </div>
  );
};
