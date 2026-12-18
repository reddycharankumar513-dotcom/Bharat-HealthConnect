import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { useAuthStore } from '@/stores/useAuthStore';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

const PROVIDER_TYPES = ['Patient', 'Doctor', 'Hospital', 'Pharmacy', 'Diagnostic Lab', 'Supplier', 'Ambulance Service'];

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
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Validation Error', 'Enter full name, valid email, and password (min 8 chars).');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        password,
        city,
        accountType: accountType === 'Patient' ? 'PATIENT' : 'PROVIDER',
        providerCategory: accountType === 'Patient' ? undefined : accountType,
      };
      const res: any = await healthcareApi.register(payload);
      if (res?.pendingVerification) {
        Alert.alert('Provider Verification Submitted', res.message || 'Central Admin approval required before dashboard access.');
        router.replace('/(auth)/login');
      } else if (res?.success && res?.token && res?.user) {
        const dest = await setSessionDirect(res.token, res.user, res.permissions || []);
        router.replace(dest as any);
      } else {
        Alert.alert('Registration', res?.message || 'Unable to register.');
      }
    } catch (err: any) {
      Alert.alert('Registration Error', err?.message || 'Server error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.bg }]}>
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Create HealthConnect Account</Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginBottom: 12 }}>
          Patients activate immediately. Healthcare Providers enter Central Admin verification queue cleanly (privileged roles cannot be self-assigned).
        </Text>

        <View style={styles.chipRow}>
          {PROVIDER_TYPES.map((pt) => (
            <Pressable
              key={pt}
              onPress={() => setAccountType(pt)}
              style={[styles.chip, { borderColor: accountType === pt ? COLORS.medicalTeal : theme.cardBorder, backgroundColor: accountType === pt ? `${COLORS.medicalTeal}1A` : 'transparent' }]}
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
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderRadius: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, marginBottom: 10 },
});
