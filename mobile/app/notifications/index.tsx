import React from 'react';
import { View, Text, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { ActionButton, BadgePill, EmptyStateCard, HealthcareCard, SkeletonCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function NotificationsScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const { language } = useSettingsStore();

  const { data: notifRes, isFetching, refetch } = useQuery({
    queryKey: ['mobile-notifications', language],
    queryFn: () => healthcareApi.listNotifications(language.split('-')[0]),
  });

  const notifications = notifRes?.notifications || [];

  const markRead = async (id: string) => {
    try {
      await healthcareApi.markNotificationRead(id);
      qc.invalidateQueries({ queryKey: ['mobile-notifications'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to update notification.');
    }
  };

  const markAllRead = async () => {
    try {
      await healthcareApi.markAllNotificationsRead();
      qc.invalidateQueries({ queryKey: ['mobile-notifications'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to mark notifications read.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={[styles.title, { color: theme.text }]}>Notification Centre ({notifications.length})</Text>
          <BadgePill label={`${notifRes?.unreadCount ?? 0} Unread`} color={COLORS.medicalTeal} />
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Privacy Guard: Sensitive diagnoses and lab metrics are redacted from push/lock-screen previews.
        </Text>
        <ActionButton label="Mark All Read" variant="outline" onPress={markAllRead} />
      </HealthcareCard>

      {isFetching && notifications.length === 0 ? (
        <SkeletonCard lines={4} />
      ) : notifications.length === 0 ? (
        <EmptyStateCard title="No Notifications" description="Appointment reminders, lab report alerts, and PHC updates appear here." />
      ) : (
        notifications.map((n: any) => (
          <HealthcareCard key={n.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ color: theme.text, fontWeight: '800', flex: 1 }}>{n.title}</Text>
              <BadgePill label={n.read ? 'READ' : 'NEW'} color={n.read ? '#64748B' : COLORS.healthcareBlue} />
            </View>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 6 }}>{n.message}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 8 }}>{n.timestamp}</Text>
            {!n.read && <ActionButton label="Mark Read" variant="outline" onPress={() => markRead(n.id)} />}
          </HealthcareCard>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 17, fontWeight: '800' },
});
