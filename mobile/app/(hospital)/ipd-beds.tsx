import React from 'react';
import { View, Text, ScrollView, RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const STATUS_COLOR: Record<string, string> = {
  AVAILABLE: COLORS.emerald,
  OCCUPIED: COLORS.emergencyRed,
  RESERVED: COLORS.warningAmber,
  CLEANING_REQUIRED: '#EA580C',
  UNDER_MAINTENANCE: '#64748B',
};

export default function IpdBedsScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['all-beds'], queryFn: () => healthcareApi.listBeds() });
  const beds = data?.beds || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Real-Time Bed & ICU Matrix ({beds.length})</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {beds.slice(0, 24).map((b: any) => (
            <View key={b.id} style={{ width: '48%', borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10 }}>
              <Text style={{ fontWeight: '800', color: theme.text }}>{b.bedNumber}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 4 }}>{b.bedCategory} · {b.bedType}</Text>
              <BadgePill label={b.status} color={STATUS_COLOR[b.status] || COLORS.medicalTeal} />
            </View>
          ))}
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}
