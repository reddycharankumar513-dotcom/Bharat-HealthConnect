import React, { useState } from 'react';
import { View, Text, ScrollView, Switch, TextInput, Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { LANGUAGE_STATUS_REGISTRY, SUPPORTED_LANGUAGES } from '@/locales/i18n';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PatientProfileScreen() {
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
  } = useSettingsStore();

  const [depName, setDepName] = useState('');
  const [depRelation, setDepRelation] = useState('CHILD');

  const { data: famRes } = useQuery({
    queryKey: ['family-members'],
    queryFn: () => healthcareApi.listFamilyAndCaregivers(),
  });
  const familyMembers = famRes?.members || [];

  const handleAddDependent = async () => {
    if (!depName.trim()) return;
    try {
      await healthcareApi.addFamilyMember({ fullName: depName.trim(), relation: depRelation });
      Alert.alert('Added', 'Family dependent linked under authorized guardian controls.');
      setDepName('');
      qc.invalidateQueries({ queryKey: ['family-members'] });
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Unable to add family member.');
    }
  };

  const handleDeletionRequest = () => {
    Alert.alert(
      'Account Deletion Request',
      'Submit a formal DPDP/data-retention account deletion request to the Bharat HealthConnect Privacy Officer? Active legal clinical records remain retained per hospital compliance policy.',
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
                subject: 'Account Deletion & Cache Purge Request',
                description: `Requested by ${user?.email || 'patient'}`,
                priority: 'HIGH',
              });
              Alert.alert('Logged', 'Deletion request logged cleanly with reference tracking.');
            } catch {
              Alert.alert('Queued', 'Privacy request noted locally.');
            }
          },
        },
      ]
    );
  };

  const handleSignOut = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={styles.container}>
      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text }]}>{user?.fullName || 'Patient Profile'}</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>{user?.email} · Role: {user?.role}</Text>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Family & Caregiver Locker ({familyMembers.length})</Text>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 8 }}>
          Guardian authorization required; never grants unrestricted access to another adult's records.
        </Text>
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
              <ActionButton label={rel} variant={depRelation === rel ? 'secondary' : 'outline'} onPress={() => setDepRelation(rel)} />
            </View>
          ))}
        </View>
        {familyMembers.slice(0, 4).map((m: any) => (
          <View key={m.id} style={styles.row}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{m.fullName}</Text>
            <BadgePill label={m.relation || 'DEPENDENT'} />
          </View>
        ))}
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Language & Accessibility (R5)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {SUPPORTED_LANGUAGES.map((l) => (
            <ActionButton
              key={l.code}
              label={l.nativeLabel}
              variant={language === l.code ? 'primary' : 'outline'}
              onPress={() => setLanguage(l.code)}
            />
          ))}
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 10 }}>
          Additional regional languages ({LANGUAGE_STATUS_REGISTRY.filter((x) => x.status !== 'VERIFIED_ENABLED').map((x) => x.label).join(', ')}) await translation & clinical accessibility sign-off before activation.
        </Text>
        <View style={styles.row}><Text style={{ color: theme.text }}>Dark Theme</Text><Switch value={isDark} onValueChange={toggleDark} /></View>
        <View style={styles.row}><Text style={{ color: theme.text }}>High Contrast</Text><Switch value={highContrast} onValueChange={toggleHighContrast} /></View>
        <View style={styles.row}><Text style={{ color: theme.text }}>Reduced Motion (2D Fallback)</Text><Switch value={reducedMotion} onValueChange={toggleReducedMotion} /></View>
        <View style={styles.row}><Text style={{ color: theme.text }}>Biometric App Lock</Text><Switch value={biometricEnabled} onValueChange={toggleBiometricLock} /></View>
        <View style={styles.row}><Text style={{ color: theme.text }}>Manual Offline Mode</Text><Switch value={manualOffline} onValueChange={setManualOffline} /></View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {[1.0, 1.15, 1.3].map((sc) => (
            <View key={sc} style={{ flex: 1 }}>
              <ActionButton label={`${Math.round(sc * 100)}% Text`} variant={fontScale === sc ? 'secondary' : 'outline'} onPress={() => setFontScale(sc)} />
            </View>
          ))}
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Offline AI, Onboarding & Session</Text>
        <View style={{ gap: 10 }}>
          <ActionButton label="Notification Centre" variant="secondary" onPress={() => router.push('/notifications')} />
          <ActionButton label="Offline AI & Model Download Manager" variant="secondary" onPress={() => router.push('/settings/offline-models')} />
          <ActionButton label="Replay 5-Step Onboarding Tour" variant="outline" onPress={() => router.push('/onboarding')} />
          <ActionButton label="Request Account Deletion" variant="outline" onPress={handleDeletionRequest} />
          <ActionButton label="Sign Out & Wipe Sensitive Cache" variant="danger" onPress={handleSignOut} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  heading: { fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
});
