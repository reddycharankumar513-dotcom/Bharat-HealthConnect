import React from 'react';
import { Text, ScrollView, RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function FinanceBillingScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['finance-dashboard'], queryFn: () => healthcareApi.financeDashboard() });
  const summary = data?.summary || data || {};

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <BadgePill label="OFFLINE BILLING ONLY (ZERO RAZORPAY)" />
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginTop: 8 }}>
          Offline Collections & Financial Ledger
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 6 }}>
          Total Revenue: ₹{summary.totalRevenue ?? summary.totalCollected ?? 0} · Pending Invoices: {summary.pendingInvoices ?? 0}
        </Text>
      </HealthcareCard>
    </ScrollView>
  );
}
