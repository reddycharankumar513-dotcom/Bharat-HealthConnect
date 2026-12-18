import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function EmergencyControlRoomScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['control-room-ambulances'], queryFn: () => healthcareApi.listAmbulances() });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '900', fontSize: 16, color: theme.text, marginBottom: 6 }}>Live Emergency Control Room</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Monitors active SOS requests, available/assigned ambulances, hospital ER alerts & escalation fallback.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <BadgePill label={`Fleet: ${(data?.ambulances || []).length}`} />
          <BadgePill label={`Pending Alerts: ${(data?.dispatchAttempts || []).length}`} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}
