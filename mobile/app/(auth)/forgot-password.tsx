import React, { useState } from 'react';
import { Text, TextInput, StyleSheet, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { healthcareApi } from '@/services/api/healthcareApi';
import { sendMobileFirebasePasswordReset } from '@/services/firebase/firebaseClient';
import { ActionButton, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    if (!email.includes('@')) {
      Alert.alert('Invalid Email', 'Enter a valid registered email address.');
      return;
    }
    setLoading(true);
    try {
      await sendMobileFirebasePasswordReset(email.trim()).catch(() => false);
      const res: any = await healthcareApi.forgotPassword(email.trim()).catch(() => ({ message: 'Password reset flow initiated.' }));
      Alert.alert('Password Reset Requested', res?.message || 'Check your email for reset instructions.');
      router.back();
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.bg }]}>
      <HealthcareCard>
        <Text style={[styles.title, { color: theme.text }]}>Reset Account Password</Text>
        <Text style={{ color: theme.textMuted, fontSize: 13, marginBottom: 12 }}>
          Sends password reset guidance via Firebase Authentication and backend recovery audit.
        </Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Enter your email"
          placeholderTextColor="#94A3B8"
          style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
        />
        <ActionButton label="Send Reset Link" onPress={handleReset} loading={loading} />
        <Text style={{ marginTop: 12 }} />
        <ActionButton label="Back to Login" variant="outline" onPress={() => router.back()} />
      </HealthcareCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 18, justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, marginBottom: 14 },
});
