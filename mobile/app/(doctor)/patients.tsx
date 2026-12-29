import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, ScrollView, Alert } from 'react-native';
import * as Sharing from 'expo-sharing';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function DoctorPatientsScreen() {
  const theme = useAppTheme();
  const [patientId, setPatientId] = useState('');
  const [records, setRecords] = useState<any | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [purpose, setPurpose] = useState('Continuity of OPD Care & Clinical Review');
  const [sendingConsentReq, setSendingConsentReq] = useState(false);

  const { data: apptsRes } = useQuery({
    queryKey: ['doctor-appointments'],
    queryFn: () => healthcareApi.listAppointments(),
  });

  const knownPatients = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const a of apptsRes?.appointments || []) {
      const pid = a.patientId || a.patient?.id;
      const pname = a.patient?.user?.fullName || 'Patient';
      if (pid && !map.has(pid)) map.set(pid, { id: pid, name: pname });
    }
    return Array.from(map.values());
  }, [apptsRes]);

  const handleLoadConsentedPhr = async (overrideId?: string) => {
    const targetId = (overrideId || patientId).trim();
    if (!targetId) {
      Alert.alert('Select Patient', 'Pick a patient from your OPD list or enter Patient ID.');
      return;
    }
    setPatientId(targetId);
    setErrorMsg('');
    setErrorStatus(null);
    try {
      const res: any = await healthcareApi.getUnifiedPatientRecords(targetId);
      setRecords(res?.records || null);
    } catch (err: any) {
      setRecords(null);
      setErrorStatus(err?.status || 403);
      setErrorMsg(err?.message || 'Access Forbidden (403): Active ABHA patient consent required.');
    }
  };

  const handleRequestConsent = async () => {
    if (!patientId.trim()) return;
    setSendingConsentReq(true);
    try {
      await healthcareApi.requestPatientConsent({
        patientId: patientId.trim(),
        purpose: purpose.trim() || 'Clinical Care Review',
        categories: ['MEDICAL_HISTORY', 'CONSULTATIONS', 'PRESCRIPTIONS', 'DIAGNOSTIC_REPORTS'],
        durationDays: 30,
      });
      Alert.alert('Consent Requested', 'The patient received a notification and can approve access in their Health Records -> Consent tab.');
    } catch (err: any) {
      Alert.alert('Request Error', err?.message || 'Unable to send consent request.');
    } finally {
      setSendingConsentReq(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 6 }}>
          Authorized Patient History (Consent-Gated)
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Enforces active patient ABHA consent (`403 Forbidden` without consent) and logs `RecordAccessAudit`.
        </Text>

        {knownPatients.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {knownPatients.slice(0, 6).map((p) => (
              <ActionButton
                key={p.id}
                label={p.name}
                variant={patientId === p.id ? 'primary' : 'outline'}
                onPress={() => handleLoadConsentedPhr(p.id)}
              />
            ))}
          </View>
        )}

        <TextInput
          value={patientId}
          onChangeText={setPatientId}
          placeholder="Patient ID / Patient Code (e.g. BHC-PAT-000001)"
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, marginBottom: 10, minHeight: 48 }}
        />
        <ActionButton label="Fetch Consented Chart" onPress={() => handleLoadConsentedPhr()} />

        {!!errorMsg && (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.emergencyRed }}>
            <Text style={{ color: COLORS.emergencyRed, fontWeight: '800' }}>{errorMsg}</Text>
            {errorStatus === 403 && (
              <View style={{ marginTop: 10, gap: 8 }}>
                <TextInput
                  value={purpose}
                  onChangeText={setPurpose}
                  placeholder="Purpose of access"
                  placeholderTextColor="#94A3B8"
                  style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, color: theme.text, minHeight: 44 }}
                />
                <ActionButton
                  label="Send ABHA Consent Request to Patient"
                  variant="secondary"
                  loading={sendingConsentReq}
                  onPress={handleRequestConsent}
                />
              </View>
            )}
          </View>
        )}
      </HealthcareCard>

      {records && (
        <HealthcareCard>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={{ fontWeight: '900', fontSize: 16, color: theme.text }}>
              {records.user?.fullName || 'Patient Chart'}
            </Text>
            <BadgePill label="CONSENT ACTIVE" color={COLORS.emerald} />
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
            Prescriptions: {records.prescriptionRecords?.length || 0} · Diagnostic Reports: {records.diagnosticReports?.length || 0}
          </Text>
          {(records.prescriptionRecords || []).slice(0, 4).map((rx: any) => (
            <View key={rx.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, marginBottom: 8 }}>
              <Text style={{ fontWeight: '700', color: theme.text }}>{rx.prescriptionNumber} — {rx.diagnosis}</Text>
              <View style={{ marginTop: 6 }}>
                <ActionButton
                  label="Download Rx PDF"
                  variant="outline"
                  onPress={async () => {
                    const uri = await healthcareApi.downloadPrescriptionPdf(rx.id, rx.prescriptionNumber);
                    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
                  }}
                />
              </View>
            </View>
          ))}
          {(records.diagnosticReports || []).slice(0, 4).map((rep: any) => (
            <View key={rep.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, marginBottom: 8 }}>
              <Text style={{ fontWeight: '700', color: theme.text }}>{rep.testName || rep.reportNumber}</Text>
              <View style={{ marginTop: 6 }}>
                <ActionButton
                  label="Download Lab Report PDF"
                  variant="outline"
                  onPress={async () => {
                    const uri = await healthcareApi.downloadLabReportPdf(rep.id, rep.reportNumber);
                    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
                  }}
                />
              </View>
            </View>
          ))}
        </HealthcareCard>
      )}
    </ScrollView>
  );
}
