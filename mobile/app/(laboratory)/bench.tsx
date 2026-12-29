import React from 'react';
import { Text, ScrollView, Alert, RefreshControl, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import {
  ActionButton,
  BadgePill,
  EmptyStateCard,
  ErrorBannerCard,
  HealthcareCard,
  SkeletonCard,
  useAppTheme,
} from '@/components/ui/ThemePrimitives';

export default function LabTechnicianBenchScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['lab-bookings'],
    queryFn: () => healthcareApi.listLabBookings(),
  });
  const bookings = data?.bookings || [];

  const advanceStage = async (id: string, status: string) => {
    try {
      await healthcareApi.updateSampleStatus(id, { status });
      qc.invalidateQueries({ queryKey: ['lab-bookings'] });
      Alert.alert('Sample Updated', `Transitioned specimen to ${status}.`);
    } catch (err: any) {
      Alert.alert('Sample Error', err?.message || 'Unable to update sample status.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      {!!error && <ErrorBannerCard message={(error as any)?.message} code={(error as any)?.code} onRetry={() => refetch()} />}

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Phlebotomy &amp; Specimen Tracking Bench ({bookings.length})
        </Text>
        {isFetching && bookings.length === 0 ? (
          <SkeletonCard lines={3} />
        ) : bookings.length === 0 ? (
          <EmptyStateCard title="No Active Samples" description="Lab referrals awaiting sample collection appear here." />
        ) : (
          bookings.slice(0, 10).map((b: any) => (
            <HealthcareCard key={b.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '700', color: theme.text }}>{b.bookingRef}</Text>
                <BadgePill label={b.status} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2, marginBottom: 8 }}>
                {b.test?.name}
              </Text>
              <ActionButton
                label={b.status === 'BOOKED' ? 'Mark Sample Collected' : 'Mark Processing'}
                variant="secondary"
                onPress={() => advanceStage(b.id, b.status === 'BOOKED' ? 'SAMPLE_COLLECTED' : 'PROCESSING')}
              />
              {b.reportId && (
                <View style={{ marginTop: 8 }}>
                  <ActionButton
                    label="Download Report PDF"
                    variant="outline"
                    onPress={async () => {
                      const uri = await healthcareApi.downloadLabReportPdf(b.reportId, b.bookingRef);
                      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
                    }}
                  />
                </View>
              )}
            </HealthcareCard>
          ))
        )}
      </HealthcareCard>
    </ScrollView>
  );
}
