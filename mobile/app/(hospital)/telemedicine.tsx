import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function TelemedicineScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['telemed-sessions'], queryFn: () => healthcareApi.telemedicineSessions() });
  const sessions = data?.sessions || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Telemedicine Consultations ({sessions.length})</Text>
        {sessions.slice(0, 10).map((s: any) => (
          <View key={s.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{s.scheduledDate || 'Scheduled Session'}</Text>
            <BadgePill label={s.status || 'ACTIVE'} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
