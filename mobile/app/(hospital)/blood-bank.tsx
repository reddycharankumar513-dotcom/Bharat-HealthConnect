import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function BloodBankScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({ queryKey: ['blood-bank'], queryFn: () => healthcareApi.bloodBankInventory() });
  const units = data?.inventory || data?.bloodUnits || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Blood Bank & Component Inventory ({units.length})</Text>
        {units.slice(0, 12).map((u: any) => (
          <View key={u.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 10, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={{ fontWeight: '800', color: theme.text }}>{u.bloodGroup} · {u.component || 'Whole Blood'}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>{u.bankName || 'Verified Blood Bank'}</Text>
            </View>
            <BadgePill label={`${u.unitsAvailable ?? u.quantity ?? 0} units`} color={COLORS.emergencyRed} />
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
