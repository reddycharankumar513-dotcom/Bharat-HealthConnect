import React, { useState } from 'react';
import { Text, TextInput, ScrollView, Alert } from 'react-native';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function DoctorPatientsScreen() {
  const theme = useAppTheme();
  const [patientId, setPatientId] = useState('');
  const [records, setRecords] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLoadConsentedPhr = async () => {
    setErrorMsg('');
    if (!patientId.trim()) return;
    try {
      const res: any = await healthcareApi.getUnifiedPatientRecords(patientId.trim());
      setRecords(res?.records || null);
    } catch (err: any) {
      setRecords(null);
      setErrorMsg(err?.message || 'Access Forbidden (403): Active ABHA patient consent required.');
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 6 }}>Authorized Patient History (Consent-Gated)</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Requires ACTIVE patient ABHA consent (`403 Forbidden` otherwise) and writes `RecordAccessAudit`.
        </Text>
        <TextInput
          value={patientId}
          onChangeText={setPatientId}
          placeholder="Enter Patient ID or User ID"
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text, marginBottom: 10 }}
        />
        <ActionButton label="Fetch Consented Chart" onPress={handleLoadConsentedPhr} />
        {!!errorMsg && <Text style={{ color: '#DC2626', fontWeight: '700', marginTop: 10 }}>{errorMsg}</Text>}
        {records && (
          <Text style={{ color: theme.text, marginTop: 12, fontSize: 12 }}>
            Loaded {records.user?.fullName}: {records.prescriptionRecords?.length || 0} Rx · {records.diagnosticReports?.length || 0} Lab Reports
          </Text>
        )}
      </HealthcareCard>
    </ScrollView>
  );
}
