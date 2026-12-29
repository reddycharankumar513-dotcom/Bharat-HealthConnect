import React from 'react';
import { View, Text, ScrollView, RefreshControl, Pressable } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { WebOnlyNoticeCard } from '@/components/common/WebOnlyNoticeCard';
import { COLORS } from '@/utils/theme';

const HOSPITAL_TILES = [
  { label: 'Reception & OPD Queue', route: '/(hospital)/reception' },
  { label: 'Nursing Station', route: '/(hospital)/nursing' },
  { label: 'IPD, Bed & ICU Grid', route: '/(hospital)/ipd-beds' },
  { label: 'Operation Theatre', route: '/(hospital)/ot' },
  { label: 'HR & Staff Roster', route: '/(hospital)/hr' },
  { label: 'Blood Bank', route: '/(hospital)/blood-bank' },
  { label: 'Insurance & PM-JAY', route: '/(hospital)/insurance' },
  { label: 'Offline Billing', route: '/(hospital)/finance' },
  { label: 'Maintenance & Cleaning', route: '/(hospital)/maintenance' },
  { label: 'Emergency Control', route: '/(emergency)/control-room' },
];

export default function HospitalAdminDashboardScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['hospital-overview'],
    queryFn: () => healthcareApi.hospitalOverview(),
  });

  const stats = data?.stats || data || {};

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <WebOnlyNoticeCard
        title="Hospital Administration Is Web-Only in Mobile v1"
        description="IPD/ICU bed matrices, OT scheduling, finance, HR rosters, and billing consoles operate on the web dashboard."
      />
      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontWeight: '900', fontSize: 18, color: theme.text }}>Hospital Operations Hub</Text>
          <BadgePill label="HOSPITAL OS" color={COLORS.healthcareBlue} />
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>
          Departments: {stats.departmentsCount ?? data?.departments?.length ?? 'Active'} · Beds Tracked: {stats.totalBeds ?? 'Synced'} · Branches: {stats.branchesCount ?? 1}
        </Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 10 }}>Operational Modules (Mobile Native)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {HOSPITAL_TILES.map((t) => (
            <Pressable
              key={t.route}
              onPress={() => router.push(t.route as any)}
              style={{ width: '48%', borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 12, padding: 12, backgroundColor: theme.bg }}
            >
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      </HealthcareCard>
      <ActionButton label="Settings & Sign Out" variant="outline" onPress={() => router.push('/(patient)/profile')} />
    </ScrollView>
  );
}
