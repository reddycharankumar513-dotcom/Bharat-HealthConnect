import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, Alert } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function DoctorConsultationsScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { data: apptsRes } = useQuery({ queryKey: ['doctor-appointments'], queryFn: () => healthcareApi.listAppointments() });
  const { data: testsRes } = useQuery({ queryKey: ['lab-tests'], queryFn: () => healthcareApi.listLabTests() });

  const activeAppts = (apptsRes?.appointments || []).filter((a: any) => a.status !== 'Cancelled' && a.status !== 'Completed');
  const [selectedApptId, setSelectedApptId] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [medName, setMedName] = useState('Dolo 650');
  const [dosage, setDosage] = useState('650mg');
  const [selectedLabId, setSelectedLabId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const apptToSign = selectedApptId || activeAppts[0]?.id || '';
  const cbcDefault = (testsRes?.tests || [])[0]?.id || '';

  const handleSign = async () => {
    if (!apptToSign || !diagnosis.trim()) {
      Alert.alert('Validation', 'Select an appointment and enter clinical diagnosis.');
      return;
    }
    setSubmitting(true);
    try {
      const res: any = await healthcareApi.signConsultation({
        appointmentId: apptToSign,
        diagnosis: diagnosis.trim(),
        clinicalNotes: clinicalNotes.trim() || 'Doctor OPD consultation signed via mobile.',
        prescriptions: medName.trim()
          ? [{ medicineName: medName.trim(), dosage: dosage.trim() || '1 tab', frequency: 'BID', duration: '5 Days', instructions: 'After food' }]
          : [],
        labTestIds: selectedLabId ? [selectedLabId] : cbcDefault ? [cbcDefault] : [],
      });
      Alert.alert('Consultation Signed', `Issued Rx ${res?.prescription?.prescriptionNumber || 'saved'} & ${res?.labBookings?.length || 0} lab referral(s).`);
      setDiagnosis('');
      setClinicalNotes('');
      qc.invalidateQueries({ queryKey: ['doctor-appointments'] });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Only owning doctor can sign consultation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Complete Consultation & Issue e-Rx (R1)</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
          Active Appointments: {activeAppts.length} (Only authorized doctors can issue electronic prescriptions)
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {activeAppts.slice(0, 4).map((a: any) => (
            <ActionButton
              key={a.id}
              label={`${a.patient?.user?.fullName || 'Patient'} (${a.timeSlot})`}
              variant={apptToSign === a.id ? 'primary' : 'outline'}
              onPress={() => setSelectedApptId(a.id)}
            />
          ))}
        </View>

        <TextInput value={diagnosis} onChangeText={setDiagnosis} placeholder="Diagnosis (e.g. Viral Pyrexia)" placeholderTextColor="#94A3B8" style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text, marginBottom: 8 }} />
        <TextInput value={clinicalNotes} onChangeText={setClinicalNotes} multiline placeholder="Clinical Notes & Vitals Summary" placeholderTextColor="#94A3B8" style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, minHeight: 72, color: theme.text, marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          <TextInput value={medName} onChangeText={setMedName} placeholder="Medicine (Dolo 650)" placeholderTextColor="#94A3B8" style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text }} />
          <TextInput value={dosage} onChangeText={setDosage} placeholder="650mg" placeholderTextColor="#94A3B8" style={{ width: 100, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, color: theme.text }} />
        </View>
        <ActionButton
          label={selectedLabId ? 'Diagnostic Lab Referral Selected ✓' : 'Attach Default CBC Lab Referral'}
          variant="outline"
          onPress={() => setSelectedLabId(cbcDefault)}
        />
        <View style={{ marginTop: 12 }}>
          <ActionButton label="Sign Consultation, e-Rx & Lab Referral" loading={submitting} onPress={handleSign} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}
