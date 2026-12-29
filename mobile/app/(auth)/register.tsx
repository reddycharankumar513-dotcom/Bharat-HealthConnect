import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Pressable, Switch, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { z } from 'zod';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const PROVIDER_TYPES = ['Patient', 'Doctor', 'Pharmacy', 'Diagnostic Lab'];

const RegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter full name (min 2 characters).'),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().optional(),
  city: z.string().trim().min(2, 'Enter city.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  dpdpConsent: z.literal(true, {
    errorMap: () => ({ message: 'Please accept the India DPDP Act privacy & health-data notice before creating an account.' }),
  }),
});

export default function RegisterScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { setSessionDirect } = useAuthStore();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState('Patient');
  const [city, setCity] = useState('Hyderabad');
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    setErrorMsg('');
    const parsed = RegisterSchema.safeParse({ fullName, email, phone, city, password, dpdpConsent });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check registration fields.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        fullName: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone || undefined,
        password: parsed.data.password,
        city: parsed.data.city,
        accountType: accountType === 'Patient' ? 'PATIENT' : 'PROVIDER',
        providerCategory: accountType === 'Patient' ? undefined : accountType,
      };
      const res: any = await healthcareApi.register(payload);
      if (res?.pendingVerification) {
        Alert.alert(
          'Provider Verification Submitted',
          res.message || 'Central Admin approval required before clinical dashboard access.'
        );
        router.replace('/(auth)/login');
      } else if (res?.success && res?.token && res?.user) {
        const dest = await setSessionDirect(res.token, res.user, res.permissions || []);
        router.replace(dest as any);
      } else {
        setErrorMsg(res?.message || 'Unable to register.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Server error during registration.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.bg }]}>
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Create HealthConnect Account</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 12 }}>
          Patients activate immediately. Healthcare Providers enter Central Admin verification queue (privileged roles cannot be self-assigned).
        </Text>

        {!!errorMsg && <Text style={styles.errText}>{errorMsg}</Text>}

        <View style={styles.chipRow}>
          {PROVIDER_TYPES.map((pt) => (
            <Pressable
              key={pt}
              onPress={() => setAccountType(pt)}
              accessibilityRole="button"
              style={[
                styles.chip,
                {
                  borderColor: accountType === pt ? COLORS.medicalTeal : theme.cardBorder,
                  backgroundColor: accountType === pt ? `${COLORS.medicalTeal}1A` : 'transparent',
                },
              ]}
            >
              <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>{pt}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput value={fullName} onChangeText={setFullName} placeholder="Full Name" placeholderTextColor="#94A3B8" style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]} />
        <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Email Address" placeholderTextColor="#94A3B8" style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]} />
        <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone (+91...)" placeholderTextColor="#94A3B8" style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]} />
        <TextInput value={city} onChangeText={setCity} placeholder="City" placeholderTextColor="#94A3B8" style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]} />
        <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="Password (min 8 chars)" placeholderTextColor="#94A3B8" style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]} />

        <View style={styles.consentRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>
              India DPDP Act Explicit Consent (Required)
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
              I consent to Bharat HealthConnect storing my synthetic/account profile for appointment booking &amp; clinical records. Consent can be withdrawn anytime.
            </Text>
          </View>
          <Switch value={dpdpConsent} onValueChange={setDpdpConsent} />
        </View>

        <View style={{ gap: 10, marginTop: 10 }}>
          <ActionButton label="Submit Registration" onPress={handleRegister} loading={loading} />
          <ActionButton label="Back to Sign In" variant="outline" onPress={() => router.back()} />
        </View>
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 18, paddingTop: 48 },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 10, minHeight: 44, justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, marginBottom: 10, minHeight: 48 },
  errText: { color: COLORS.emergencyRed, backgroundColor: '#FEE2E2', padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '600', marginBottom: 10 },
  consentRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 8 },
});
