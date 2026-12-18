import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { SupportedLanguage } from '@/types';
import { setApiOfflineState } from '@/services/api/client';
import i18n from '@/locales/i18n';

const STORAGE_KEY = 'bhc_mobile_settings_v1';

interface SettingsState {
  language: SupportedLanguage;
  isDark: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  fontScale: number;
  manualOffline: boolean;
  networkConnected: boolean;
  onboardingCompleted: boolean;
  offlineRecordCacheConsent: boolean;
  speechRate: number;
  hydrateSettings: () => Promise<void>;
  setLanguage: (lang: SupportedLanguage) => Promise<void>;
  toggleDark: () => Promise<void>;
  toggleReducedMotion: () => Promise<void>;
  toggleHighContrast: () => Promise<void>;
  setFontScale: (scale: number) => Promise<void>;
  setManualOffline: (offline: boolean) => Promise<void>;
  setNetworkConnected: (connected: boolean) => void;
  setOnboardingCompleted: (done: boolean) => Promise<void>;
  setOfflineRecordCacheConsent: (granted: boolean) => Promise<void>;
  setSpeechRate: (rate: number) => Promise<void>;
}

function persistSlice(state: SettingsState) {
  const snapshot = {
    language: state.language,
    isDark: state.isDark,
    reducedMotion: state.reducedMotion,
    highContrast: state.highContrast,
    fontScale: state.fontScale,
    manualOffline: state.manualOffline,
    onboardingCompleted: state.onboardingCompleted,
    offlineRecordCacheConsent: state.offlineRecordCacheConsent,
    speechRate: state.speechRate,
  };
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot)).catch(() => {});
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  language: 'en-IN',
  isDark: false,
  reducedMotion: false,
  highContrast: false,
  fontScale: 1.0,
  manualOffline: false,
  networkConnected: true,
  onboardingCompleted: false,
  offlineRecordCacheConsent: false,
  speechRate: 1.0,

  hydrateSettings: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.language) i18n.changeLanguage(parsed.language).catch(() => {});
        setApiOfflineState(Boolean(parsed.manualOffline));
        set({ ...parsed });
      }
    } catch {}
  },

  setLanguage: async (language) => {
    await i18n.changeLanguage(language).catch(() => {});
    set({ language });
    persistSlice(get());
  },

  toggleDark: async () => {
    set((s) => ({ isDark: !s.isDark }));
    persistSlice(get());
  },

  toggleReducedMotion: async () => {
    set((s) => ({ reducedMotion: !s.reducedMotion }));
    persistSlice(get());
  },

  toggleHighContrast: async () => {
    set((s) => ({ highContrast: !s.highContrast }));
    persistSlice(get());
  },

  setFontScale: async (fontScale) => {
    set({ fontScale });
    persistSlice(get());
  },

  setManualOffline: async (manualOffline) => {
    set({ manualOffline });
    setApiOfflineState(manualOffline || !get().networkConnected);
    persistSlice(get());
  },

  setNetworkConnected: (networkConnected) => {
    set({ networkConnected });
    setApiOfflineState(get().manualOffline || !networkConnected);
  },

  setOnboardingCompleted: async (onboardingCompleted) => {
    set({ onboardingCompleted });
    persistSlice(get());
  },

  setOfflineRecordCacheConsent: async (offlineRecordCacheConsent) => {
    set({ offlineRecordCacheConsent });
    persistSlice(get());
  },

  setSpeechRate: async (speechRate) => {
    set({ speechRate });
    persistSlice(get());
  },
}));
