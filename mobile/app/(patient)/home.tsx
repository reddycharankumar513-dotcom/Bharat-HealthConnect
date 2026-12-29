import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, RefreshControl, Pressable, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSyncStore } from '@/services/sync/syncEngine';
import {
  ActionButton,
  BadgePill,
  ErrorBannerCard,
  HealthcareCard,
  OfflineStatusBanner,
  SkeletonCard,
  useAppTheme,
} from '@/components/ui/ThemePrimitives';
import { ModuleFeedbackModal } from '@/components/common/ModuleFeedbackModal';
import { schedulePrivacySafeReminder } from '@/services/notifications/notificationService';
import { COLORS } from '@/utils/theme';

const V1_SERVICES_GRID = [
  { key: 'doctors', label: 'Find Doctors & Slots', route: '/(patient)/appointments' },
  { key: 'hospitals', label: 'Nearby Hospitals', tab: 'hospitals' },
  { key: 'medicines', label: 'Order Medicines (Cash/POS)', tab: 'medicines' },
  { key: 'orders', label: 'Track Medicine Orders', tab: 'orders' },
  { key: 'labs', label: 'Book Lab Tests', tab: 'labs' },
  { key: 'records', label: 'Rx, Reports & Consent', route: '/(patient)/records' },
];

export default function PatientHomeScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { user } = useAuthStore();
  const { queue, processSyncQueue } = useSyncStore();
  const [search, setSearch] = useState('');
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const { data: apptsRes, isFetching, error: apptsErr, refetch } = useQuery({
    queryKey: ['patient-appointments'],
    queryFn: () => healthcareApi.listAppointments(),
  });
  const { data: notifRes } = useQuery({
    queryKey: ['mobile-notifications-badge'],
    queryFn: () => healthcareApi.listNotifications('en', true),
  });

  const appointments = apptsRes?.appointments || [];
  const upcoming = appointments.filter((a: any) => a.status !== 'Cancelled' && a.status !== 'Completed').slice(0, 2);
  const unreadCount = notifRes?.unreadCount ?? 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => refetch()} />}
    >
      <OfflineStatusBanner pendingCount={queue.filter((q) => q.status !== 'SYNCED').length} onSyncPress={() => processSyncQueue()} />

      <View style={styles.greetingRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.greeting, { color: theme.text, fontSize: 22 * theme.fontScale }]}>
            Namaste, {user?.fullName || 'Patient'}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            ABHA ID: {user?.abhaId || 'Synthetic Sandbox Account'} · {user?.city || 'Hyderabad'}
          </Text>
        </View>
        <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button">
          <BadgePill label={unreadCount > 0 ? `Alerts (${unreadCount})` : 'Alerts Inbox'} color={COLORS.healthcareBlue} />
        </Pressable>
      </View>

      {!!apptsErr && (
        <ErrorBannerCard
          message={(apptsErr as any)?.message || 'Unable to sync appointments'}
          code={(apptsErr as any)?.code}
          onRetry={() => refetch()}
        />
      )}

      <TextInput
        value={search}
        onChangeText={setSearch}
        onSubmitEditing={() => router.push('/(patient)/appointments')}
        placeholder="Search doctors, specialties, hospitals, medicines..."
        placeholderTextColor="#94A3B8"
        style={[styles.searchInput, { backgroundColor: theme.surface, color: theme.text, borderColor: theme.cardBorder }]}
      />

      <View style={styles.ctaPair}>
        <View style={{ flex: 1 }}>
          <ActionButton label={t('emergencySos')} variant="danger" onPress={() => router.push('/(emergency)/sos')} />
        </View>
        <View style={{ flex: 1 }}>
          <ActionButton label={t('aiAssistant')} variant="secondary" onPress={() => router.push('/assistant')} />
        </View>
      </View>

      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Upcoming Appointments</Text>
          <Pressable onPress={() => router.push('/(patient)/appointments')} accessibilityRole="button">
            <Text style={{ color: COLORS.medicalTeal, fontWeight: '700', fontSize: 13 }}>Book / View All</Text>
          </Pressable>
        </View>
        {isFetching && appointments.length === 0 ? (
          <SkeletonCard lines={2} />
        ) : upcoming.length === 0 ? (
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>
            No upcoming visits. Tap Book / View All to schedule with verified doctors.
          </Text>
        ) : (
          upcoming.map((a: any) => (
            <View key={a.id} style={[styles.apptItem, { borderColor: theme.cardBorder }]}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>
                {a.doctor?.user?.fullName || 'Specialist'} ({a.status})
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                {a.date} · {a.timeSlot} · {a.hospital?.name || 'OPD'}
              </Text>
            </View>
          ))
        )}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 10 }]}>Core Healthcare Services</Text>
        <View style={styles.grid}>
          {V1_SERVICES_GRID.filter((item) => !search.trim() || item.label.toLowerCase().includes(search.toLowerCase())).map((item) => (
            <Pressable
              key={item.key}
              onPress={() => {
                if (item.route) router.push(item.route as any);
                else router.push(`/(patient)/services?tab=${item.tab}` as any);
              }}
              accessibilityRole="button"
              style={[styles.gridItem, { borderColor: theme.cardBorder, backgroundColor: theme.bg }]}
            >
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 6 }]}>Privacy-Safe Health Reminders</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 10 }}>
          Notifications never show sensitive diagnoses or drug names on your lock screen.
        </Text>
        <ActionButton
          label="Schedule Privacy-Safe Medicine Reminder"
          variant="outline"
          onPress={() => schedulePrivacySafeReminder('MEDICINE', 2)}
        />
        <View style={{ marginTop: 10 }}>
          <ActionButton label={t('submitFeedback')} variant="secondary" onPress={() => setFeedbackOpen(true)} />
        </View>
      </HealthcareCard>

      <ModuleFeedbackModal
        visible={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        moduleId="PATIENT_PORTAL"
        moduleLabel="Patient Healthcare Portal"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  greetingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  greeting: { fontWeight: '900' },
  searchInput: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, marginBottom: 12, minHeight: 48 },
  ctaPair: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  apptItem: { borderWidth: 1, borderRadius: 12, padding: 10, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gridItem: { width: '48%', borderWidth: 1, borderRadius: 12, padding: 14, minHeight: 56, justifyContent: 'center' },
});
