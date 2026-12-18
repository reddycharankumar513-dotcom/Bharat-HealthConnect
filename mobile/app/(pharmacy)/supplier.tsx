import React from 'react';
import { Text, ScrollView, RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function SupplierPortalScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['supplier-orders'],
    queryFn: () => healthcareApi.listSupplierOrders(),
  });
  const orders = data?.purchaseOrders || data?.orders || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>
          Medical Supplier Wholesale Orders ({orders.length})
        </Text>
        {orders.map((po: any) => (
          <HealthcareCard key={po.id}>
            <Text style={{ fontWeight: '700', color: theme.text }}>{po.medicine?.name || 'Supply Order'} — {po.status}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Qty: {po.quantity} · Pharmacy: {po.pharmacy?.name || 'Licensed Pharmacy'}</Text>
          </HealthcareCard>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
