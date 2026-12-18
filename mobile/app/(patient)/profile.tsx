import React from 'react';
import { View, Text, ScrollView, Switch, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { SUPPORTED_LANGUAGES } from '@/locales/i18n';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export default function PatientProfileScreen() {
  const router = useRouter();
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
        <Text style={[styles.heading, { color: theme.text, marginBottom: 8 }]}>Language & Accessibility (R5)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {SUPPORTED_LANGUAGES.map((l) => (
            <ActionButton
              key={l.code}
              label={l.nativeLabel}
              variant={language === l.code ? 'primary' : 'outline'}
              onPress={() => setLanguage(l.code)}
            />
          ))}
        </View>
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
          <ActionButton label="Offline AI & Model Download Manager" variant="secondary" onPress={() => router.push('/settings/offline-models')} />
          <ActionButton label="Replay 5-Step Onboarding Tour" variant="outline" onPress={() => router.push('/onboarding')} />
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
});
