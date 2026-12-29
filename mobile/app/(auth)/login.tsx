import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/stores/useAuthStore';
import { LoginFormSchema } from '@/types';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme, VoiceOrbVisual } from '@/components/ui/ThemePrimitives';
import { isGoogleSignInConfigured } from '@/services/firebase/firebaseClient';
import { COLORS } from '@/utils/theme';

const MOBILE_V1_DEMO_ROLES = [
  { label: 'Patient (ABHA)', email: 'patient@bharathealth.in' },
  { label: 'Doctor (Dr. Swaminathan)', email: 'doctor@bharathealth.in' },
  { label: 'Pharmacist (QR)', email: 'pharmacy@bharathealth.in' },
  { label: 'Lab Tech', email: 'tech@bharathealth.in' },
  { label: 'Lab Admin', email: 'laboratory@bharathealth.in' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useAppTheme();
  const { login, loginWithGoogle } = useAuthStore();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async () => {
    setErrorMsg('');
    const parsed = LoginFormSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check login fields.');
      return;
    }
    setLoading(true);
    try {
      const res = await login(parsed.data.identifier, parsed.data.password);
      if (res.ok && res.redirectRoute) {
        router.replace(res.redirectRoute as any);
      } else {
        setErrorMsg(res.error || 'Authentication failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setGoogleLoading(true);
    try {
      const res = await loginWithGoogle();
      if (res.ok && res.redirectRoute) {
        router.replace(res.redirectRoute as any);
      } else {
        setErrorMsg(res.error || 'Google Sign-In failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.heroHeader}>
        <VoiceOrbVisual size={72} />
        <Text style={[styles.brand, { color: theme.text }]}>
          Bharat <Text style={{ color: COLORS.medicalTeal }}>HealthConnect</Text>
        </Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>{t('tagline')}</Text>
      </View>

      <Pressable
        onPress={() => router.push('/(emergency)/sos')}
        accessibilityRole="button"
        accessibilityLabel="Emergency SOS 112 and 108 no login required"
        style={styles.sosBanner}
      >
        <Text style={styles.sosBannerText}>RED EMERGENCY SOS · CALL 112 / 108 (NO LOGIN)</Text>
      </Pressable>

      <HealthcareCard>
        <Text style={[styles.cardTitle, { color: theme.text }]}>{t('login')}</Text>
        {!!errorMsg && <Text style={styles.errText}>{errorMsg}</Text>}

        <Text style={[styles.label, { color: theme.textMuted }]}>Email or Registered Phone</Text>
        <TextInput
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="patient@bharathealth.in"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />

        <Text style={[styles.label, { color: theme.textMuted }]}>Password</Text>
        <View style={styles.pwRow}>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPw}
            placeholder="••••••••"
            placeholderTextColor="#94A3B8"
            style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.cardBorder }]}
          />
          <Pressable onPress={() => setShowPw((s) => !s)} accessibilityRole="button" style={styles.showBtn}>
            <Text style={{ color: COLORS.medicalTeal, fontWeight: '700' }}>{showPw ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>

        <View style={{ gap: 10, marginTop: 14 }}>
          <ActionButton label={t('login')} onPress={handleLogin} loading={loading} />
          {isGoogleSignInConfigured() ? (
            <ActionButton
              label="Continue with Google"
              variant="outline"
              onPress={handleGoogleLogin}
              loading={googleLoading}
            />
          ) : (
            <Text style={{ color: theme.textMuted, fontSize: 11, textAlign: 'center' }}>
              Google Sign-In activates once Firebase Android OAuth Web Client ID is configured in mobile env.
            </Text>
          )}
        </View>

        <View style={styles.linksRow}>
          <Pressable onPress={() => router.push('/(auth)/forgot-password')} accessibilityRole="button">
            <Text style={{ color: COLORS.healthcareBlue, fontWeight: '700', fontSize: 13 }}>Forgot Password?</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/(auth)/register')} accessibilityRole="button">
            <Text style={{ color: COLORS.medicalTeal, fontWeight: '700', fontSize: 13 }}>Register Patient / Provider</Text>
          </Pressable>
        </View>
      </HealthcareCard>

      <HealthcareCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontWeight: '800', color: theme.text, fontSize: 13 }}>Sandbox Role Quick-Fill (Synthetic Data Only)</Text>
          <BadgePill label="Demo@1234" />
        </View>
        <Text style={{ color: theme.textMuted, fontSize: 11, marginBottom: 10 }}>
          Operates exclusively against seeded fictional sandbox accounts (`@bharathealth.in`) — zero real PHI. Hospital Admin &amp; Government portals remain Web Only.
        </Text>
        <View style={styles.demoGrid}>
          {MOBILE_V1_DEMO_ROLES.map((d) => (
            <Pressable
              key={d.email}
              onPress={() => {
                setIdentifier(d.email);
                setPassword('Demo@1234');
              }}
              accessibilityRole="button"
              style={[styles.demoChip, { borderColor: theme.cardBorder }]}
            >
              <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>{d.label}</Text>
            </Pressable>
          ))}
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 18, paddingTop: 44 },
  heroHeader: { alignItems: 'center', marginBottom: 14 },
  brand: { fontSize: 24, fontWeight: '900', marginTop: 8 },
  subtitle: { fontSize: 12, marginTop: 2, textAlign: 'center' },
  sosBanner: { backgroundColor: COLORS.emergencyRed, borderRadius: 14, minHeight: 48, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  sosBannerText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12, letterSpacing: 0.4 },
  cardTitle: { fontSize: 18, fontWeight: '800', marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, minHeight: 48 },
  pwRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  showBtn: { paddingHorizontal: 12, paddingVertical: 12, minHeight: 48, justifyContent: 'center' },
  errText: { color: COLORS.emergencyRed, backgroundColor: '#FEE2E2', padding: 10, borderRadius: 10, fontSize: 13, fontWeight: '600', marginBottom: 8 },
  linksRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  demoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoChip: { paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: 10, minHeight: 44, justifyContent: 'center' },
});
