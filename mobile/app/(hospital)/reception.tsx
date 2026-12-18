import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function ReceptionOpdScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['opd-queues'], queryFn: () => healthcareApi.listQueues() });
  const tokens = data?.tokens || data?.queues || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>OPD Token & Check-In Desk ({tokens.length})</Text>
        {tokens.slice(0, 12).map((q: any) => (
          <View key={q.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '800', color: theme.text }}>Token #{q.tokenNumber || q.id.slice(0, 5)}</Text>
              <BadgePill label={q.status || 'WAITING'} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>{q.patientName || q.department || 'OPD Counter'}</Text>
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
