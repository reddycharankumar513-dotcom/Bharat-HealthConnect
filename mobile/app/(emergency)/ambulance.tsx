import React, { useState } from 'react';
import { View, Text, ScrollView, Switch, RefreshControl, Alert } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function AmbulanceOperatorScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const [onlineDuty, setOnlineDuty] = useState(true);
  const { data, isFetching, refetch } = useQuery({ queryKey: ['ambulances'], queryFn: () => healthcareApi.listAmbulances() });

  const ambulances = data?.ambulances || [];
  const attempts = data?.dispatchAttempts || [];

  const respond = async (attemptId: string, decision: 'ACCEPT' | 'DECLINE') => {
    try {
      const res: any = await healthcareApi.respondDispatch(attemptId, decision);
      Alert.alert(decision === 'ACCEPT' ? 'Dispatch Accepted (Atomic)' : 'Declined', res?.message || 'Status updated in Firestore.');
      qc.invalidateQueries({ queryKey: ['ambulances'] });
    } catch (err: any) {
      Alert.alert('Dispatch Error', err?.message || 'Unable to respond to emergency request.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ fontWeight: '900', fontSize: 16, color: theme.text }}>108 Ambulance Duty Console</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Labeled SYNTHETIC Fleet Demo · Atomic Lock</Text>
          </View>
          <Switch value={onlineDuty} onValueChange={setOnlineDuty} />
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Registered Fleet Units ({ambulances.length})</Text>
        {ambulances.slice(0, 6).map((a: any) => (
          <View key={a.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{a.vehicleNumber} ({a.type})</Text>
            <BadgePill label={a.status} color={a.status === 'AVAILABLE' ? COLORS.emerald : COLORS.warningAmber} />
          </View>
        ))}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Incoming Dispatch Alerts ({attempts.length})</Text>
        {attempts.length === 0 ? (
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>No active pending emergency alerts.</Text>
        ) : (
          attempts.map((att: any) => (
            <View key={att.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8, gap: 6 }}>
              <Text style={{ fontWeight: '700', color: theme.text }}>Alert #{att.id.slice(0, 6)} · {att.status}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><ActionButton label="Accept Dispatch" onPress={() => respond(att.id, 'ACCEPT')} /></View>
                <View style={{ flex: 1 }}><ActionButton label="Decline" variant="danger" onPress={() => respond(att.id, 'DECLINE')} /></View>
              </View>
            </View>
          ))
        )}
      </HealthcareCard>
    </ScrollView>
  );
}
