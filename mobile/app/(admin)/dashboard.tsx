import React from 'react';
import { View, Text, ScrollView, RefreshControl, Pressable } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { WORKSPACES_28 } from '@/types';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { WebOnlyNoticeCard } from '@/components/common/WebOnlyNoticeCard';
import { COLORS } from '@/utils/theme';

export default function CentralAdminDashboardScreen() {
  const router = useRouter();
  const theme = useAppTheme();

  const { data: statsRes, isFetching, refetch } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => healthcareApi.adminStats(),
  });
  const { data: logsRes } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => healthcareApi.adminAuditLogs(1),
  });

  const stats = statsRes?.stats || {};
  const logs = logsRes?.logs || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <WebOnlyNoticeCard
        title="Central Administration Is Web-Only in Mobile v1"
        description="Use the Bharat HealthConnect desktop web portal for multi-tenant governance, provider approvals, and audit log exports."
      />
      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontWeight: '900', fontSize: 18, color: theme.text }}>Central Platform Governance</Text>
          <BadgePill label="CENTRAL_ADMIN" color={COLORS.healthcareBlue} />
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 6 }}>
          Patients: {stats.totalPatients ?? 0} · Doctors: {stats.totalDoctors ?? 0} · Hospitals: {stats.totalHospitals ?? 0} · Pending Reviews: {stats.pendingVerifications ?? 0}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <View style={{ flex: 1 }}><ActionButton label="Trained ML & Analytics" variant="secondary" onPress={() => router.push('/(admin)/analytics')} /></View>
          <View style={{ flex: 1 }}><ActionButton label="Support Desk" variant="outline" onPress={() => router.push('/(admin)/support')} /></View>
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 15, color: theme.text, marginBottom: 8 }}>
          All 28 Role Workspaces Navigation
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {WORKSPACES_28.map((ws) => (
            <Pressable
              key={ws.id}
              onPress={() => router.push(ws.route as any)}
              style={{ width: '48%', borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 9 }}
            >
              <Text style={{ color: COLORS.medicalTeal, fontWeight: '800', fontSize: 10 }}>#{ws.number} · {ws.category}</Text>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>{ws.title}</Text>
            </Pressable>
          ))}
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={{ fontWeight: '800', color: theme.text, marginBottom: 8 }}>Recent Audit Logs ({logsRes?.total ?? logs.length})</Text>
        {logs.slice(0, 6).map((l: any) => (
          <View key={l.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.cardBorder }}>
            <Text style={{ fontWeight: '700', fontSize: 12, color: theme.text }}>{l.action} ({l.userRole})</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>{l.resource} · {l.timestamp}</Text>
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
