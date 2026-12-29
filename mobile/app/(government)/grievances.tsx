import React from 'react';
import { View, Text, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function GovernmentGrievancesScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();

  const { data: gRes, isFetching, refetch } = useQuery({
    queryKey: ['gov-grievances'],
    queryFn: () => healthcareApi.listGrievances(),
  });
  const { data: fbRes, refetch: refetchFb } = useQuery({
    queryKey: ['gov-feedback-analytics'],
    queryFn: () => healthcareApi.feedbackAnalytics(),
  });

  const grievances = gRes?.grievances || [];
  const analytics = fbRes?.analytics || fbRes || {};

  const act = async (id: string, kind: 'escalate' | 'resolve') => {
    try {
      if (kind === 'escalate') {
        await healthcareApi.escalateGrievance(id, { reason: 'Escalated via mobile grievance officer console' });
      } else {
        await healthcareApi.resolveGrievance(id, { resolutionNotes: 'Resolved and logged by authorized officer' });
      }
      Alert.alert('Updated', `Grievance ${kind}d successfully.`);
      qc.invalidateQueries({ queryKey: ['gov-grievances'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Action blocked by jurisdiction or RBAC.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); refetchFb(); }} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Feedback NLP & 5-Tier Grievances</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Average Rating: {analytics.averageRating ?? 'N/A'} ★ · Total Feedback: {analytics.totalFeedback ?? 0} · Sentiment requires human review before staff action.
        </Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.section, { color: theme.text }]}>Active Citizen & Staff Grievances ({grievances.length})</Text>
        {grievances.map((g: any) => (
          <View key={g.id} style={[styles.item, { borderColor: theme.cardBorder }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>{g.subject || g.category}</Text>
              <BadgePill label={g.status || 'SUBMITTED'} color={g.status === 'RESOLVED' ? COLORS.emerald : COLORS.warningAmber} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 8 }}>
              Ref: {g.grievanceRef || g.id} · Tier {g.escalationTier ?? 1} · {g.description}
            </Text>
            {g.status !== 'RESOLVED' && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Escalate Tier" variant="secondary" onPress={() => act(g.id, 'escalate')} />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton label="Resolve" onPress={() => act(g.id, 'resolve')} />
                </View>
              </View>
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
  item: { borderTopWidth: 1, paddingVertical: 10 },
});
