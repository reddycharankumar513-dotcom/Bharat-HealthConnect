import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system';
import {
  inspectRawOfflineStorageForAudit,
  isEncryptedRecordString,
  purgeSensitiveOfflineRecords,
  readConsentedOfflineRecord,
  saveConsentedOfflineRecord,
} from '@/database/sqlite';
import { healthcareApi } from '@/services/api/healthcareApi';
import { getSecureSosToken } from '@/services/api/client';
import { isWebOnlyRole } from '@/types';
import MultiAgentAssistantScreen from '@/app/assistant/index';
import DoctorConsultationsScreen from '@/app/(doctor)/consultations';
import PatientRecordsScreen from '@/app/(patient)/records';

const wrap = (ui: React.ReactElement) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};

describe('Mobile v1 Encryption, SOS Contract, RBAC Scope, PDF & Multilingual AI Workflows', () => {
  beforeEach(async () => {
    await purgeSensitiveOfflineRecords();
  });

  test('offline SQLite health records are encrypted with AES-256-GCM at rest and wiped on purge', async () => {
    const samplePhr = { abhaId: '91-1234-5678-9999', diagnosis: 'Seasonal Allergic Rhinitis' };
    await saveConsentedOfflineRecord('phr:enc-test', samplePhr, 48);

    const rawStored = await inspectRawOfflineStorageForAudit('phr:enc-test');
    expect(rawStored).toBeTruthy();
    expect(isEncryptedRecordString(rawStored!)).toBe(true);
    expect(rawStored).not.toContain('Seasonal Allergic Rhinitis');
    expect(rawStored).not.toContain('91-1234-5678-9999');

    const decrypted = await readConsentedOfflineRecord<typeof samplePhr>('phr:enc-test');
    expect(decrypted?.abhaId).toBe('91-1234-5678-9999');
    expect(decrypted?.diagnosis).toBe('Seasonal Allergic Rhinitis');

    await purgeSensitiveOfflineRecords();
    const afterPurge = await readConsentedOfflineRecord('phr:enc-test');
    expect(afterPurge).toBeNull();
  });

  test('SOS dispatch sends backend-aligned GPS fields and attaches X-SOS-Token on track and cancel', async () => {
    const origFetch = global.fetch;
    const calls: Array<{ url: string; method: string; headers: any; body: any }> = [];
    (global as any).fetch = jest.fn(async (url: string, init: any) => {
      calls.push({
        url,
        method: init?.method || 'GET',
        headers: init?.headers || {},
        body: init?.body ? JSON.parse(init.body) : null,
      });
      if (url.endsWith('/emergency/sos')) {
        return {
          ok: true,
          status: 201,
          headers: { get: () => null },
          text: async () =>
            JSON.stringify({
              success: true,
              request: { id: 'req-1', sosRef: 'SOS-2026-0001', trackingToken: 'tok-secret-999', state: 'PROVIDERS_ALERTED' },
            }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => JSON.stringify({ success: true, request: { sosRef: 'SOS-2026-0001', state: 'CANCELLED' } }),
      };
    });

    await healthcareApi.triggerSos({
      lat: 17.4156,
      lng: 78.4347,
      gpsAccuracyM: 12,
      locationSource: 'GPS',
      emergencyType: 'CARDIAC',
      callerPhone: '9876543210',
      forSelf: true,
    });

    expect(calls[0].body).toMatchObject({ lat: 17.4156, lng: 78.4347, gpsAccuracyM: 12, locationSource: 'GPS' });
    const storedTok = await getSecureSosToken('SOS-2026-0001');
    expect(storedTok).toBe('tok-secret-999');

    await healthcareApi.trackSos('SOS-2026-0001');
    expect(calls[1].headers['X-SOS-Token']).toBe('tok-secret-999');

    await healthcareApi.cancelSos('SOS-2026-0001', 'Mistake');
    expect(calls[2].headers['X-SOS-Token']).toBe('tok-secret-999');
    expect(await getSecureSosToken('SOS-2026-0001')).toBeNull();

    (global as any).fetch = origFetch;
  });

  test('identifies Hospital Admin & Government Command roles as Web-Only while keeping Mobile v1 roles native', () => {
    expect(isWebOnlyRole('PATIENT')).toBe(false);
    expect(isWebOnlyRole('DOCTOR')).toBe(false);
    expect(isWebOnlyRole('PHARMACIST')).toBe(false);
    expect(isWebOnlyRole('LAB_STAFF')).toBe(false);
    expect(isWebOnlyRole('AMBULANCE_OPERATOR')).toBe(false);
    expect(isWebOnlyRole('HOSPITAL_ADMIN')).toBe(true);
    expect(isWebOnlyRole('CENTRAL_ADMIN')).toBe(true);
    expect(isWebOnlyRole('NATIONAL_HEALTH_ADMIN')).toBe(true);
    expect(isWebOnlyRole('STATE_HEALTH_ADMIN')).toBe(true);
  });

  test('protected Rx & Lab PDF download rejects when unauthenticated and writes private cache when authorized', async () => {
    await expect(healthcareApi.downloadPrescriptionPdf('rx-1', 'BHC-RX-20261229-000001')).rejects.toMatchObject({
      status: 401,
    });

    const { useAuthStore } = require('@/stores/useAuthStore');
    await useAuthStore.getState().setSessionDirect('jwt-rx-viewer', {
      id: 'pat-1',
      fullName: 'Ravi',
      email: 'patient@bharathealth.in',
      role: 'PATIENT',
    });

    const uri = await healthcareApi.downloadLabReportPdf('rep-1', 'BHC-LAB-20261229-000001');
    expect(uri).toContain('BHC-LAB-20261229-000001.pdf');
    expect(FileSystem.downloadAsync).toHaveBeenCalled();

    await useAuthStore.getState().logout();
  });

  test('AI assistant renders EN/HI/TE voice selector, non-diagnosis disclaimer, and deterministic 108/112 escalation', async () => {
    const { getByText, getAllByText, getByPlaceholderText } = wrap(<MultiAgentAssistantScreen />);
    await waitFor(() => expect(getByText(/Preliminary health guidance only/i)).toBeTruthy());
    expect(getAllByText(/English/).length).toBeGreaterThanOrEqual(1);
    expect(getAllByText(/हिन्दी/).length).toBeGreaterThanOrEqual(1);
    expect(getAllByText(/తెలుగు/).length).toBeGreaterThanOrEqual(1);

    fireEvent.changeText(
      getByPlaceholderText(/Tap Speak to dictate/i),
      'Severe chest pain and difficulty breathing'
    );
    fireEvent.press(getByText('Send to Healthcare AI'));
    expect(getByText(/CRITICAL EMERGENCY WARNING: Call 108 or 112 immediately/i)).toBeTruthy();
  });

  test('Doctor e-Rx screen & Patient Health Records screen render structured workflows cleanly', () => {
    const doc = wrap(<DoctorConsultationsScreen />);
    expect(doc.getByText(/Consultation & e-Rx Writer/i)).toBeTruthy();
    expect(doc.getByText(/Only authorized physicians issue prescriptions/i)).toBeTruthy();

    const pat = wrap(<PatientRecordsScreen />);
    expect(pat.getByText(/Digital Health Records & Locker/i)).toBeTruthy();
    expect(pat.getByText(/Encrypted Offline PHR Cache/i)).toBeTruthy();
  });
});
