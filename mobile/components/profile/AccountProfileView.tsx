import React, { useState } from 'react';
import { View, Text, ScrollView, Switch, TextInput, Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { LANGUAGE_STATUS_REGISTRY, SUPPORTED_LANGUAGES } from '@/locales/i18n';
import { purgeSensitiveOfflineRecords } from '@/database/sqlite';
import {
  ActionButton,
  BadgePill,
  ErrorBannerCard,
  HealthcareCard,
  useAppTheme,
} from '@/components/ui/ThemePrimitives';

const V1_VERIFIED_LANGUAGES = SUPPORTED_LANGUAGES.filter((l) =>
  ['en-IN', 'hi-IN', 'te-IN'].includes(l.code)
);

export const AccountProfileView: React.FC = () => {
  const router = useRouter();
  const qc = useQueryClient();
  const theme = useAppTheme();
  const { user, biometricEnabled, toggleBiometricLock, logout } = useAuthStore();
  const {
    language,
    setLanguage,
    isDark,
    toggleDark,
    reducedMotion,
    toggleReducedMotion,
    highContrast,
    toggleHighContrast,
    fontScale,
    setFontScale,
    manualOffline,
    setManualOffline,
    setOfflineRecordCacheConsent,
  } = useSettingsStore();

  const [depName, setDepName] = useState('');
  const [depRelation, setDepRelation] = useState('CHILD');
  const isPatient = !user?.role || user.role === 'PATIENT';

  const { data: famRes, error: famErr, refetch: refetchFam } = useQuery({
    queryKey: ['family-members', user?.id],
    queryFn: () => healthcareApi.listFamilyAndCaregivers(),
    enabled: isPatient,
  });

  const { data: aiConsentRes, refetch: refetchAiConsent } = useQuery({
    queryKey: ['ai-consents', user?.id],
    queryFn: () => healthcareApi.getAiConsents(),
    enabled: Boolean(user?.id),
  });

  const familyMembers = famRes?.members || [];
  const aiConsents = aiConsentRes?.consents || [];

  const handleAddDependent = async () => {
    if (!depName.trim()) {
      Alert.alert('Validation', 'Enter the family member full name.');
      return;
    }
    try {
      await healthcareApi.addFamilyMember({ fullName: depName.trim(), relation: depRelation });
      Alert.alert('Added', 'Family dependent linked under authorized guardian controls.');
      setDepName('');
      qc.invalidateQueries({ queryKey: ['family-members'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to add family member.');
    }
  };

  const handleToggleAiConsent = async (scope: string, nextGranted: boolean) => {
    try {
      await healthcareApi.updateAiConsent(scope, nextGranted);
      refetchAiConsent();
    } catch (err: any) {
      Alert.alert('Consent Notice', err?.message || 'Could not update AI privacy consent.');
    }
  };

  const handlePurgeOfflineCache = async () => {
    await purgeSensitiveOfflineRecords();
    await setOfflineRecordCacheConsent(false);
    Alert.alert('Local Cache Cleared', 'Encrypted offline records and encryption key removed from this device.');
  };

  const handleDeletionRequest = () => {
    Alert.alert(
      'DPDP Account & Data Erasure Request',
      'Submit a formal DPDP Act data-deletion request to the Bharat HealthConnect Privacy Officer? Active statutory hospital records remain retained per Indian clinical compliance policy.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit Request',
          style: 'destructive',
          onPress: async () => {
            try {
              await healthcareApi.submitGrievance({
                module: 'PRIVACY_RETENTION',
                category: 'ACCOUNT_DELETION',
                subject: 'DPDP Account Deletion & Cache Purge Request',
                description: `Requested via mobile by ${user?.email || 'user'}`,
                priority: 'HIGH',
              });
              await purgeSensitiveOfflineRecords();
              Alert.alert('Request Logged', 'Privacy deletion request submitted and local device cache cleared.');
            } catch (err: any) {
              Alert.alert('Notice', err?.message || 'Unable to submit online; local device cache purged.');
            }
          },
        },
      ]
    );
  };

  const handleSignOut = async () => {
    qc.clear();
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={styles.container}>
      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.heading, { color: theme.text, fontSize: 18 * theme.fontScale }]}>
              {user?.fullName || 'Bharat HealthConnect User'}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 * theme.fontScale, marginTop: 2 }}>
              {user?.email || 'Offline Session'} · Role: {user?.role || 'PATIENT'}
            </Text>
          </View>
          <BadgePill label={user?.role || 'PATIENT'} />
        </View>
      </HealthcareCard>

      {isPatient && (
        <HealthcareCard>
          <Text style={[styles.heading, { color: theme.text, marginBottom: 6 }]}>
            Family &amp; Caregiver Locker ({familyMembers.length})
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 8 }}>
            Guardian authorization required; never grants unrestricted access to another adult&apos;s records.
          </Text>
          {famErr ? (
            <ErrorBannerCard message={(famErr as any)?.message || 'Failed to load family list'} onRetry={() => refetchFam()} />
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            <TextInput
              value={depName}
              onChangeText={setDepName}
              placeholder="Dependent Full Name"
              placeholderTextColor="#94A3B8"
              style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder }]}
            />
            <ActionButton label="Add" onPress={handleAddDependent} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            {['CHILD', 'PARENT', 'SPOUSE'].map((rel) => (
              <View key={rel} style={{ flex: 1 }}>
                <ActionButton
                  label={rel}
                  variant={depRelation === rel ? 'secondary' : 'outline'}
                  onPress={() => setDepRelation(rel)}
                />
              </View>
            ))}
          </View>
          {familyMembers.slice(0, 5).map((m: any) => (
            <View key={m.id} style={styles.row}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{m.fullName}</Text>
              <BadgePill label={m.relation || 'DEPENDENT'} />
            </View>
          ))}
        </HealthcareCard>
      )}

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>
          DPDP Act &amp; AI Data Consents ({aiConsents.length})
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 8 }}>
          You control whether AI services may reference authorized health records or store anonymized clinical assistance preferences.
        </Text>
        {aiConsents.map((c: any) => (
          <View key={c.scope} style={styles.row}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{c.scope}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>{c.description || 'Optional AI processing consent'}</Text>
            </View>
            <Switch value={Boolean(c.granted)} onValueChange={(v) => handleToggleAiConsent(c.scope, v)} />
          </View>
        ))}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Language &amp; Accessibility</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {V1_VERIFIED_LANGUAGES.map((l) => (
            <ActionButton
              key={l.code}
              label={l.nativeLabel}
              variant={language === l.code ? 'primary' : 'outline'}
              onPress={() => setLanguage(l.code)}
            />
          ))}
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 10 }}>
          English, Hindi, and Telugu are enabled for mobile v1. Other Indian languages ({LANGUAGE_STATUS_REGISTRY.filter((x) => x.status !== 'VERIFIED_ENABLED').map((x) => x.label).join(', ')}) await translation verification.
        </Text>
        <View style={styles.row}>
          <Text style={{ color: theme.text }}>Dark Theme</Text>
          <Switch value={isDark} onValueChange={toggleDark} />
        </View>
        <View style={styles.row}>
          <Text style={{ color: theme.text }}>High Contrast</Text>
          <Switch value={highContrast} onValueChange={toggleHighContrast} />
        </View>
        <View style={styles.row}>
          <Text style={{ color: theme.text }}>Reduced Motion (2D Fallback)</Text>
          <Switch value={reducedMotion} onValueChange={toggleReducedMotion} />
        </View>
        <View style={styles.row}>
          <Text style={{ color: theme.text }}>Biometric App Lock</Text>
          <Switch value={biometricEnabled} onValueChange={toggleBiometricLock} />
        </View>
        <View style={styles.row}>
          <Text style={{ color: theme.text }}>Manual Offline Mode</Text>
          <Switch value={manualOffline} onValueChange={setManualOffline} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {[1.0, 1.15, 1.3].map((sc) => (
            <View key={sc} style={{ flex: 1 }}>
              <ActionButton
                label={`${Math.round(sc * 100)}% Text`}
                variant={fontScale === sc ? 'secondary' : 'outline'}
                onPress={() => setFontScale(sc)}
              />
            </View>
          ))}
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Notifications, Privacy &amp; Session</Text>
        <View style={{ gap: 10 }}>
          <ActionButton label="Notification Centre" variant="secondary" onPress={() => router.push('/notifications')} />
          <ActionButton label="Purge Encrypted Offline Cache" variant="outline" onPress={handlePurgeOfflineCache} />
          <ActionButton label="Replay 5-Step Onboarding Tour" variant="outline" onPress={() => router.push('/onboarding')} />
          <ActionButton label="Request DPDP Data Deletion" variant="outline" onPress={handleDeletionRequest} />
          <ActionButton label="Sign Out & Wipe Local Cache" variant="danger" onPress={handleSignOut} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  heading: { fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44 },
});
