import React from 'react';
import { View, Text, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { ActionButton, BadgePill, EmptyStateCard, HealthcareCard, SkeletonCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PhcMedicalOfficerScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const qc = useQueryClient();

  const { data: reqRes, isFetching, refetch } = useQuery({
    queryKey: ['phc-rural-requests'],
    queryFn: () => healthcareApi.listRuralRequests(),
  });

  const requests = reqRes?.requests || [];

  const handleAction = async (requestId: string, action: 'acknowledge' | 'assign' | 'escalate' | 'complete') => {
    try {
      if (action === 'acknowledge') {
        await healthcareApi.acknowledgeRuralRequest(requestId, { notes: 'Acknowledged by PHC Medical Officer' });
      } else if (action === 'assign') {
        await healthcareApi.assignRuralWorker(requestId, { workerName: 'ASHA Chinakakani Team' });
      } else if (action === 'escalate') {
        await healthcareApi.escalateRuralRequest(requestId, { reason: 'Escalated to District Hospital / CHC' });
      } else {
        await healthcareApi.completeRuralRequest(requestId, { resolutionNotes: 'Completed at PHC' });
      }
      Alert.alert('Updated', `Request ${action}d successfully.`);
      qc.invalidateQueries({ queryKey: ['phc-rural-requests'] });
    } catch (err: any) {
      Alert.alert('Action Notice', err?.message || 'Unable to update PHC request.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>PHC / CHC Medical Officer Desk</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Manage village assistance requests, assign ASHA/ANM workers, escalate unresolved alerts, and launch specialist tele-referrals.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <ActionButton label="Specialist Referrals" variant="secondary" onPress={() => router.push('/(specialist)')} />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton label="Emergency 108/112" variant="danger" onPress={() => router.push('/(emergency)/sos')} />
          </View>
        </View>
      </HealthcareCard>

      {isFetching && requests.length === 0 ? (
        <SkeletonCard lines={4} />
      ) : requests.length === 0 ? (
        <EmptyStateCard title="No Pending PHC Requests" description="All village assistance alerts are up to date." />
      ) : (
        requests.map((r: any) => (
          <HealthcareCard key={r.id}>
            <View style={styles.rowBetween}>
              <Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>{r.requestRef || r.id}</Text>
              <BadgePill
                label={r.status || 'OPEN'}
                color={r.status === 'ESCALATED' ? COLORS.emergencyRed : r.status === 'COMPLETED' ? COLORS.emerald : COLORS.healthcareBlue}
              />
            </View>
            <Text style={{ color: theme.text, fontWeight: '700', marginTop: 4 }}>{r.citizenName} · {r.villageName || 'Village'}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
              {r.category} — {r.symptomsSummary}
            </Text>
            {r.status !== 'COMPLETED' && (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Acknowledge" onPress={() => handleAction(r.id, 'acknowledge')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Assign ASHA" variant="secondary" onPress={() => handleAction(r.id, 'assign')} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Escalate CHC" variant="danger" onPress={() => handleAction(r.id, 'escalate')} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Complete" variant="outline" onPress={() => handleAction(r.id, 'complete')} />
                  </View>
                </View>
              </View>
            )}
          </HealthcareCard>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
