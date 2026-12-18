import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function InsuranceDeskScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['insurance-claims'], queryFn: () => healthcareApi.insuranceClaims() });
  const claims = data?.claims || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Insurance & PM-JAY TPA Claims ({claims.length})</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
          Internal claims adjudication ledger active (live real-time NHCX insurer verification awaits institutional API approval).
        </Text>
        {claims.slice(0, 10).map((c: any) => (
          <View key={c.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{c.claimNumber || c.policyNumber || c.id.slice(0, 8)}</Text>
            <BadgePill label={c.status || 'SUBMITTED'} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
