import React, { useState } from 'react';
import { View, Text, ScrollView, Switch, Alert, Share, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { purgeSensitiveOfflineRecords, readConsentedOfflineRecord, saveConsentedOfflineRecord } from '@/database/sqlite';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PatientRecordsScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const { offlineRecordCacheConsent, setOfflineRecordCacheConsent } = useSettingsStore();

  const [fhirBundle, setFhirBundle] = useState<any | null>(null);
  const [hapiValidationResult, setHapiValidationResult] = useState<string>('');
  const [loadingFhir, setLoadingFhir] = useState(false);

  const { data: phrRes } = useQuery({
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

  const { data: consentRes } = useQuery({
    queryKey: ['abdm-consents'],
    queryFn: () => healthcareApi.getConsents(),
  });

  const phr = phrRes?.phr;
  const patientId = phr?.id;

  const handleToggleOfflineCache = async (enabled: boolean) => {
    await setOfflineRecordCacheConsent(enabled);
    if (!enabled) {
      await purgeSensitiveOfflineRecords();
      Alert.alert('Cache Purged', 'Sensitive offline cached health records removed from device SQLite.');
    } else if (phr) {
      await saveConsentedOfflineRecord(`phr:${user?.id}`, phr, 48);
      Alert.alert('Offline Locker Enabled', 'Authorized records cached locally with 48-hour expiry & automatic logout cleanup.');
    }
  };

  const handleExportFhir = async () => {
    if (!patientId) return;
    setLoadingFhir(true);
    try {
      const res: any = await healthcareApi.exportFhirBundle(patientId);
      setFhirBundle(res?.fhirBundle || null);
      Alert.alert('FHIR R4 Exported', `Bundle with ${res?.fhirBundle?.entry?.length || 0} HL7 FHIR R4 entries ready.`);
    } catch (err: any) {
      Alert.alert('FHIR Error', err?.message || 'Unable to export FHIR R4 bundle.');
    } finally {
      setLoadingFhir(false);
    }
  };

  const handleValidateHapi = async () => {
    if (!fhirBundle) return;
    setLoadingFhir(true);
    try {
      const res: any = await healthcareApi.hapiValidate(fhirBundle);
      setHapiValidationResult(`Source: ${res?.validationSource} · Valid: ${res?.valid}`);
    } catch (err: any) {
      setHapiValidationResult(`Validation failed: ${err?.message}`);
    } finally {
      setLoadingFhir(false);
    }
  };

  const handleExchangeHapi = async () => {
    if (!fhirBundle) return;
    setLoadingFhir(true);
    try {
      const res: any = await healthcareApi.hapiExchange(fhirBundle);
      Alert.alert('HAPI R4 Exchange', `${res?.exchangeMode} · HTTP ${res?.remoteHttpStatus} · Remote ID: ${res?.remoteId || 'N/A'}`);
    } catch (err: any) {
      Alert.alert('Exchange Notice', err?.message || 'HAPI exchange unavailable.');
    } finally {
      setLoadingFhir(false);
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    await healthcareApi.revokeConsent(consentId);
    qc.invalidateQueries({ queryKey: ['abdm-consents'] });
    Alert.alert('Consent Revoked', 'Clinician access blocked immediately (enforced with HTTP 403).');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={styles.container}>
      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.heading, { color: theme.text }]}>ABHA Locker & PHR</Text>
          {phrRes?.fromOfflineCache && <BadgePill label="OFFLINE SQLITE CACHE" color={COLORS.warningAmber} />}
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Prescriptions: {phr?.prescriptionRecords?.length || 0} · Diagnostic Reports: {phr?.diagnosticReports?.length || 0} · Medical Records: {phr?.medicalRecords?.length || 0}
        </Text>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: theme.text, fontSize: 13 }}>Explicit Offline PHR Cache Consent</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>Off by default. Auto-expires after 48h and purges on logout.</Text>
          </View>
          <Switch value={offlineRecordCacheConsent} onValueChange={handleToggleOfflineCache} />
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text }]}>HL7 FHIR R4 & HAPI Server Exchange (R3)</Text>
        <View style={{ gap: 8, marginTop: 8 }}>
          <ActionButton label="Export Patient HL7 FHIR R4 Bundle" onPress={handleExportFhir} loading={loadingFhir} />
          {fhirBundle && (
            <>
              <ActionButton label="Validate via Remote HAPI FHIR R4 ($validate)" variant="secondary" onPress={handleValidateHapi} loading={loadingFhir} />
              <ActionButton label="Exchange Bundle to Public HAPI R4" variant="outline" onPress={handleExchangeHapi} loading={loadingFhir} />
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

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Patient ABHA Consent Controls (R4)</Text>
        {(consentRes?.consents || []).slice(0, 5).map((c: any) => (
          <View key={c.id} style={[styles.consentRow, { borderColor: theme.cardBorder }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{c.doctor?.fullName || 'Doctor'}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>Scope: {c.scope} · Status: {c.status}</Text>
            </View>
            {c.status === 'ACTIVE' && (
              <ActionButton label="Revoke" variant="danger" onPress={() => handleRevokeConsent(c.id)} />
            )}
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  heading: { fontSize: 16, fontWeight: '800', marginBottom: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
});
