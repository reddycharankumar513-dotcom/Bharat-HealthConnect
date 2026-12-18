import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function MaintenanceHousekeepingScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['maintenance-tasks'], queryFn: () => healthcareApi.maintenanceTasks() });
  const schedules = data?.schedules || data?.tasks || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Maintenance & Cleaning Tasks ({schedules.length})</Text>
        {schedules.slice(0, 12).map((t: any) => (
          <View key={t.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{t.equipmentName || t.title || 'Preventive Task'}</Text>
            <BadgePill label={t.status || 'SCHEDULED'} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
