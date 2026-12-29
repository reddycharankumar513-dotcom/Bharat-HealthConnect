import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import { speakClinicalResponse } from '@/services/speech/voiceService';
import { ActionButton, BadgePill, HealthcareCard, OfflineStatusBanner, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function AshaWorkerDashboardScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { user, logout } = useAuthStore();
  const { language, manualOffline, networkConnected } = useSettingsStore();
  const { queue, enqueueAshaVisit, processSyncQueue } = useSyncStore();
  const isOffline = manualOffline || !networkConnected;

  const [citizenFirstName, setCitizenFirstName] = useState('');
  const [villageName, setVillageName] = useState('Chinakakani');
  const [visitCategory, setVisitCategory] = useState('MATERNAL_ANC');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: wsRes, isFetching, refetch } = useQuery({
    queryKey: ['asha-workspace'],
    queryFn: () => healthcareApi.ashaWorkspace(),
    enabled: !isOffline,
  });

  const visits = wsRes?.visits || wsRes?.recentVisits || [];
  const pendingCount = queue.filter((q) => q.status !== 'SYNCED').length;

  const handleLogVisit = async () => {
    if (!citizenFirstName.trim()) {
      Alert.alert('Required', 'Enter patient/citizen first name (minimal field data only).');
      return;
    }
    setSaving(true);
    try {
      if (isOffline) {
        await enqueueAshaVisit({ citizenFirstName: citizenFirstName.trim(), visitCategory, villageName, notes });
        Alert.alert('Saved Offline', 'Household visit stored in SQLite queue with idempotency protection.');
      } else {
        await healthcareApi.recordAshaVisit({ citizenFirstName: citizenFirstName.trim(), visitCategory, villageName, notes });
        Alert.alert('Visit Saved', 'Visit synchronized with PHC roster.');
        qc.invalidateQueries({ queryKey: ['asha-workspace'] });
      }
      setCitizenFirstName('');
      setNotes('');
    } catch (err: any) {
      await enqueueAshaVisit({ citizenFirstName: citizenFirstName.trim(), visitCategory, villageName, notes });
      Alert.alert('Queued Locally', `${err?.message || 'Network unavailable'} — saved to offline sync queue.`);
    } finally {
      setSaving(false);
    }
  };

  const readVoiceBrief = async () => {
    const out = await speakClinicalResponse(
      `ASHA Field Workspace active for ${villageName}. ${pendingCount} offline visits pending sync. Tap Sync Now when network returns.`,
      language
    );
    if (!out.spoken && out.notice) Alert.alert('Voice Output', out.notice);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <OfflineStatusBanner pendingCount={pendingCount} onSyncPress={() => processSyncQueue()} />

      <HealthcareCard>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]}>ASHA & ANM Village Console</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              {user?.fullName || 'Community Health Worker'} · Village: {villageName}
            </Text>
          </View>
          <BadgePill label={user?.role || 'ASHA_WORKER'} />
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 6 }}>
          Privacy Guard: Collects authorized visit checklists only; no continuous GPS tracking outside active duty.
        </Text>
        <View style={{ marginTop: 10 }}>
          <ActionButton label="Play Regional Voice Guidance" variant="outline" onPress={readVoiceBrief} />
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Log Household Visit (Offline-Ready)</Text>
        <TextInput
          value={citizenFirstName}
          onChangeText={setCitizenFirstName}
          placeholder="Resident / Mother First Name"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <TextInput
          value={villageName}
          onChangeText={setVillageName}
          placeholder="Assigned Village / Ward"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          {['MATERNAL_ANC', 'CHILD_VACCINE', 'FEVER_FOLLOWUP'].map((cat) => (
            <View key={cat} style={{ flex: 1 }}>
              <ActionButton
                label={cat === 'MATERNAL_ANC' ? 'ANC' : cat === 'CHILD_VACCINE' ? 'Child' : 'Follow-Up'}
                variant={visitCategory === cat ? 'primary' : 'outline'}
                onPress={() => setVisitCategory(cat)}
              />
            </View>
          ))}
        </View>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Visit checklist notes..."
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <ActionButton label={isOffline ? 'Save Visit Offline' : 'Record Visit to PHC'} onPress={handleLogVisit} loading={saving} />
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Recent Synced Visits ({visits.length})</Text>
        {visits.slice(0, 6).map((v: any, idx: number) => (
          <View key={v.id || idx} style={[styles.itemRow, { borderColor: theme.cardBorder }]}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{v.citizenFirstName || v.patientName} · {v.visitCategory}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>{v.villageName || 'Chinakakani'} · {v.status || 'RECORDED'}</Text>
          </View>
        ))}
      </HealthcareCard>

      <View style={{ gap: 10 }}>
        <ActionButton label="Mobile Medical Camp Roster" variant="secondary" onPress={() => router.push('/(mobile-medical-unit)/dashboard')} />
        <ActionButton label="Sign Out" variant="outline" onPress={async () => { await logout(); router.replace('/(auth)/login'); }} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  input: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 10 },
  itemRow: { borderTopWidth: 1, paddingVertical: 8 },
});
