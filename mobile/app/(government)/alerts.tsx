import React from 'react';
import { View, Text, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, SkeletonCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function SurveillanceAndAlertsScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();

  const { data: sigRes, isFetching: f1, refetch: r1 } = useQuery({
    queryKey: ['surveillance-signals'],
    queryFn: () => healthcareApi.surveillanceSignals(),
  });
  const { data: alertRes, isFetching: f2, refetch: r2 } = useQuery({
    queryKey: ['gov-alerts'],
    queryFn: () => healthcareApi.listGovAlerts(),
  });

  const signals = sigRes?.signals || [];
  const alerts = alertRes?.alerts || [];

  const reviewSignal = async (id: string, decision: 'INVESTIGATING' | 'DISMISSED') => {
    try {
      await healthcareApi.surveillanceReviewSignal(id, { status: decision, notes: `Human authority review: ${decision}` });
      Alert.alert('Updated', `Signal set to ${decision}. AI never auto-declares outbreaks.`);
      qc.invalidateQueries({ queryKey: ['surveillance-signals'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to update signal.');
    }
  };

  const ackAlert = async (id: string) => {
    try {
      await healthcareApi.acknowledgeGovAlert(id);
      qc.invalidateQueries({ queryKey: ['gov-alerts'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to acknowledge alert.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={f1 || f2} onRefresh={() => { r1(); r2(); }} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Public Health Surveillance (EWMA / CUSUM)</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Small-cell counts &lt;3 are privacy-suppressed. Statistical anomaly signals require authorized Public Health Officer review.
        </Text>
      </HealthcareCard>

      {f1 && signals.length === 0 ? (
        <SkeletonCard lines={3} />
      ) : (
        <HealthcareCard>
          <Text style={[styles.section, { color: theme.text }]}>Statistical Signals ({signals.length})</Text>
          {signals.map((s: any) => (
            <View key={s.id} style={[styles.cardItem, { borderColor: theme.cardBorder }]}>
              <View style={styles.rowBetween}>
                <Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>{s.syndrome || s.category || 'Health Signal'}</Text>
                <BadgePill label={s.severity || s.status || 'OPEN'} color={COLORS.emergencyRed} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                Method: {s.detectionMethod || 'EWMA/CUSUM'} · District: {s.districtId || 'Guntur'} · Status: {s.status}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Investigate" variant="secondary" onPress={() => reviewSignal(s.id, 'INVESTIGATING')} />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Dismiss" variant="outline" onPress={() => reviewSignal(s.id, 'DISMISSED')} />
                </View>
              </View>
            </View>
          ))}
        </HealthcareCard>
      )}

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>PHC & Operational Alerts ({alerts.length})</Text>
        {alerts.map((a: any) => (
          <View key={a.id} style={[styles.cardItem, { borderColor: theme.cardBorder }]}>
            <View style={styles.rowBetween}>
              <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>{a.title || a.category}</Text>
              <BadgePill label={a.status || 'ACTIVE'} color={COLORS.warningAmber} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>{a.message}</Text>
            {a.status !== 'ACKNOWLEDGED' && a.status !== 'RESOLVED' && (
              <ActionButton label="Acknowledge Alert" onPress={() => ackAlert(a.id)} />
            )}
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  cardItem: { borderTopWidth: 1, paddingVertical: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 8 },
});
