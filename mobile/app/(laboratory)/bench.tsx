import React from 'react';
import { Text, ScrollView, Alert } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function LabTechnicianBenchScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['lab-bookings'], queryFn: () => healthcareApi.listLabBookings() });
  const bookings = data?.bookings || [];

  const advanceStage = async (id: string, status: string) => {
    await healthcareApi.updateSampleStatus(id, { status });
    qc.invalidateQueries({ queryKey: ['lab-bookings'] });
    Alert.alert('Sample Updated', `Transitioned specimen to ${status}.`);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Phlebotomy & Specimen Tracking Bench</Text>
        {bookings.slice(0, 8).map((b: any) => (
          <HealthcareCard key={b.id}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{b.bookingRef} ({b.status})</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>{b.test?.name}</Text>
            <ActionButton label="Mark Sample Collected / Processing" variant="secondary" onPress={() => advanceStage(b.id, b.status === 'BOOKED' ? 'SAMPLE_COLLECTED' : 'PROCESSING')} />
          </HealthcareCard>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
