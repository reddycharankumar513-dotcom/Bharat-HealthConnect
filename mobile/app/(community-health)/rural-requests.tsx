import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { ModuleFeedbackModal } from '@/components/common/ModuleFeedbackModal';
import { COLORS } from '@/utils/theme';

export default function CitizenRuralPhcAssistScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const { language, manualOffline, networkConnected } = useSettingsStore();
  const { enqueueRuralRequest } = useSyncStore();
  const isOffline = manualOffline || !networkConnected;

  const [villageName, setVillageName] = useState('Chinakakani');
  const [symptomsSummary, setSymptomsSummary] = useState('');
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const { data: phcRes, isFetching, refetch } = useQuery({
    queryKey: ['nearby-phcs'],
    queryFn: () => healthcareApi.nearbyPhcs(16.4419, 80.5582),
  });
  const { data: myReqs } = useQuery({
    queryKey: ['citizen-rural-requests'],
    queryFn: () => healthcareApi.listRuralRequests(),
    enabled: !isOffline,
  });

  const phcs = phcRes?.facilities || phcRes?.phcs || [];
  const requests = myReqs?.requests || [];

  const submitPhcRequest = async () => {
    if (!symptomsSummary.trim()) {
      Alert.alert('Symptoms Needed', 'Briefly describe why you need PHC or ASHA assistance.');
      return;
    }
    const payload = {
      citizenName: user?.fullName || 'Rural Citizen',
      contactMethod: user?.phone || user?.email || 'IN_APP',
      category: 'PHC_ASSISTANCE',
      symptomsSummary: symptomsSummary.trim(),
      villageName,
      preferredLanguage: language.split('-')[0],
    };
    try {
      if (isOffline) {
        await enqueueRuralRequest(payload);
        Alert.alert('Queued Offline', 'Your PHC assistance request will sync automatically when network returns. Call 108/112 if urgent.');
      } else {
        const res: any = await healthcareApi.createRuralRequest(payload);
        Alert.alert('PHC Notified', `Request ID: ${res?.request?.requestRef || res?.request?.id || 'Created'}`);
        qc.invalidateQueries({ queryKey: ['citizen-rural-requests'] });
      }
      setSymptomsSummary('');
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to submit PHC request.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Nearest Suitable PHC & Rural Care</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Selects participating PHCs/CHCs by verified capability, hours, and travel distance — not merely straight-line proximity.
        </Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Request PHC / ASHA Assistance</Text>
        <TextInput
          value={villageName}
          onChangeText={setVillageName}
          placeholder="Village / Mandal Name"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <TextInput
          value={symptomsSummary}
          onChangeText={setSymptomsSummary}
          multiline
          numberOfLines={3}
          placeholder="Describe symptoms or maternal/child need..."
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, minHeight: 74, textAlignVertical: 'top' }]}
        />
        <ActionButton label="Send PHC Assistance Request" onPress={submitPhcRequest} />
        <View style={{ marginTop: 8 }}>
          <ActionButton label="Rate Rural PHC Service" variant="outline" onPress={() => setFeedbackOpen(true)} />
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Recommended Suitable PHCs ({phcs.length})</Text>
        {phcs.slice(0, 5).map((f: any, idx: number) => (
          <View key={f.id || idx} style={[styles.row, { borderColor: theme.cardBorder }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{f.name}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                {f.facilityType || 'PHC'} · {f.distanceKm ? `${f.distanceKm.toFixed(1)} km` : 'District Pilot'} · {f.mandalName || 'Mangalagiri'}
              </Text>
            </View>
            <BadgePill label={f.capabilityScore ? `Score ${f.capabilityScore}` : 'ACTIVE'} color={COLORS.emerald} />
          </View>
        ))}
      </HealthcareCard>

      {requests.length > 0 && (
        <HealthcareCard>
          <Text style={[styles.section, { color: theme.text }]}>Your Recent PHC Requests</Text>
          {requests.slice(0, 4).map((r: any) => (
            <View key={r.id} style={[styles.row, { borderColor: theme.cardBorder }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{r.requestRef || r.id}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>{r.symptomsSummary}</Text>
              </View>
              <BadgePill label={r.status} />
            </View>
          ))}
        </HealthcareCard>
      )}

      <ModuleFeedbackModal visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} moduleId="RURAL_PHC" moduleLabel="Rural PHC Assistance" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 10 },
  row: { borderTopWidth: 1, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
