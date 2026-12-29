import React, { useState } from 'react';
import { View, Text, ScrollView, Switch, Alert, Share, RefreshControl, StyleSheet } from 'react-native';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { purgeSensitiveOfflineRecords, readConsentedOfflineRecord, saveConsentedOfflineRecord } from '@/database/sqlite';
import {
  ActionButton,
  BadgePill,
  EmptyStateCard,
  ErrorBannerCard,
  HealthcareCard,
  SkeletonCard,
  useAppTheme,
} from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PatientRecordsScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const { offlineRecordCacheConsent, setOfflineRecordCacheConsent } = useSettingsStore();

  const [activeTab, setActiveTab] = useState<'rx' | 'labs' | 'consent'>('rx');
  const [fhirBundle, setFhirBundle] = useState<any | null>(null);
  const [hapiValidationResult, setHapiValidationResult] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: phrRes, isFetching: fPhr, error: ePhr, refetch: rPhr } = useQuery({
    queryKey: ['my-phr', user?.id],
    queryFn: async () => {
      try {
        const res = await healthcareApi.getMyPhr();
        if (offlineRecordCacheConsent && res?.phr) {
          await saveConsentedOfflineRecord(`phr:${user?.id}`, res.phr, 48);
        }
        return res;
      } catch (e) {
        if (offlineRecordCacheConsent) {
          const cached = await readConsentedOfflineRecord(`phr:${user?.id}`);
          if (cached) return { success: true, phr: cached, fromOfflineCache: true };
        }
        throw e;
      }
    },
  });

  const { data: rxRes, isFetching: fRx, refetch: rRx } = useQuery({
    queryKey: ['my-prescriptions', user?.id],
    queryFn: async () => {
      try {
        const res = await healthcareApi.listPrescriptions();
        if (offlineRecordCacheConsent && res?.prescriptions) {
          await saveConsentedOfflineRecord(`rx:${user?.id}`, res.prescriptions, 48);
        }
        return res;
      } catch (e) {
        if (offlineRecordCacheConsent) {
          const cached = await readConsentedOfflineRecord(`rx:${user?.id}`);
          if (cached) return { success: true, prescriptions: cached, fromOfflineCache: true };
        }
        throw e;
      }
    },
  });

  const { data: labRes, isFetching: fLab, refetch: rLab } = useQuery({
    queryKey: ['my-lab-reports', user?.id],
    queryFn: async () => {
      try {
        const res = await healthcareApi.listMyReports();
        if (offlineRecordCacheConsent && res?.reports) {
          await saveConsentedOfflineRecord(`labs:${user?.id}`, res.reports, 48);
        }
        return res;
      } catch (e) {
        if (offlineRecordCacheConsent) {
          const cached = await readConsentedOfflineRecord(`labs:${user?.id}`);
          if (cached) return { success: true, reports: cached, fromOfflineCache: true };
        }
        throw e;
      }
    },
  });

  const { data: consentRes, isFetching: fCons, refetch: rCons } = useQuery({
    queryKey: ['abdm-consents'],
    queryFn: () => healthcareApi.getConsents(),
  });

  const phr = phrRes?.phr;
  const patientId = phr?.id;
  const prescriptions = rxRes?.prescriptions || phr?.prescriptionRecords || [];
  const reports = labRes?.reports || phr?.diagnosticReports || [];
  const consents = consentRes?.consents || [];

  const handleToggleOfflineCache = async (enabled: boolean) => {
    await setOfflineRecordCacheConsent(enabled);
    if (!enabled) {
      await purgeSensitiveOfflineRecords();
      Alert.alert('Encrypted Cache Purged', 'Sensitive offline records & encryption keys removed from this device.');
    } else {
      await Promise.all([
        phr ? saveConsentedOfflineRecord(`phr:${user?.id}`, phr, 48) : Promise.resolve(),
        prescriptions.length ? saveConsentedOfflineRecord(`rx:${user?.id}`, prescriptions, 48) : Promise.resolve(),
        reports.length ? saveConsentedOfflineRecord(`labs:${user?.id}`, reports, 48) : Promise.resolve(),
      ]);
      Alert.alert(
        'Encrypted Offline Locker Enabled',
        'Authorized health records saved locally with AES-256-GCM encryption, 48h auto-expiry, and logout wipe.'
      );
    }
  };

  const openProtectedPdf = async (kind: 'rx' | 'lab', id: string, refNo?: string) => {
    setBusyId(id);
    try {
      const uri =
        kind === 'rx'
          ? await healthcareApi.downloadPrescriptionPdf(id, refNo)
          : await healthcareApi.downloadLabReportPdf(id, refNo);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${refNo || id}.pdf` });
      } else {
        Alert.alert('PDF Saved', `Saved to private cache: ${uri}`);
      }
    } catch (err: any) {
      Alert.alert('PDF Notice', err?.message || 'Unable to download PDF.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondConsent = async (consentId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await healthcareApi.respondToConsentRequest(consentId, { decision, durationDays: 30 });
      qc.invalidateQueries({ queryKey: ['abdm-consents'] });
      Alert.alert(
        decision === 'APPROVED' ? 'Consent Approved' : 'Consent Rejected',
        decision === 'APPROVED'
          ? 'Doctor may now view your selected records for 30 days.'
          : 'Doctor request rejected.'
      );
    } catch (err: any) {
      Alert.alert('Consent Notice', err?.message || 'Unable to update consent.');
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    try {
      await healthcareApi.revokeConsent(consentId);
      qc.invalidateQueries({ queryKey: ['abdm-consents'] });
      Alert.alert('Consent Revoked', 'Clinician access blocked immediately (enforced with HTTP 403).');
    } catch (err: any) {
      Alert.alert('Revoke Notice', err?.message || 'Failed to revoke consent.');
    }
  };

  const handleExportFhir = async () => {
    if (!patientId) return;
    setBusyId('fhir');
    try {
      const res: any = await healthcareApi.exportFhirBundle(patientId);
      setFhirBundle(res?.fhirBundle || null);
      Alert.alert('FHIR R4 Exported', `Bundle with ${res?.fhirBundle?.entry?.length || 0} HL7 FHIR R4 entries ready.`);
    } catch (err: any) {
      Alert.alert('FHIR Error', err?.message || 'Unable to export FHIR R4 bundle.');
    } finally {
      setBusyId(null);
    }
  };

  const handleValidateHapi = async () => {
    if (!fhirBundle) return;
    setBusyId('hapi-val');
    try {
      const res: any = await healthcareApi.hapiValidate(fhirBundle);
      setHapiValidationResult(`Source: ${res?.validationSource} · Valid: ${res?.valid}`);
    } catch (err: any) {
      setHapiValidationResult(`Validation failed: ${err?.message}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={fPhr || fRx || fLab || fCons}
          onRefresh={() => {
            rPhr();
            rRx();
            rLab();
            rCons();
          }}
        />
      }
    >
      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.heading, { color: theme.text }]}>Digital Health Records &amp; Locker</Text>
          {(phrRes?.fromOfflineCache || rxRes?.fromOfflineCache || labRes?.fromOfflineCache) && (
            <BadgePill label="ENCRYPTED OFFLINE" color={COLORS.warningAmber} />
          )}
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Prescriptions: {prescriptions.length} · Diagnostic Reports: {reports.length} · Consents: {consents.length}
        </Text>

        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontWeight: '700', color: theme.text, fontSize: 13 }}>Encrypted Offline PHR Cache (AES-256-GCM)</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>Opt-in. Encrypted key stored in SecureStore; 48h TTL + purged on logout.</Text>
          </View>
          <Switch value={offlineRecordCacheConsent} onValueChange={handleToggleOfflineCache} />
        </View>
      </HealthcareCard>

      {!!ePhr && (
        <ErrorBannerCard
          message={(ePhr as any)?.message || 'Unable to sync records'}
          code={(ePhr as any)?.code}
          onRetry={() => {
            rPhr();
            rRx();
            rLab();
          }}
        />
      )}

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <ActionButton label={`Prescriptions (${prescriptions.length})`} variant={activeTab === 'rx' ? 'primary' : 'outline'} onPress={() => setActiveTab('rx')} />
        </View>
        <View style={{ flex: 1 }}>
          <ActionButton label={`Reports (${reports.length})`} variant={activeTab === 'labs' ? 'primary' : 'outline'} onPress={() => setActiveTab('labs')} />
        </View>
        <View style={{ flex: 1 }}>
          <ActionButton label={`Consent (${consents.length})`} variant={activeTab === 'consent' ? 'primary' : 'outline'} onPress={() => setActiveTab('consent')} />
        </View>
      </View>

      {activeTab === 'rx' && (
        <>
          {fRx && prescriptions.length === 0 ? (
            <SkeletonCard lines={3} />
          ) : prescriptions.length === 0 ? (
            <EmptyStateCard title="No Prescriptions Yet" description="Signed doctor prescriptions appear here with PDF download." />
          ) : (
            prescriptions.map((rx: any) => (
              <HealthcareCard key={rx.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontWeight: '800', color: theme.text }}>{rx.prescriptionNumber || rx.id}</Text>
                  <BadgePill label={rx.status || 'ISSUED'} color={COLORS.medicalTeal} />
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                  Dr. {rx.doctor?.user?.fullName || rx.doctorName || 'Clinician'} · {rx.diagnosis || 'OPD Consultation'}
                </Text>
                {(rx.items || []).map((item: any, idx: number) => (
                  <Text key={idx} style={{ color: theme.text, fontSize: 12, marginTop: 4 }}>
                    • {item.medicineName} ({item.dosage}) · {item.frequency} · {item.duration}
                  </Text>
                ))}
                <View style={{ marginTop: 10 }}>
                  <ActionButton
                    label="Download / View Rx PDF"
                    variant="secondary"
                    loading={busyId === rx.id}
                    onPress={() => openProtectedPdf('rx', rx.id, rx.prescriptionNumber)}
                  />
                </View>
              </HealthcareCard>
            ))
          )}
        </>
      )}

      {activeTab === 'labs' && (
        <>
          {fLab && reports.length === 0 ? (
            <SkeletonCard lines={3} />
          ) : reports.length === 0 ? (
            <EmptyStateCard title="No Diagnostic Reports Yet" description="Verified laboratory reports automatically publish here." />
          ) : (
            reports.map((rep: any) => (
              <HealthcareCard key={rep.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontWeight: '800', color: theme.text }}>{rep.testName || rep.reportNumber}</Text>
                  <BadgePill label={rep.status || 'PUBLISHED'} color={COLORS.healthcareBlue} />
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                  Ref: {rep.reportNumber} · Pathologist: {rep.pathologistName || 'Verified Lab'}
                </Text>
                {(rep.entries || []).slice(0, 4).map((ent: any, idx: number) => (
                  <Text key={idx} style={{ color: ent.flag && ent.flag !== 'NORMAL' ? COLORS.emergencyRed : theme.text, fontSize: 12, marginTop: 4 }}>
                    • {ent.parameterName}: {ent.observedValue} {ent.unit} (Ref: {ent.referenceRange}) [{ent.flag || 'NORMAL'}]
                  </Text>
                ))}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton
                      label="Download Report PDF"
                      variant="secondary"
                      loading={busyId === rep.id}
                      onPress={() => openProtectedPdf('lab', rep.id, rep.reportNumber)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton
                      label="Explain with AI"
                      variant="outline"
                      onPress={() =>
                        router.push({
                          pathname: '/assistant',
                          params: { reportSummary: `${rep.testName} (${rep.reportNumber}): ${rep.summaryNotes || 'Explain parameters'}` },
                        } as any)
                      }
                    />
                  </View>
                </View>
              </HealthcareCard>
            ))
          )}
        </>
      )}

      {activeTab === 'consent' && (
        <>
          <HealthcareCard>
            <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Patient ABHA Consent Controls (R4)</Text>
            {consents.length === 0 ? (
              <EmptyStateCard title="No Active Consent Requests" description="Doctor requests to inspect your clinical history appear here for explicit approval." />
            ) : (
              consents.map((c: any) => {
                const isPending = c.status === 'PENDING';
                const isActive = c.status === 'ACTIVE' || c.status === 'APPROVED';
                return (
                  <View key={c.id} style={[styles.consentRow, { borderColor: theme.cardBorder }]}>
                    <Text style={{ color: theme.text, fontWeight: '800' }}>{c.doctorName || c.doctor?.fullName || 'Doctor'}</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
                      {c.hospitalName || 'Hospital'} · Purpose: {c.purpose || 'Clinical Evaluation'}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 8 }}>
                      Scope: {c.scope} · Status: {c.status}
                    </Text>
                    {isPending && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <ActionButton label="Approve (30d)" onPress={() => handleRespondConsent(c.id, 'APPROVED')} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <ActionButton label="Reject" variant="danger" onPress={() => handleRespondConsent(c.id, 'REJECTED')} />
                        </View>
                      </View>
                    )}
                    {isActive && (
                      <ActionButton label="Revoke Access Immediately" variant="danger" onPress={() => handleRevokeConsent(c.id)} />
                    )}
                  </View>
                );
              })
            )}
          </HealthcareCard>

          <HealthcareCard>
            <Text style={[styles.heading, { color: theme.text }]}>HL7 FHIR R4 Bundle Export</Text>
            <View style={{ gap: 8, marginTop: 8 }}>
              <ActionButton label="Export Patient HL7 FHIR R4 Bundle" onPress={handleExportFhir} loading={busyId === 'fhir'} />
              {fhirBundle && (
                <>
                  <ActionButton label="Validate via Remote HAPI R4 ($validate)" variant="secondary" onPress={handleValidateHapi} loading={busyId === 'hapi-val'} />
                  <ActionButton
                    label="Share FHIR R4 JSON"
                    variant="outline"
                    onPress={() => Share.share({ title: 'FHIR R4 Bundle', message: JSON.stringify(fhirBundle, null, 2).slice(0, 4000) })}
                  />
                </>
              )}
              {!!hapiValidationResult && <Text style={{ color: COLORS.emerald, fontWeight: '700', fontSize: 12 }}>{hapiValidationResult}</Text>}
            </View>
          </HealthcareCard>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  heading: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  consentRow: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 10 },
});
