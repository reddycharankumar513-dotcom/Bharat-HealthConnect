import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import { useOfflineModelsStore } from '@/stores/useOfflineModelsStore';
import {
  listOfflineQueue,
  purgeSensitiveOfflineRecords,
  readConsentedOfflineRecord,
  saveConsentedOfflineRecord,
} from '@/database/sqlite';
import { ApiClientError, mobileApi, redactSensitiveError } from '@/services/api/client';
import { inspectDeviceVoiceCapabilities, speakClinicalResponse } from '@/services/speech/voiceService';

describe('Offline SQLite Consent Cache, Sync Outbox, Voice Fallback & Security Redaction', () => {
  beforeEach(async () => {
    await purgeSensitiveOfflineRecords();
    await useSettingsStore.getState().setManualOffline(false);
  });

  test('offline consented PHR cache saves cleanly and purges completely on logout', async () => {
    await saveConsentedOfflineRecord('phr:test-user', { abhaId: '91-0000-0000-0001' }, 48);
    const loaded = await readConsentedOfflineRecord('phr:test-user');
    expect(loaded?.abhaId).toBe('91-0000-0000-0001');

    await useAuthStore.getState().setSessionDirect('mock-jwt', {
      id: 'test-user',
      fullName: 'Test Patient',
      email: 'patient@bharathealth.in',
      role: 'PATIENT',
    });
    await useAuthStore.getState().logout();
    const afterLogout = await readConsentedOfflineRecord('phr:test-user');
    expect(afterLogout).toBeNull();
  });

  test('offline appointment drafts stay PENDING until synced and resolve 409 conflict cleanly', async () => {
    await useSettingsStore.getState().setManualOffline(true);
    const draft = await useSyncStore.getState().enqueueAppointmentDraft({
      doctorId: 'doc-1',
      date: '2026-12-30',
      timeSlot: '11:00 AM',
      symptoms: 'Fever & Fatigue',
    });
    expect(draft.status).toBe('PENDING');

    // Mock 409 slot taken when reconnecting
    await useSettingsStore.getState().setManualOffline(false);
    const spy = jest.spyOn(mobileApi, 'post').mockRejectedValueOnce(
      new ApiClientError('Slot conflict', 409, 'SLOT_TAKEN')
    );
    await useSyncStore.getState().processSyncQueue();
    const rows = await listOfflineQueue();
    expect(rows[0].status).toBe('CONFLICT');
    spy.mockRestore();
  });

  test('offline model manager installs SQLite knowledge pack and rejects native C++ packs inside Expo Go', async () => {
    useOfflineModelsStore.setState({ isExpoGo: true });
    await useOfflineModelsStore.getState().startDownload('who-icmr-medquad-lite');
    const sqlitePack = useOfflineModelsStore.getState().packs.find((p) => p.id === 'who-icmr-medquad-lite');
    expect(sqlitePack?.installState).toBe('INSTALLED');

    await useOfflineModelsStore.getState().startDownload('whisper-tiny-multilingual-q5');
    const whisperPack = useOfflineModelsStore.getState().packs.find((p) => p.id === 'whisper-tiny-multilingual-q5');
    expect(whisperPack?.installState).toBe('UNSUPPORTED_IN_EXPO_GO');
  });

  test('voice capability reports missing OS TTS voices non-silently for Telugu', async () => {
    const cap = await inspectDeviceVoiceCapabilities('te-IN');
    expect(cap.ttsSupportedOnDevice).toBe(false);
    expect(cap.fallbackMessage).toBeTruthy();

    const speakRes = await speakClinicalResponse('నమస్కారం', 'te-IN', 1.0);
    expect(speakRes.spoken).toBe(false);
    expect(speakRes.notice).toBeTruthy();
  });

  test('redactSensitiveError strips Bearer tokens and API keys', () => {
    const raw = 'Request failed Authorization: Bearer eyJhbGciOi.abc.xyz apiKey=secret123';
    const clean = redactSensitiveError(raw);
    expect(clean).not.toContain('eyJhbGciOi');
    expect(clean).not.toContain('secret123');
    expect(clean).toContain('[REDACTED]');
  });
});
