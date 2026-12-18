import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function SupportGrievanceScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['support-tickets'], queryFn: () => healthcareApi.supportTickets() });
  const tickets = data?.tickets || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Support & Grievance Tickets ({tickets.length})</Text>
        {tickets.slice(0, 12).map((tk: any) => (
          <View key={tk.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{tk.subject || tk.category || 'Support Request'}</Text>
            <BadgePill label={tk.status || 'OPEN'} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
