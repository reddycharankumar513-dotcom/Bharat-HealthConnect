import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useOfflineModelsStore } from '@/stores/useOfflineModelsStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function OfflineModelsManagerScreen() {
  const theme = useAppTheme();
  const { packs, isExpoGo, startDownload, pauseDownload, removePack } = useOfflineModelsStore();
  const { queue, isSyncing, lastSyncedAt, processSyncQueue } = useSyncStore();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16 }}>
      <HealthcareCard>
        <Text style={{ fontWeight: '900', fontSize: 17, color: theme.text }}>Offline AI & Speech Model Packs</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
          Runtime detected: {isExpoGo ? 'Expo Go (Native C++ whisper.cpp / llama.cpp / ONNX packs require EAS Dev Build)' : 'Custom Native Build Supported'}. Initial APK never bundles heavy models.
        </Text>
      </HealthcareCard>

      {packs.map((pack) => (
        <HealthcareCard key={pack.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontWeight: '800', color: theme.text, flex: 1 }}>{pack.name}</Text>
            <BadgePill
              label={pack.installState}
              color={pack.installState === 'INSTALLED' ? COLORS.emerald : pack.installState === 'UNSUPPORTED_IN_EXPO_GO' ? COLORS.warningAmber : COLORS.healthcareBlue}
            />
          </View>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
            Runtime: {pack.runtime} · Size: {pack.sizeMb} MB · Min RAM: {pack.minRamGb} GB · v{pack.version}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 8 }}>
            Languages: {pack.languages.join(', ')} · SHA-256: {pack.sha256.slice(0, 14)}...
          </Text>

          {pack.installState === 'DOWNLOADING' && (
            <Text style={{ color: COLORS.medicalTeal, fontWeight: '700', fontSize: 12, marginBottom: 6 }}>
              Downloading... {pack.progressPct}%
            </Text>
          )}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {pack.installState !== 'INSTALLED' && (
              <View style={{ flex: 1 }}>
                <ActionButton
                  label={pack.installState === 'DOWNLOADING' ? 'Pause' : pack.installState === 'PAUSED' ? 'Resume' : 'Download'}
                  onPress={() => (pack.installState === 'DOWNLOADING' ? pauseDownload(pack.id) : startDownload(pack.id))}
                />
              </View>
            )}
            {(pack.installState === 'INSTALLED' || pack.installState === 'PAUSED') && (
              <View style={{ flex: 1 }}>
                <ActionButton label="Delete Pack" variant="danger" onPress={() => removePack(pack.id)} />
              </View>
            )}
          </View>
        </HealthcareCard>
      ))}

      <HealthcareCard>
        <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text }}>Offline Sync Outbox ({queue.length})</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginVertical: 4 }}>
          Last Synced: {lastSyncedAt || 'Never synced this session'}
        </Text>
        <ActionButton label="Run Manual Sync Now" variant="secondary" loading={isSyncing} onPress={() => processSyncQueue()} />
        {queue.slice(0, 8).map((item) => (
          <View key={item.id} style={{ borderWidth: 1, borderColor: theme.cardBorder, borderRadius: 10, padding: 8, marginTop: 8 }}>
            <Text style={{ fontWeight: '700', fontSize: 12, color: theme.text }}>{item.category} · {item.status}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>{item.idempotencyKey}</Text>
          </View>
        ))}
      </HealthcareCard>
    </ScrollView>
  );
}
