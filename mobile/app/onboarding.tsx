import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { SUPPORTED_LANGUAGES } from '@/locales/i18n';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const STEPS = [
  { id: 1, title: 'Choose Preferred Language', desc: 'Select English, Telugu, or Hindi for voice triage & healthcare screens.' },
  { id: 2, title: 'Discover Connected Healthcare', desc: 'Find verified hospitals, specialist doctors, licensed pharmacies & NABL diagnostic labs across India.' },
  { id: 3, title: 'ABHA Locker & HL7 FHIR R4', desc: 'Control doctor record consent with 1 tap and download your encrypted prescriptions & lab reports.' },
  { id: 4, title: 'Grounded Multi-Agent AI', desc: 'WHO/ICMR-cited preliminary guidance, lab unit explanations, and deterministic 112/108 emergency escalation.' },
  { id: 5, title: 'Emergency SOS & Offline Readiness', desc: 'Trigger 1-tap GPS SOS without login, and opt into encrypted local health records.' },
];

const V1_ONBOARDING_LANGUAGES = SUPPORTED_LANGUAGES.filter((l) => ['en-IN', 'te-IN', 'hi-IN'].includes(l.code));

export default function OnboardingScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const {
    language,
    setLanguage,
    manualOffline,
    setManualOffline,
    reducedMotion,
    toggleReducedMotion,
    setOnboardingCompleted,
  } = useSettingsStore();
  const [stepIndex, setStepIndex] = useState(0);
  const current = STEPS[stepIndex];

  const finish = async (goEmergency = false) => {
    await setOnboardingCompleted(true);
    router.replace(goEmergency ? '/(emergency)/sos' : '/(auth)/login');
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.topRow}>
        <Text style={[styles.stepBadge, { color: COLORS.medicalTeal }]}>Step {current.id} of 5</Text>
        <Pressable onPress={() => finish(false)} accessibilityRole="button">
          <Text style={[styles.skipText, { color: theme.textMuted }]}>Skip Tour</Text>
        </Pressable>
      </View>

      <View style={styles.progressTrack}>
        {STEPS.map((s, idx) => (
          <View
            key={s.id}
            style={[styles.progressDot, { backgroundColor: idx <= stepIndex ? COLORS.medicalTeal : theme.cardBorder }]}
          />
        ))}
      </View>

      <HealthcareCard style={{ marginTop: 18 }}>
        <Text style={[styles.title, { color: theme.text, fontSize: 22 * theme.fontScale }]}>{current.title}</Text>
        <Text style={[styles.desc, { color: theme.textMuted, fontSize: 15 * theme.fontScale }]}>{current.desc}</Text>

        {stepIndex === 0 && (
          <View style={styles.langGrid}>
            {V1_ONBOARDING_LANGUAGES.map((lang) => {
              const selected = language === lang.code;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => setLanguage(lang.code)}
                  style={[
                    styles.langCard,
                    {
                      borderColor: selected ? COLORS.medicalTeal : theme.cardBorder,
                      backgroundColor: selected ? `${COLORS.medicalTeal}18` : theme.surface,
                    },
                  ]}
                >
                  <Text style={[styles.langNative, { color: theme.text }]}>{lang.nativeLabel}</Text>
                  <Text style={[styles.langSub, { color: theme.textMuted }]}>{lang.label} ({lang.code})</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {stepIndex === 4 && (
          <View style={{ gap: 14, marginTop: 16 }}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchLabel, { color: theme.text }]}>Offline Mode Readiness</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>Enable local SQLite appointment drafts & bundled WHO/ICMR first-aid.</Text>
              </View>
              <Switch value={manualOffline} onValueChange={setManualOffline} />
            </View>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchLabel, { color: theme.text }]}>Reduced Motion Mode</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>Disable heavy animations and use crisp 2D fallbacks.</Text>
              </View>
              <Switch value={reducedMotion} onValueChange={toggleReducedMotion} />
            </View>
            <ActionButton label="Open Emergency SOS Now" variant="danger" onPress={() => finish(true)} />
          </View>
        )}
      </HealthcareCard>

      <View style={styles.navRow}>
        {stepIndex > 0 ? (
          <View style={{ flex: 1 }}>
            <ActionButton label="Back" variant="outline" onPress={() => setStepIndex((i) => i - 1)} />
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <View style={{ flex: 1 }}>
          {stepIndex < STEPS.length - 1 ? (
            <ActionButton label="Continue" onPress={() => setStepIndex((i) => i + 1)} />
          ) : (
            <ActionButton label="Finish & Sign In" onPress={() => finish(false)} />
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, justifyContent: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepBadge: { fontWeight: '800', fontSize: 13, textTransform: 'uppercase' },
  skipText: { fontWeight: '700', fontSize: 14 },
  progressTrack: { flexDirection: 'row', gap: 6, marginTop: 10 },
  progressDot: { flex: 1, height: 5, borderRadius: 99 },
  title: { fontWeight: '800', marginBottom: 8 },
  desc: { lineHeight: 22 },
  langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  langCard: { width: '48%', borderWidth: 1.5, borderRadius: 14, padding: 12 },
  langNative: { fontSize: 16, fontWeight: '800' },
  langSub: { fontSize: 11, marginTop: 2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchLabel: { fontSize: 14, fontWeight: '700' },
  navRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
});
