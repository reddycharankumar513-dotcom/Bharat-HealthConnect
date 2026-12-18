import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function HrRosterScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['hr-roster'], queryFn: () => healthcareApi.hrOverview() });
  const staff = data?.staff || data?.employees || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>HR, Shifts & Leave Roster ({staff.length})</Text>
        {staff.slice(0, 12).map((s: any) => (
          <View key={s.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{s.fullName || s.name || 'Staff Member'}</Text>
            <BadgePill label={s.shift || s.attendanceStatus || 'ON_DUTY'} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
