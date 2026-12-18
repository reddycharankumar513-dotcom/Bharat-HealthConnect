import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, Text, StyleSheet } from 'react-native';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useOfflineModelsStore } from '@/stores/useOfflineModelsStore';
import { attachConnectivityListener, useSyncStore } from '@/services/sync/syncEngine';
import { ActionButton, VoiceOrbVisual } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';
import '@/locales/i18n';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function AppShell() {
  const { isDark } = useSettingsStore();
  const { isAuthenticated, biometricEnabled, biometricUnlocked, unlockWithBiometrics, logout } = useAuthStore();

  useEffect(() => {
    useSettingsStore.getState().hydrateSettings();
    useAuthStore.getState().hydrateSession();
    useOfflineModelsStore.getState().hydratePacks();
    useSyncStore.getState().refreshQueue();
    const unsubNet = attachConnectivityListener();
    return () => unsubNet();
  }, []);

  if (isAuthenticated && biometricEnabled && !biometricUnlocked) {
    return (
      <View style={[styles.lockScreen, { backgroundColor: COLORS.deepNavy }]}>
        <VoiceOrbVisual active size={120} />
        <Text style={styles.lockTitle}>Bharat HealthConnect Locked</Text>
        <Text style={styles.lockSub}>Authenticate with device biometrics to access protected health records.</Text>
        <View style={styles.lockActions}>
          <ActionButton label="Unlock with Biometrics" onPress={unlockWithBiometrics} />
          <ActionButton label="Sign Out & Wipe Local Cache" variant="outline" onPress={logout} />
        </View>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(patient)" />
        <Stack.Screen name="(doctor)" />
        <Stack.Screen name="(hospital)" />
        <Stack.Screen name="(pharmacy)" />
        <Stack.Screen name="(laboratory)" />
        <Stack.Screen name="(emergency)" />
        <Stack.Screen name="(admin)" />
        <Stack.Screen name="assistant/index" options={{ headerShown: true, title: 'AI Multi-Agent Assistant' }} />
        <Stack.Screen name="medvision/index" options={{ headerShown: true, title: 'MedVision AI Quality Gate' }} />
        <Stack.Screen name="settings/offline-models" options={{ headerShown: true, title: 'Offline AI & Model Manager' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AppShell />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  lockScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  lockTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', marginTop: 12 },
  lockSub: { color: '#94A3B8', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  lockActions: { width: '100%', gap: 12, marginTop: 16 },
});
