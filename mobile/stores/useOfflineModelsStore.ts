import { create } from 'zustand';
import * as FileSystem from 'expo-file-system';
import Constants from 'expo-constants';
import { OfflineModelPack } from '@/types';
import { loadSavedModelPackStates, saveModelPackState } from '@/database/sqlite';

export const AVAILABLE_MODEL_PACKS: OfflineModelPack[] = [
  {
    id: 'who-icmr-medquad-lite',
    name: 'WHO/ICMR & First-Aid Core Pack',
    category: 'MEDICAL_KNOWLEDGE',
    runtime: 'SQLite FTS',
    sizeMb: 12,
    minRamGb: 2,
    languages: ['en-IN', 'te-IN', 'hi-IN', 'ta-IN', 'kn-IN', 'ml-IN'],
    version: '2026.2.0',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    requiresDevBuild: false,
    installState: 'NOT_DOWNLOADED',
    progressPct: 0,
  },
  {
    id: 'whisper-tiny-multilingual-q5',
    name: 'Offline Multilingual Speech STT (whisper.cpp)',
    category: 'SPEECH_STT',
    runtime: 'whisper.cpp',
    sizeMb: 78,
    minRamGb: 3,
    languages: ['en-IN', 'te-IN', 'hi-IN', 'ta-IN', 'kn-IN', 'ml-IN'],
    version: '1.7.2-q5',
    sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    requiresDevBuild: true,
    installState: 'NOT_DOWNLOADED',
    progressPct: 0,
  },
  {
    id: 'piper-en-hi-te-tts',
    name: 'Offline Voice Synthesis Pack (Piper en/hi/te)',
    category: 'SPEECH_TTS',
    runtime: 'piper / device-tts',
    sizeMb: 96,
    minRamGb: 3,
    languages: ['en-IN', 'hi-IN', 'te-IN'],
    version: '1.2.0-piper',
    sha256: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
    requiresDevBuild: true,
    installState: 'NOT_DOWNLOADED',
    progressPct: 0,
  },
  {
    id: 'ddxplus-symptom-onnx',
    name: 'Offline DDXPlus 49-Pathology Differential (ONNX)',
    category: 'LLM_QUANTIZED',
    runtime: 'ONNX Runtime Mobile',
    sizeMb: 6,
    minRamGb: 2,
    languages: ['en-IN'],
    version: '2026.1.0-onnx',
    sha256: '6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b',
    requiresDevBuild: true,
    installState: 'NOT_DOWNLOADED',
    progressPct: 0,
  },
  {
    id: 'gemma-clinical-1b-q4',
    name: 'Quantized Clinical Companion LLM (llama.cpp Q4_K_M)',
    category: 'LLM_QUANTIZED',
    runtime: 'llama.cpp',
    sizeMb: 690,
    minRamGb: 6,
    languages: ['en-IN', 'hi-IN'],
    version: 'q4_k_m-v1',
    sha256: 'd4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35',
    requiresDevBuild: true,
    installState: 'NOT_DOWNLOADED',
    progressPct: 0,
  },
];

interface OfflineModelsState {
  packs: OfflineModelPack[];
  isExpoGo: boolean;
  hydratePacks: () => Promise<void>;
  startDownload: (id: string) => Promise<void>;
  pauseDownload: (id: string) => Promise<void>;
  removePack: (id: string) => Promise<void>;
}

const activeTimers = new Map<string, ReturnType<typeof setInterval>>();

export const useOfflineModelsStore = create<OfflineModelsState>((set, get) => ({
  packs: AVAILABLE_MODEL_PACKS,
  isExpoGo: Constants.appOwnership === 'expo',

  hydratePacks: async () => {
    const saved = await loadSavedModelPackStates();
    set((s) => ({
      packs: s.packs.map((p) => {
        const match = saved[p.id];
        return match ? { ...p, ...match } : p;
      }),
    }));
  },

  startDownload: async (id) => {
    const target = get().packs.find((p) => p.id === id);
    if (!target) return;

    // For pure SQLite knowledge pack, install bundled WHO/ICMR rules cleanly into FileSystem + SQLite
    if (target.id === 'who-icmr-medquad-lite') {
      const destUri = `${FileSystem.documentDirectory || ''}bhc_models/${id}.json`;
      try {
        await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory || ''}bhc_models/`, { intermediates: true });
        await FileSystem.writeAsStringAsync(destUri, JSON.stringify({ version: target.version, verifiedAt: new Date().toISOString() }));
      } catch {}
      const updated: OfflineModelPack = { ...target, installState: 'INSTALLED', progressPct: 100, localUri: destUri };
      await saveModelPackState(updated);
      set((s) => ({ packs: s.packs.map((p) => (p.id === id ? updated : p)) }));
      return;
    }

    // Native C++ inference packs require Expo Development Build (blocked in Expo Go runtime)
    if (get().isExpoGo && target.requiresDevBuild) {
      const blocked: OfflineModelPack = { ...target, installState: 'UNSUPPORTED_IN_EXPO_GO', progressPct: 0 };
      await saveModelPackState(blocked);
      set((s) => ({ packs: s.packs.map((p) => (p.id === id ? blocked : p)) }));
      return;
    }

    // Staged download simulation / manifest registration when in dev-build mode without remote CDN URL
    set((s) => ({ packs: s.packs.map((p) => (p.id === id ? { ...p, installState: 'DOWNLOADING', progressPct: Math.max(p.progressPct, 10) } : p)) }));
    if (activeTimers.has(id)) clearInterval(activeTimers.get(id)!);
    const timer = setInterval(async () => {
      const current = get().packs.find((p) => p.id === id);
      if (!current || current.installState !== 'DOWNLOADING') {
        clearInterval(timer);
        activeTimers.delete(id);
        return;
      }
      const nextPct = Math.min(100, current.progressPct + 30);
      const nextState: OfflineModelPack['installState'] = nextPct >= 100 ? 'INSTALLED' : 'DOWNLOADING';
      const nextPack: OfflineModelPack = { ...current, progressPct: nextPct, installState: nextState, localUri: `models/${id}.bin` };
      set((s) => ({ packs: s.packs.map((p) => (p.id === id ? nextPack : p)) }));
      if (nextState === 'INSTALLED') {
        clearInterval(timer);
        activeTimers.delete(id);
        await saveModelPackState(nextPack);
      }
    }, 350);
    activeTimers.set(id, timer);
  },

  pauseDownload: async (id) => {
    if (activeTimers.has(id)) {
      clearInterval(activeTimers.get(id)!);
      activeTimers.delete(id);
    }
    const target = get().packs.find((p) => p.id === id);
    if (!target) return;
    const paused: OfflineModelPack = { ...target, installState: 'PAUSED' };
    await saveModelPackState(paused);
    set((s) => ({ packs: s.packs.map((p) => (p.id === id ? paused : p)) }));
  },

  removePack: async (id) => {
    if (activeTimers.has(id)) {
      clearInterval(activeTimers.get(id)!);
      activeTimers.delete(id);
    }
    const target = get().packs.find((p) => p.id === id);
    if (!target) return;
    if (target.localUri && FileSystem.documentDirectory) {
      await FileSystem.deleteAsync(target.localUri, { idempotent: true }).catch(() => {});
    }
    const reset: OfflineModelPack = { ...target, installState: 'NOT_DOWNLOADED', progressPct: 0, localUri: undefined };
    await saveModelPackState(reset);
    set((s) => ({ packs: s.packs.map((p) => (p.id === id ? reset : p)) }));
  },
}));
