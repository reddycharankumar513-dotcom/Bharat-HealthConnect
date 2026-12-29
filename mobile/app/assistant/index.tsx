import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, Alert, StyleSheet, Linking } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams } from 'expo-router';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useTranslation } from 'react-i18next';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { SUPPORTED_LANGUAGES } from '@/locales/i18n';
import { BUNDLED_WHO_ICMR_FIRST_AID } from '@/database/sqlite';
import {
  inspectDeviceVoiceCapabilities,
  speakClinicalResponse,
  stopClinicalVoice,
  VoiceCapabilityReport,
} from '@/services/speech/voiceService';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme, VoiceOrbVisual } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const RED_FLAG_RE = /chest pain|difficulty breathing|cannot breathe|unconscious|stroke|slurred speech|severe bleeding|seizure|suicid|overdose|choking/i;
const V1_VOICE_LANGUAGES = SUPPORTED_LANGUAGES.filter((l) => ['en-IN', 'hi-IN', 'te-IN'].includes(l.code));

export default function MultiAgentAssistantScreen() {
  const { reportSummary } = useLocalSearchParams<{ reportSummary?: string }>();
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { language, setLanguage, manualOffline, networkConnected, speechRate, setSpeechRate } = useSettingsStore();
  const isOffline = manualOffline || !networkConnected;

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string; citations?: any[]; isEmergency?: boolean }[]>([]);
  const [loading, setLoading] = useState(false);
  const [voiceCap, setVoiceCap] = useState<VoiceCapabilityReport | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [recordingActive, setRecordingActive] = useState(false);
  const [sttError, setSttError] = useState<string | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<DocumentPicker.DocumentPickerAsset | null>(null);

  useEffect(() => {
    inspectDeviceVoiceCapabilities(language).then(setVoiceCap);
  }, [language]);

  useEffect(() => {
    if (reportSummary && typeof reportSummary === 'string') {
      setInput(`Explain these lab results simply (${language}): ${reportSummary}`);
    }
  }, [reportSummary, language]);

  useSpeechRecognitionEvent('start', () => {
    setRecordingActive(true);
    setSttError(null);
  });

  useSpeechRecognitionEvent('end', () => {
    setRecordingActive(false);
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event?.results?.[0]?.transcript;
    if (transcript) {
      setInput(transcript);
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    setRecordingActive(false);
    const code = event?.error || 'unknown';
    if (code === 'not-allowed') {
      setSttError('Microphone or Android Speech Recognition permission was denied.');
    } else if (code === 'language-not-supported') {
      setSttError(`Selected speech locale (${language}) is not downloaded on this Android device. Please type or switch to English.`);
    } else if (code === 'no-speech' || code === 'speech-timeout') {
      setSttError('No speech detected. Speak closer to the microphone and try again.');
    } else if (code === 'network') {
      setSttError('Network unavailable for cloud speech recognition. Offline typing remains active.');
    } else {
      setSttError(`Speech recognition error (${code}): ${event?.message || 'Try typing your symptoms.'}`);
    }
  });

  const sendQuery = async () => {
    const trimmed = input.trim();
    if (!trimmed && !attachedDoc) return;

    const displayPrompt = attachedDoc ? `${trimmed || 'Explain attached report'}\n[Report: ${attachedDoc.name}]` : trimmed;
    setMessages((prev) => [...prev, { role: 'user', text: displayPrompt }]);
    setInput('');

    // Deterministic offline/online emergency red-flag bypass before any LLM delay
    if (RED_FLAG_RE.test(trimmed)) {
      const emergencyReply =
        'CRITICAL EMERGENCY WARNING: Call 108 or 112 immediately. Do not wait for chatbot responses. Tap Call 112 / 108 below.';
      setMessages((prev) => [...prev, { role: 'assistant', text: emergencyReply, isEmergency: true }]);
      return;
    }

    if (isOffline) {
      const offlineNote = BUNDLED_WHO_ICMR_FIRST_AID.map((g) => `• ${g.title}: ${g.steps[0]}`).join('\n');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `[OFFLINE MODE — Bundled WHO/ICMR Guidance (${language})]\n${offlineNote}\n\nNote: Live server AI reasoning is unavailable offline. For emergencies call 108 or 112.`,
        },
      ]);
      return;
    }

    setLoading(true);
    try {
      let res: any;
      if (attachedDoc) {
        const fd = new FormData();
        fd.append('reportFile', {
          uri: attachedDoc.uri,
          name: attachedDoc.name || 'report.pdf',
          type: attachedDoc.mimeType || 'application/pdf',
        } as any);
        fd.append('language', language.split('-')[0]);
        res = await healthcareApi.extractReportFile(fd);
        setAttachedDoc(null);
        const explanation =
          res?.explanation ||
          res?.summary ||
          res?.reply ||
          (Array.isArray(res?.findings) ? res.findings.join('\n') : 'Report analyzed. Discuss with your doctor.');
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: `${explanation}\n\n${t('aiDisclaimer')}`,
            citations: res?.citations || [],
          },
        ]);
      } else {
        res = await healthcareApi.aiChat({
          message: trimmed,
          language,
          inputMode: recordingActive ? 'VOICE' : 'TEXT',
          consentHistoryUsed: false,
        });
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: `${res?.reply || res?.message || 'Preliminary guidance generated.'}\n\n${t('aiDisclaimer')}`,
            citations: res?.citations || [],
            isEmergency: Boolean(res?.redFlagTriggered),
          },
        ]);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Service notice: ${err?.message || 'Unable to reach AI orchestrator.'}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleMicToggle = async () => {
    setSttError(null);
    if (recordingActive) {
      ExpoSpeechRecognitionModule.stop();
      setRecordingActive(false);
      return;
    }

    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      setSttError('Android speech recognition service is unavailable on this device/emulator. Type your message instead.');
      return;
    }

    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Microphone & Speech Permission Required',
        'Enable Microphone & Speech permissions in Android Settings for Telugu, Hindi, and English voice input.'
      );
      return;
    }

    try {
      ExpoSpeechRecognitionModule.start({
        lang: language,
        interimResults: true,
        continuous: false,
        addsPunctuation: true,
      });
    } catch (err: any) {
      setSttError(err?.message || 'Unable to start native speech recognition.');
    }
  };

  const handleSpeakLast = async () => {
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    if (!last) return;
    const out = await speakClinicalResponse(last.text, language, speechRate);
    setVoiceNotice(out.spoken ? null : out.notice || null);
  };

  const handlePickDocument = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'text/plain', 'image/*'] });
    if (!res.canceled && res.assets?.[0]) {
      setAttachedDoc(res.assets[0]);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <HealthcareCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <VoiceOrbVisual active={loading || recordingActive} size={68} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '900', fontSize: 16, color: theme.text }}>Multilingual Health AI Assistant</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              <BadgePill
                label={isOffline ? 'OFFLINE BUNDLED' : recordingActive ? 'LISTENING...' : 'ONLINE ORCHESTRATOR'}
                color={isOffline ? COLORS.warningAmber : recordingActive ? COLORS.emergencyRed : COLORS.emerald}
              />
              <BadgePill label={language} />
            </View>
          </View>
        </View>
        <Text style={{ color: COLORS.warningAmber, fontSize: 11, fontWeight: '700', marginTop: 8 }}>{t('aiDisclaimer')}</Text>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>{t('drugNameNotice')}</Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 13, color: theme.text, marginBottom: 6 }}>
          Voice &amp; Text Language (English · हिन्दी · తెలుగు)
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {V1_VOICE_LANGUAGES.map((l) => (
            <ActionButton
              key={l.code}
              label={l.nativeLabel}
              variant={language === l.code ? 'primary' : 'outline'}
              onPress={() => setLanguage(l.code)}
            />
          ))}
        </View>
        {voiceCap && !voiceCap.ttsSupportedOnDevice && (
          <Text style={{ color: COLORS.warningAmber, fontSize: 11, fontWeight: '700', marginTop: 8 }}>
            TTS Notice ({language}): {voiceCap.fallbackMessage}
          </Text>
        )}
        {!!voiceNotice && <Text style={{ color: COLORS.warningAmber, fontSize: 11, marginTop: 4 }}>{voiceNotice}</Text>}
        {!!sttError && <Text style={{ color: COLORS.emergencyRed, fontSize: 12, fontWeight: '700', marginTop: 6 }}>{sttError}</Text>}
      </HealthcareCard>

      <HealthcareCard>
        <TextInput
          value={input}
          onChangeText={setInput}
          multiline
          placeholder="Tap Speak to dictate in EN/HI/TE, or describe symptoms..."
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <ActionButton
              label={recordingActive ? 'Stop Listening' : 'Speak (EN/HI/TE)'}
              variant={recordingActive ? 'danger' : 'secondary'}
              onPress={handleMicToggle}
            />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton
              label={attachedDoc ? `Report: ${attachedDoc.name.slice(0, 12)}` : 'Attach Lab Report'}
              variant="outline"
              onPress={handlePickDocument}
            />
          </View>
        </View>
        <ActionButton label={attachedDoc ? 'Analyze Attached Report' : 'Send to Healthcare AI'} loading={loading} onPress={sendQuery} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <View style={{ flex: 1 }}><ActionButton label="Speak Reply" variant="outline" onPress={handleSpeakLast} /></View>
          <View style={{ flex: 1 }}><ActionButton label="Stop Voice" variant="outline" onPress={() => stopClinicalVoice()} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
          {[0.85, 1.0, 1.15].map((r) => (
            <View key={r} style={{ flex: 1 }}>
              <ActionButton label={`${r}x`} variant={speechRate === r ? 'secondary' : 'outline'} onPress={() => setSpeechRate(r)} />
            </View>
          ))}
        </View>
      </HealthcareCard>

      {messages.map((m, idx) => (
        <HealthcareCard key={idx}>
          <Text style={{ fontWeight: '800', color: m.isEmergency ? COLORS.emergencyRed : COLORS.medicalTeal, fontSize: 12 }}>
            {m.role === 'user' ? 'You' : m.isEmergency ? 'EMERGENCY TRIAGE PROTOCOL' : 'Bharat HealthConnect AI'}
          </Text>
          <Text style={{ color: theme.text, fontSize: 14, marginTop: 4, lineHeight: 20 }}>{m.text}</Text>
          {m.isEmergency && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <View style={{ flex: 1 }}><ActionButton label="Call 112" variant="danger" onPress={() => Linking.openURL('tel:112')} /></View>
              <View style={{ flex: 1 }}><ActionButton label="Call 108 (Ambulance)" variant="danger" onPress={() => Linking.openURL('tel:108')} /></View>
            </View>
          )}
          {(m.citations || []).slice(0, 3).map((cit: any, ci: number) => (
            <Text key={ci} style={{ color: COLORS.healthcareBlue, fontSize: 11, marginTop: 4 }}>
              Source: {cit.title || cit.sourceName} ({cit.url})
            </Text>
          ))}
        </HealthcareCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 86, fontSize: 14, marginBottom: 10, textAlignVertical: 'top' },
});
