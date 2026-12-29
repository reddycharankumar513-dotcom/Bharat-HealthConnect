import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, Alert, RefreshControl } from 'react-native';
import * as Sharing from 'expo-sharing';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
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

interface RxDraftItem {
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export default function DoctorConsultationsScreen() {
  const { appointmentId } = useLocalSearchParams<{ appointmentId?: string }>();
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { data: apptsRes, isFetching, error: apptsErr, refetch } = useQuery({
    queryKey: ['doctor-appointments'],
    queryFn: () => healthcareApi.listAppointments(),
  });
  const { data: testsRes } = useQuery({ queryKey: ['lab-tests'], queryFn: () => healthcareApi.listLabTests() });

  const activeAppts = (apptsRes?.appointments || []).filter((a: any) => a.status !== 'Cancelled' && a.status !== 'Completed');
  const [selectedApptId, setSelectedApptId] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [items, setItems] = useState<RxDraftItem[]>([
    { medicineName: 'Paracetamol (Dolo 650)', dosage: '650mg', frequency: 'BID', duration: '3 Days', instructions: 'After meals' },
  ]);
  const [selectedLabIds, setSelectedLabIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [lastIssuedRx, setLastIssuedRx] = useState<{ id: string; number?: string } | null>(null);

  useEffect(() => {
    if (appointmentId && typeof appointmentId === 'string') {
      setSelectedApptId(appointmentId);
    }
  }, [appointmentId]);

  const apptToSign = selectedApptId || activeAppts[0]?.id || '';
  const labTests = testsRes?.tests || [];

  const updateItem = (idx: number, field: keyof RxDraftItem, val: string) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)));
  };

  const toggleLab = (id: string) => {
    setSelectedLabIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSign = async () => {
    if (!apptToSign || !diagnosis.trim()) {
      Alert.alert('Validation', 'Select an active appointment and enter clinical diagnosis.');
      return;
    }
    const cleanMeds = items.filter((m) => m.medicineName.trim().length > 0);
    setSubmitting(true);
    try {
      const res: any = await healthcareApi.signConsultation({
        appointmentId: apptToSign,
        diagnosis: diagnosis.trim(),
        clinicalNotes: clinicalNotes.trim() || 'Doctor OPD consultation signed via mobile.',
        prescriptions: cleanMeds,
        labTestIds: selectedLabIds,
        followUpDate: followUpDate.trim() || undefined,
      });
      if (res?.prescription?.id) {
        setLastIssuedRx({ id: res.prescription.id, number: res.prescription.prescriptionNumber });
      }
      Alert.alert(
        'Consultation Signed',
        `Issued e-Rx ${res?.prescription?.prescriptionNumber || 'saved'} & ${res?.labBookings?.length || 0} lab referral(s).`
      );
      setDiagnosis('');
      setClinicalNotes('');
      setSelectedLabIds([]);
      qc.invalidateQueries({ queryKey: ['doctor-appointments'] });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Only owning doctor can sign consultation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      {!!apptsErr && <ErrorBannerCard message={(apptsErr as any)?.message} onRetry={() => refetch()} />}

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 4 }}>
          Consultation &amp; e-Rx Writer
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Only authorized physicians issue prescriptions (AI never generates autonomous prescriptions).
        </Text>

        {isFetching && activeAppts.length === 0 ? (
          <SkeletonCard lines={2} />
        ) : activeAppts.length === 0 ? (
          <EmptyStateCard title="No Pending Appointments" description="Active OPD consultations appear here once patients book slots." />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {activeAppts.slice(0, 6).map((a: any) => (
              <ActionButton
                key={a.id}
                label={`${a.patient?.user?.fullName || 'Patient'} (${a.timeSlot})`}
                variant={apptToSign === a.id ? 'primary' : 'outline'}
                onPress={() => setSelectedApptId(a.id)}
              />
            ))}
          </View>
        )}

        <TextInput
          value={diagnosis}
          onChangeText={setDiagnosis}
          placeholder="Clinical Diagnosis (required)"
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, marginBottom: 8, minHeight: 48 }}
        />
        <TextInput
          value={clinicalNotes}
          onChangeText={setClinicalNotes}
          multiline
          placeholder="Clinical Observations & Vitals"
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, minHeight: 80, color: theme.text, marginBottom: 8 }}
        />
        <TextInput
          value={followUpDate}
          onChangeText={setFollowUpDate}
          placeholder="Follow-up Date (optional YYYY-MM-DD)"
          placeholderTextColor="#94A3B8"
          style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, color: theme.text, marginBottom: 12, minHeight: 48 }}
        />

        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 6 }}>Medicines ({items.length})</Text>
        {items.map((med, idx) => (
          <View key={idx} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8, gap: 6 }}>
            <TextInput
              value={med.medicineName}
              onChangeText={(v) => updateItem(idx, 'medicineName', v)}
              placeholder="Medicine Name"
              placeholderTextColor="#94A3B8"
              style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, color: theme.text, minHeight: 44 }}
            />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput
                value={med.dosage}
                onChangeText={(v) => updateItem(idx, 'dosage', v)}
                placeholder="Dosage"
                placeholderTextColor="#94A3B8"
                style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, color: theme.text, minHeight: 44 }}
              />
              <TextInput
                value={med.frequency}
                onChangeText={(v) => updateItem(idx, 'frequency', v)}
                placeholder="BID / OD"
                placeholderTextColor="#94A3B8"
                style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, color: theme.text, minHeight: 44 }}
              />
              <TextInput
                value={med.duration}
                onChangeText={(v) => updateItem(idx, 'duration', v)}
                placeholder="5 Days"
                placeholderTextColor="#94A3B8"
                style={{ flex: 1, borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, color: theme.text, minHeight: 44 }}
              />
            </View>
            <TextInput
              value={med.instructions}
              onChangeText={(v) => updateItem(idx, 'instructions', v)}
              placeholder="Instructions (e.g. After food)"
              placeholderTextColor="#94A3B8"
              style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 10, color: theme.text, minHeight: 44 }}
            />
            {items.length > 1 && (
              <ActionButton
                label="Remove Medicine"
                variant="outline"
                onPress={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
              />
            )}
          </View>
        ))}

        <ActionButton
          label="+ Add Another Medicine"
          variant="outline"
          onPress={() =>
            setItems((prev) => [...prev, { medicineName: '', dosage: '1 tab', frequency: 'OD', duration: '5 Days', instructions: 'After food' }])
          }
        />

        <Text style={{ fontWeight: '800', color: theme.text, marginTop: 14, marginBottom: 6 }}>
          Diagnostic Lab Referrals ({selectedLabIds.length})
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {labTests.slice(0, 6).map((lt: any) => {
            const picked = selectedLabIds.includes(lt.id);
            return (
              <ActionButton
                key={lt.id}
                label={picked ? `${lt.name} ✓` : lt.name}
                variant={picked ? 'secondary' : 'outline'}
                onPress={() => toggleLab(lt.id)}
              />
            );
          })}
        </View>

        <ActionButton label="Sign Consultation, e-Rx & Lab Referral" loading={submitting} onPress={handleSign} />

        {lastIssuedRx && (
          <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.emerald }}>
            <BadgePill label={`Issued: ${lastIssuedRx.number || lastIssuedRx.id}`} color={COLORS.emerald} />
            <View style={{ marginTop: 8 }}>
              <ActionButton
                label="Download Issued Rx PDF"
                variant="secondary"
                onPress={async () => {
                  const uri = await healthcareApi.downloadPrescriptionPdf(lastIssuedRx.id, lastIssuedRx.number);
                  if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
                  }
                }}
              />
            </View>
          </View>
        )}
      </HealthcareCard>
    </ScrollView>
  );
}
