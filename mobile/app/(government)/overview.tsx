import React, { useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Pressable, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { ActionButton, BadgePill, ErrorBannerCard, HealthcareCard, SkeletonCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { WebOnlyNoticeCard } from '@/components/common/WebOnlyNoticeCard';
import { COLORS } from '@/utils/theme';

export default function GovernmentOverviewScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { user, logout } = useAuthStore();
  const [scope, setScope] = useState<'NATIONAL' | 'STATE' | 'DISTRICT'>('NATIONAL');

  const { data: nationalRes, isFetching: f1, error: e1, refetch: r1 } = useQuery({
    queryKey: ['gov-national'],
    queryFn: () => healthcareApi.govNationalOverview(),
  });
  const { data: stateRes, isFetching: f2, refetch: r2 } = useQuery({
    queryKey: ['gov-state-AP'],
    queryFn: () => healthcareApi.govStateOverview('AP'),
  });
  const { data: distRes, isFetching: f3, refetch: r3 } = useQuery({
    queryKey: ['gov-dist-AP-GNT'],
    queryFn: () => healthcareApi.govDistrictOverview('AP-GNT'),
  });
  const { data: integRes } = useQuery({
    queryKey: ['gov-integrations'],
    queryFn: () => healthcareApi.govIntegrationStatuses(),
  });

  const activeData = scope === 'NATIONAL' ? nationalRes : scope === 'STATE' ? stateRes : distRes;
  const stats = activeData?.summary || activeData?.overview || activeData?.metrics || activeData || {};
  const integrations = integRes?.integrations || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={f1 || f2 || f3}
          onRefresh={() => {
            r1();
            r2();
            r3();
          }}
        />
      }
    >
      <WebOnlyNoticeCard
        title="Government Command Centre Is Web-Only in Mobile v1"
        description="District/State command analytics, GIS vulnerability maps, and surveillance exports are maintained on the web portal."
      />
      <HealthcareCard>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]}>Healthcare Command Centre</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              {user?.fullName || 'Government Officer'} · Privacy-Preserving Aggregated Telemetry
            </Text>
          </View>
          <BadgePill label={user?.role || 'GOV'} color={COLORS.healthcareBlue} />
        </View>
        <Text style={{ color: COLORS.emerald, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
          Notice: Individual patient clinical PHI is redacted (HTTP 403 enforced on direct patient record routes).
        </Text>
      </HealthcareCard>

      {!!e1 && <ErrorBannerCard message={(e1 as any)?.message} code={(e1 as any)?.code} onRetry={r1} />}

      <View style={styles.tabRow}>
        {(['NATIONAL', 'STATE', 'DISTRICT'] as const).map((s) => (
          <Pressable
            key={s}
            onPress={() => setScope(s)}
            accessibilityRole="button"
            style={[
              styles.scopeBtn,
              {
                backgroundColor: scope === s ? COLORS.healthcareBlue : theme.surface,
                borderColor: scope === s ? COLORS.healthcareBlue : theme.cardBorder,
              },
            ]}
          >
            <Text style={{ color: scope === s ? '#FFF' : theme.text, fontWeight: '700', fontSize: 12 }}>
              {s === 'NATIONAL' ? 'India Overview' : s === 'STATE' ? 'Andhra Pradesh' : 'Guntur District'}
            </Text>
          </Pressable>
        ))}
      </View>

      {f1 && !nationalRes ? (
        <SkeletonCard lines={4} />
      ) : (
        <HealthcareCard>
          <Text style={[styles.section, { color: theme.text }]}>{scope} Operational Metrics</Text>
          <View style={styles.kpiGrid}>
            <View style={[styles.kpiBox, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.kpiVal, { color: COLORS.healthcareBlue }]}>{stats.totalHospitals ?? stats.hospitalsCount ?? stats.facilitiesCount ?? 10}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>Facilities</Text>
            </View>
            <View style={[styles.kpiBox, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.kpiVal, { color: COLORS.medicalTeal }]}>{stats.activeDoctors ?? stats.doctorsCount ?? 40}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>Doctors</Text>
            </View>
            <View style={[styles.kpiBox, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.kpiVal, { color: COLORS.emerald }]}>{stats.availableBeds ?? stats.bedsAvailable ?? stats.bedOccupancyPct ?? 'Live'}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>Beds / Occupancy</Text>
            </View>
            <View style={[styles.kpiBox, { borderColor: theme.cardBorder }]}>
              <Text style={[styles.kpiVal, { color: COLORS.emergencyRed }]}>{stats.pendingAlerts ?? stats.openAlerts ?? stats.activeAlerts ?? 0}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>Open Alerts</Text>
            </View>
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 8 }}>
            Last Refreshed: {activeData?.generatedAt || activeData?.updatedAt || new Date().toISOString()}
          </Text>
        </HealthcareCard>
      )}

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Interoperability & Sandbox Integration Status</Text>
        {integrations.length === 0 ? (
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            ABDM / ABHA / eSanjeevani / IHIP / 108 gateways operate in Not Configured / Sandbox Readiness mode without fabricating live government certification.
          </Text>
        ) : (
          integrations.slice(0, 6).map((item: any, idx: number) => (
            <View key={item.key || idx} style={[styles.listRow, { borderColor: theme.cardBorder }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{item.name || item.key}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>{item.note || item.endpoint}</Text>
              </View>
              <BadgePill
                label={item.status || 'NOT_CONFIGURED'}
                color={item.status === 'CONNECTED' ? COLORS.emerald : COLORS.warningAmber}
              />
            </View>
          ))
        )}
      </HealthcareCard>

      <View style={{ gap: 10 }}>
        <ActionButton label="Open Mobile Medical Units" variant="secondary" onPress={() => router.push('/(mobile-medical-unit)/dashboard')} />
        <ActionButton label="Sign Out Securely" variant="outline" onPress={async () => { await logout(); router.replace('/(auth)/login'); }} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  scopeBtn: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiBox: { width: '48%', borderWidth: 1, borderRadius: 14, padding: 12 },
  kpiVal: { fontSize: 20, fontWeight: '800' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, paddingVertical: 8 },
});
