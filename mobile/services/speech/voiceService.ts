import * as Speech from 'expo-speech';
import { AudioModule } from 'expo-audio';
import { SupportedLanguage } from '@/types';
import { SUPPORTED_LANGUAGES } from '@/locales/i18n';

export interface VoiceCapabilityReport {
  language: SupportedLanguage;
  ttsSupportedOnDevice: boolean;
  availableVoicesCount: number;
  offlineWhisperReady: boolean;
  fallbackMessage: string | null;
}

export async function inspectDeviceVoiceCapabilities(language: SupportedLanguage): Promise<VoiceCapabilityReport> {
  const prefix = language.split('-')[0].toLowerCase();
  const meta = SUPPORTED_LANGUAGES.find((l) => l.code === language);
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const matches = voices.filter((v) => String(v.language || '').toLowerCase().startsWith(prefix));
    if (matches.length === 0) {
      return {
        language,
        ttsSupportedOnDevice: false,
        availableVoicesCount: 0,
        offlineWhisperReady: meta?.whisperSttSupported ?? true,
        fallbackMessage: meta?.speechTtsSupportedOfflineNote || 'Device voice unavailable; displaying text response cleanly.',
      };
    }
    return {
      language,
      ttsSupportedOnDevice: true,
      availableVoicesCount: matches.length,
      offlineWhisperReady: meta?.whisperSttSupported ?? true,
      fallbackMessage: null,
    };
  } catch {
    return {
      language,
      ttsSupportedOnDevice: false,
      availableVoicesCount: 0,
      offlineWhisperReady: true,
      fallbackMessage: 'Speech engine unavailable in current runtime; using visual text transcript.',
    };
  }
}

export async function speakClinicalResponse(
  text: string,
  language: SupportedLanguage,
  rate = 1.0
): Promise<{ spoken: boolean; notice?: string }> {
  const cap = await inspectDeviceVoiceCapabilities(language);
  try {
    Speech.stop();
  } catch {}

  if (!cap.ttsSupportedOnDevice) {
    return { spoken: false, notice: cap.fallbackMessage || 'OS voice pack missing for selected language.' };
  }

  try {
    Speech.speak(text.slice(0, 1200), { language, rate, pitch: 1.0 });
    return { spoken: true };
  } catch {
    return { spoken: false, notice: 'Unable to play voice output; read text summary above.' };
  }
}

export function stopClinicalVoice(): void {
  try {
    Speech.stop();
  } catch {}
}

export async function requestMicrophonePermission(): Promise<{ granted: boolean; reason?: string }> {
  try {
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    return { granted: perm.granted, reason: perm.granted ? undefined : 'Microphone permission denied by user.' };
  } catch {
    return { granted: false, reason: 'Audio recording module unavailable in current environment.' };
  }
}
