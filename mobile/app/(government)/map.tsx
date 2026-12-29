import React from 'react';
import { View, Text, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, EmptyStateCard, ErrorBannerCard, HealthcareCard, SkeletonCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function AccessibilityGisMapScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();

  const { data: covRes, isFetching: f1, error: e1, refetch: r1 } = useQuery({
    queryKey: ['gis-coverage'],
    queryFn: () => healthcareApi.gisCoverage(),
  });
  const { data: underRes, isFetching: f2, refetch: r2 } = useQuery({
    queryKey: ['gis-underserved'],
    queryFn: () => healthcareApi.gisUnderservedRegions(),
  });
  const { data: recRes, refetch: r3 } = useQuery({
    queryKey: ['gis-recommendations'],
    queryFn: () => healthcareApi.gisRecommendations(),
  });

  const coverage = covRes?.coverage || covRes?.regions || [];
  const underserved = underRes?.regions || underRes?.underserved || [];
  const recs = recRes?.recommendations || [];

  const handleReview = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await healthcareApi.gisReviewRecommendation(id, { decision, reviewNotes: `${decision} from mobile command console` });
      Alert.alert('Recorded', `Recommendation marked ${decision}.`);
      qc.invalidateQueries({ queryKey: ['gis-recommendations'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to update recommendation.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={f1 || f2} onRefresh={() => { r1(); r2(); r3(); }} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Healthcare Accessibility GIS</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Drill-down: India → State (AP) → District (Guntur) → Mandal → Village. Individual patient home coordinates are never plotted.
        </Text>
        <Text style={{ color: COLORS.warningAmber, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
          Data Freshness & Limitations: Based on synthetic census/facility coordinates; resource allocation requires human approval.
        </Text>
      </HealthcareCard>

      {!!e1 && <ErrorBannerCard message={(e1 as any)?.message} code={(e1 as any)?.code} onRetry={r1} />}

      {f1 && coverage.length === 0 ? (
        <SkeletonCard lines={3} />
      ) : (
        <HealthcareCard>
          <Text style={[styles.section, { color: theme.text }]}>Underserved Regions & Accessibility Index (0–100)</Text>
          {underserved.length === 0 && coverage.length === 0 ? (
            <EmptyStateCard title="No Underserved Regions Flagged" description="Run an accessibility assessment or pull to refresh." />
          ) : (
            (underserved.length ? underserved : coverage).slice(0, 8).map((r: any, idx: number) => (
              <View key={r.id || idx} style={[styles.row, { borderColor: theme.cardBorder }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{r.name || r.regionName || r.mandalName}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    Score: {r.accessibilityScore ?? r.score ?? 'N/A'} · Travel Est: {r.estimatedTravelMinutes ?? 'N/A'} min
                  </Text>
                </View>
                <BadgePill
                  label={Number(r.accessibilityScore ?? r.score ?? 50) < 45 ? 'UNDERSERVED' : 'COVERED'}
                  color={Number(r.accessibilityScore ?? r.score ?? 50) < 45 ? COLORS.emergencyRed : COLORS.emerald}
                />
              </View>
            ))
          )}
        </HealthcareCard>
      )}

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Human-Approved Deployment Recommendations</Text>
        {recs.length === 0 ? (
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>No pending Mobile Medical Unit / PHC recommendations.</Text>
        ) : (
          recs.map((rec: any) => (
            <View key={rec.id} style={[styles.row, { borderColor: theme.cardBorder, flexDirection: 'column', alignItems: 'stretch' }]}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{rec.title || rec.recommendation}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginVertical: 4 }}>
                Status: {rec.status} · Source: {rec.dataSource || 'GIS Accessibility Index'}
              </Text>
              {rec.status === 'PENDING_REVIEW' && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Approve" onPress={() => handleReview(rec.id, 'APPROVED')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Reject" variant="outline" onPress={() => handleReview(rec.id, 'REJECTED')} />
                  </View>
                </View>
              )}
            </View>
          ))
        )}
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800' },
  section: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  row: { borderTopWidth: 1, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
