import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { VoiceOrbVisual } from '@/components/ui/ThemePrimitives';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { ROLE_TO_ROUTE_GROUP } from '@/types';
import { COLORS } from '@/utils/theme';

export default function SplashScreenRoute() {
  const router = useRouter();
  const { isHydrated, isAuthenticated, user } = useAuthStore();
  const { onboardingCompleted } = useSettingsStore();
  const [statusLabel, setStatusLabel] = useState('Initializing Firebase & offline SQLite store...');

  useEffect(() => {
    if (!isHydrated) return;
    setStatusLabel('Ready — connecting Bharat HealthConnect ecosystem');
    const t = setTimeout(() => {
      if (!onboardingCompleted && !isAuthenticated) {
        router.replace('/onboarding');
      } else if (isAuthenticated && user) {
        router.replace((ROLE_TO_ROUTE_GROUP[user.role] || '/(patient)/home') as any);
      } else {
        router.replace('/(auth)/login');
      }
    }, 900);
    return () => clearTimeout(t);
  }, [isHydrated, isAuthenticated, user, onboardingCompleted, router]);

  return (
    <View style={styles.container}>
      <VoiceOrbVisual active size={140} />
      <Text style={styles.brand}>
        Bharat <Text style={{ color: COLORS.emerald }}>HealthConnect</Text>
      </Text>
      <Text style={styles.tagline}>One Nation. One Connected Healthcare Ecosystem.</Text>
      <Text style={styles.status}>{statusLabel}</Text>

      <Pressable
        onPress={() => router.push('/(emergency)/sos')}
        accessibilityRole="button"
        style={styles.sosPill}
      >
        <Text style={styles.sosText}>EMERGENCY SOS (NO LOGIN REQUIRED) · 112 / 108</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.deepNavy, alignItems: 'center', justifyContent: 'center', padding: 28 },
  brand: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 22, letterSpacing: -0.4 },
  tagline: { fontSize: 13, color: COLORS.cyan, marginTop: 6, textAlign: 'center', fontWeight: '600' },
  status: { fontSize: 12, color: '#94A3B8', marginTop: 28 },
  sosPill: {
    marginTop: 42,
    backgroundColor: COLORS.emergencyRed,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
  },
  sosText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
});
