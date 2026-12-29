import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function MaternalChildHealthScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { manualOffline, networkConnected } = useSettingsStore();
  const { enqueueMaternalVisit } = useSyncStore();
  const isOffline = manualOffline || !networkConnected;

  const [bpSystolic, setBpSystolic] = useState('118');
  const [bpDiastolic, setBpDiastolic] = useState('76');
  const [weightKg, setWeightKg] = useState('56');
  const [visitNotes, setVisitNotes] = useState('');

  const { data: matRes, isFetching, refetch } = useQuery({
    queryKey: ['maternal-profiles'],
    queryFn: () => healthcareApi.listMaternalProfiles(),
    enabled: !isOffline,
  });

  const profiles = matRes?.profiles || matRes?.maternalProfiles || [];

  const logAncVisit = async (maternalId: string) => {
    const payload = {
      bpSystolic: Number(bpSystolic) || 120,
      bpDiastolic: Number(bpDiastolic) || 80,
      weightKg: Number(weightKg) || 55,
      notes: visitNotes || 'Routine ANC follow-up',
    };
    try {
      if (isOffline) {
        await enqueueMaternalVisit({ maternalId, ...payload });
        Alert.alert('Saved Offline', 'ANC visit stored locally for sync.');
      } else {
        await healthcareApi.recordAntenatalVisit(maternalId, payload);
        Alert.alert('Recorded', 'ANC visit saved. Clinician review governs any risk classification.');
        qc.invalidateQueries({ queryKey: ['maternal-profiles'] });
      }
      setVisitNotes('');
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to log ANC visit.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Maternal & Child Healthcare (RMNCH+A)</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Tracks antenatal schedules, clinician-confirmed delivery dates, and child immunizations. AI never auto-diagnoses high-risk complications without clinician review.
        </Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Quick ANC Vitals Entry</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={bpSystolic}
            onChangeText={setBpSystolic}
            keyboardType="numeric"
            placeholder="BP Sys"
            placeholderTextColor="#94A3B8"
            style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder }]}
          />
          <TextInput
            value={bpDiastolic}
            onChangeText={setBpDiastolic}
            keyboardType="numeric"
            placeholder="BP Dia"
            placeholderTextColor="#94A3B8"
            style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder }]}
          />
          <TextInput
            value={weightKg}
            onChangeText={setWeightKg}
            keyboardType="numeric"
            placeholder="Wt kg"
            placeholderTextColor="#94A3B8"
            style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder }]}
          />
        </View>
        <TextInput
          value={visitNotes}
          onChangeText={setVisitNotes}
          placeholder="Hb / Iron / Nutrition counselling notes..."
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
      </HealthcareCard>

      {profiles.map((p: any) => (
        <HealthcareCard key={p.id}>
          <View style={styles.rowBetween}>
            <Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>
              {p.motherName || p.fullName || 'Maternal Profile'} ({p.maternalRef || p.id})
            </Text>
            <BadgePill
              label={p.clinicianRiskLevel || p.riskClassification || 'ROUTINE'}
              color={p.clinicianRiskLevel === 'HIGH' ? COLORS.emergencyRed : COLORS.emerald}
            />
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginVertical: 6 }}>
            EDD (Clinician-Confirmed): {p.expectedDeliveryDate || 'Pending'} · PHC: {p.assignedPhcName || 'PHC Chinakakani'}
          </Text>
          <ActionButton label="Record Antenatal Visit" onPress={() => logAncVisit(p.id)} />
        </HealthcareCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
