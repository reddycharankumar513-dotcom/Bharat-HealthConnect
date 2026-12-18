import React from 'react';
import { Text, ScrollView, RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function PredictiveAnalyticsScreen() {
  const theme = useAppTheme();
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['trained-ml-models'],
    queryFn: () => healthcareApi.getTrainedModels(),
  });
  const models = data?.models || {};

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <Text style={{ fontWeight: '900', fontSize: 16, color: theme.text }}>
          Dataset-Trained ML & Information Retrieval Registry ({Object.keys(models).length})
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          {data?.safetyNotice || 'Models provide preliminary decision support & analytics only — not clinical diagnosis.'}
        </Text>
      </HealthcareCard>

      {Object.entries(models).map(([key, m]: [string, any]) => (
        <HealthcareCard key={key}>
          <Text style={{ fontWeight: '800', fontSize: 14, color: theme.text }}>{m.modelName}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 11, marginVertical: 4 }}>{m.dataset}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {m.testTop1Accuracy != null && <BadgePill label={`Test Top-1: ${(m.testTop1Accuracy * 100).toFixed(2)}%`} />}
            {m.lightgbmTestAccuracy != null && <BadgePill label={`Audio Acc: ${(m.lightgbmTestAccuracy * 100).toFixed(2)}%`} />}
            {m.questionRetrievalRecallAt5 != null && <BadgePill label={`Recall@5: ${(m.questionRetrievalRecallAt5 * 100).toFixed(1)}%`} />}
            {m.primaryMetric?.dedupTestAccuracy != null && <BadgePill label={`Dedup Acc: ${(m.primaryMetric.dedupTestAccuracy * 100).toFixed(2)}%`} />}
            {m.dedupLinearSoftmaxTop1Accuracy != null && <BadgePill label={`Dedup CV: ${(m.dedupLinearSoftmaxTop1Accuracy * 100).toFixed(1)}%`} />}
            {m.cv5LogRegRocAuc != null && <BadgePill label={`CV5 AUC: ${m.cv5LogRegRocAuc}`} />}
          </View>
        </HealthcareCard>
      ))}
    </ScrollView>
  );
}
