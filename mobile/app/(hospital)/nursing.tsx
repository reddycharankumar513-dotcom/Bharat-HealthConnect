import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function NursingStationScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['nursing-beds'], queryFn: () => healthcareApi.listBeds() });
  const occupied = (data?.beds || []).filter((b: any) => b.status === 'OCCUPIED');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Nursing Ward Rounds & Active Inpatients ({occupied.length})
        </Text>
        {occupied.slice(0, 12).map((b: any) => (
          <View key={b.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '700', color: theme.text }}>Bed {b.bedNumber}</Text>
              <BadgePill label={b.bedCategory || 'WARD'} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Status: MAR & vitals shift tracking active</Text>
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
