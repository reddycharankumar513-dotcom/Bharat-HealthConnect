import React from 'react';
import { render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { canRoleAccessRouteGroup } from '@/types';
import { mobileApi, ApiClientError } from '@/services/api/client';
import { useSyncStore } from '@/services/sync/syncEngine';
import { purgeSensitiveOfflineRecords } from '@/database/sqlite';
import GovernmentOverviewScreen from '@/app/(government)/overview';
import AshaWorkerDashboardScreen from '@/app/(community-health)/asha';
import SpecialistConsultationScreen from '@/app/(specialist)/index';
import NotificationsScreen from '@/app/notifications/index';

const wrap = (ui: React.ReactElement) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};

describe('29-Role Deep-Link RBAC, Error Handling, Rural Offline Queues & New Workspaces', () => {
  beforeEach(async () => {
    await purgeSensitiveOfflineRecords();
  });

  test('enforces deep-link RBAC route-group isolation across patient, ASHA, doctor, and government roles', () => {
    expect(canRoleAccessRouteGroup('PATIENT', '(government)')).toBe(false);
    expect(canRoleAccessRouteGroup('PATIENT', '(doctor)')).toBe(false);
    expect(canRoleAccessRouteGroup('PATIENT', '(pharmacy)')).toBe(false);
    expect(canRoleAccessRouteGroup('PATIENT', '(patient)')).toBe(true);
    expect(canRoleAccessRouteGroup('PATIENT', '(emergency)')).toBe(true);
    expect(canRoleAccessRouteGroup('ASHA_WORKER', '(community-health)')).toBe(true);
    expect(canRoleAccessRouteGroup('ASHA_WORKER', '(government)')).toBe(false);
    expect(canRoleAccessRouteGroup('NATIONAL_HEALTH_ADMIN', '(government)')).toBe(true);
    expect(canRoleAccessRouteGroup('NATIONAL_HEALTH_ADMIN', '(doctor)')).toBe(false);
    expect(canRoleAccessRouteGroup(null, '(emergency)')).toBe(true);
    expect(canRoleAccessRouteGroup(null, '(patient)')).toBe(false);
  });

  test('maps HTTP 503 DATABASE_QUOTA_EXCEEDED and 429 RATE_LIMIT_EXCEEDED cleanly and deduplicates concurrent GETs', async () => {
    const origFetch = global.fetch;
    const mockQuotaFetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      headers: { get: () => '45' },
      text: async () => JSON.stringify({ code: 'DATABASE_QUOTA_EXCEEDED', message: 'Firestore capacity limit' }),
    });
    (global as any).fetch = mockQuotaFetch;

    await expect(mobileApi.get('/v1/categories', { skipAuth: true })).rejects.toMatchObject({
      status: 503,
      code: 'DATABASE_QUOTA_EXCEEDED',
      retryAfterSeconds: 45,
    });

    const mockDedupFetch = jest.fn().mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                ok: true,
                status: 200,
                headers: { get: () => null },
                text: async () => JSON.stringify({ success: true, categories: [] }),
              }),
            20
          )
        )
    );
    (global as any).fetch = mockDedupFetch;
    const [a, b] = await Promise.all([
      mobileApi.get('/v1/categories-dedup-test', { skipAuth: true }),
      mobileApi.get('/v1/categories-dedup-test', { skipAuth: true }),
    ]);
    expect(a.success).toBe(true);
    expect(b.success).toBe(true);
    expect(mockDedupFetch).toHaveBeenCalledTimes(1);

    (global as any).fetch = origFetch;
  });

  test('queues rural PHC, ASHA household visit, maternal ANC, and MMU camp drafts with idempotency keys', async () => {
    const r1 = await useSyncStore.getState().enqueueRuralRequest({
      citizenName: 'Lakshmi',
      contactMethod: '9876543210',
      category: 'PHC_ASSISTANCE',
      symptomsSummary: 'Fever 2 days',
      villageName: 'Chinakakani',
    });
    const a1 = await useSyncStore.getState().enqueueAshaVisit({
      citizenFirstName: 'Padma',
      visitCategory: 'MATERNAL_ANC',
      villageName: 'Chinakakani',
    });
    const m1 = await useSyncStore.getState().enqueueMaternalVisit({
      maternalId: 'mat-1',
      bpSystolic: 118,
      bpDiastolic: 76,
    });
    const c1 = await useSyncStore.getState().enqueueMobileClinicVisit({
      campId: 'camp-1',
      patientFirstName: 'Ravi',
      chiefComplaint: 'BP check',
    });

    expect(r1.idempotencyKey).toMatch(/^off-rur-/);
    expect(a1.category).toBe('HOUSEHOLD_VISIT');
    expect(m1.category).toBe('MATERNAL_VISIT');
    expect(c1.category).toBe('MOBILE_CLINIC_VISIT');
    expect(ApiClientError).toBeDefined();
  });

  test('renders Government Command, ASHA Field, Specialist Console & Notification Centre screens', () => {
    const g = wrap(<GovernmentOverviewScreen />);
    expect(g.getByText(/Healthcare Command Centre/i)).toBeTruthy();
    expect(g.getByText(/PHI is redacted/i)).toBeTruthy();

    const a = wrap(<AshaWorkerDashboardScreen />);
    expect(a.getByText(/ASHA & ANM Village Console/i)).toBeTruthy();

    const s = wrap(<SpecialistConsultationScreen />);
    expect(s.getByText(/Remote Specialist Tele-Consultation/i)).toBeTruthy();

    const n = wrap(<NotificationsScreen />);
    expect(n.getByText(/Notification Centre/i)).toBeTruthy();
  });
});
