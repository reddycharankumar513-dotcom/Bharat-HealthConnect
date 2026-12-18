import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function OperationTheatreScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['ot-schedules'], queryFn: () => healthcareApi.listSurgeries() });
  const surgeries = data?.surgeries || data?.theatres || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Operation Theatre Schedules ({surgeries.length})</Text>
        {surgeries.slice(0, 10).map((s: any) => (
          <View key={s.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{s.procedureName || s.name || 'Surgical Theatre'}</Text>
            <BadgePill label={s.status || 'READY'} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
