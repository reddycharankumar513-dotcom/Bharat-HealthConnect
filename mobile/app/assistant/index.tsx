import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, Alert, StyleSheet, Linking } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { SUPPORTED_LANGUAGES } from '@/locales/i18n';
import { BUNDLED_WHO_ICMR_FIRST_AID } from '@/database/sqlite';
import {
  inspectDeviceVoiceCapabilities,
  requestMicrophonePermission,
  speakClinicalResponse,
  stopClinicalVoice,
  VoiceCapabilityReport,
} from '@/services/speech/voiceService';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme, VoiceOrbVisual } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const RED_FLAG_RE = /chest pain|difficulty breathing|cannot breathe|unconscious|stroke|slurred speech|severe bleeding|seizure|suicid|overdose|choking/i;

export default function MultiAgentAssistantScreen() {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { language, setLanguage, manualOffline, networkConnected, speechRate, setSpeechRate } = useSettingsStore();
  const isOffline = manualOffline || !networkConnected;

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; citations?: any[]; isEmergency?: boolean }>>([]);
  const [loading, setLoading] = useState(false);
  const [voiceCap, setVoiceCap] = useState<VoiceCapabilityReport | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [recordingActive, setRecordingActive] = useState(false);
  const [attachedFile, setAttachedFile] = useState<string | null>(null);

  useEffect(() => {
    inspectDeviceVoiceCapabilities(language).then(setVoiceCap);
  }, [language]);

  const sendQuery = async () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');

    // Deterministic offline/online emergency red-flag bypass before any LLM delay
    if (RED_FLAG_RE.test(trimmed)) {
      const emergencyReply =
        'CRITICAL EMERGENCY WARNING: Call 112 or 108 immediately. Do not wait for chatbot responses. Tap Call 112 / 108 below.';
      setMessages((prev) => [...prev, { role: 'assistant', text: emergencyReply, isEmergency: true }]);
      return;
    }

    if (isOffline) {
      const offlineNote = BUNDLED_WHO_ICMR_FIRST_AID.map((g) => `• ${g.title}: ${g.steps[0]}`).join('\n');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `[OFFLINE MODE — Bundled WHO/ICMR Guidance (${language})]\n${offlineNote}\n\nNote: Live cloud Gemini/OpenAI reasoning is paused while offline; reconnect or download quantized packs in Offline Model Manager.`,
        },
      ]);
      return;
    }

    setLoading(true);
    try {
      const res: any = await healthcareApi.aiChat({
        message: attachedFile ? `${trimmed}\n[Attached document: ${attachedFile}]` : trimmed,
        language,
        inputMode: 'TEXT',
        consentHistoryUsed: false,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res?.reply || res?.message || 'Preliminary guidance generated. Always consult a licensed physician.',
          citations: res?.citations || [],
          isEmergency: Boolean(res?.redFlagTriggered),
        },
      ]);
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
    if (recordingActive) {
      setRecordingActive(false);
      Alert.alert('Transcript Preview Ready', 'Review or edit your transcript in the input box below before sending.');
      return;
    }
    const perm = await requestMicrophonePermission();
    if (!perm.granted) {
      Alert.alert('Microphone Permission Required', perm.reason || 'Allow microphone permission for voice input.');
      return;
    }
    setRecordingActive(true);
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
      setAttachedFile(res.assets[0].name);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <VoiceOrbVisual active={loading || recordingActive} size={68} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '900', fontSize: 16, color: theme.text }}>Multi-Agent Health Assistant</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
              <BadgePill label={isOffline ? 'OFFLINE BUNDLED' : 'ONLINE ORCHESTRATOR'} color={isOffline ? COLORS.warningAmber : COLORS.emerald} />
              <BadgePill label={language} />
            </View>
          </View>
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 8 }}>{t('aiDisclaimer')}</Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 13, color: theme.text, marginBottom: 6 }}>
          6-Language Voice & Text Selection (Non-Silent Availability Matrix)
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {SUPPORTED_LANGUAGES.map((l) => (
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
            Voice Notice ({language}): {voiceCap.fallbackMessage}
          </Text>
        )}
        {!!voiceNotice && <Text style={{ color: COLORS.warningAmber, fontSize: 11, marginTop: 4 }}>{voiceNotice}</Text>}
      </HealthcareCard>

      <HealthcareCard>
        <TextInput
          value={input}
          onChangeText={setInput}
          multiline
          placeholder="Describe symptoms, lab values, or edit voice transcript..."
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <ActionButton label={recordingActive ? 'Stop Mic' : 'Voice Mic'} variant={recordingActive ? 'danger' : 'secondary'} onPress={handleMicToggle} />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton label={attachedFile ? `File: ${attachedFile.slice(0, 10)}` : 'Attach Report'} variant="outline" onPress={handlePickDocument} />
          </View>
        </View>
        <ActionButton label="Send to Healthcare AI" loading={loading} onPress={sendQuery} />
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
              <View style={{ flex: 1 }}><ActionButton label="Call 108" variant="danger" onPress={() => Linking.openURL('tel:108')} /></View>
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
  input: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 80, fontSize: 14, marginBottom: 10, textAlignVertical: 'top' },
});
