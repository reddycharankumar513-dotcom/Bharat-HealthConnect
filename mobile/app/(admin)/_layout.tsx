import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function AdminStackLayout() {
  const theme = useAppTheme();
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: theme.surface }, headerTintColor: theme.text }}>
      <Stack.Screen name="dashboard" options={{ title: 'Super Admin & Control' }} />
      <Stack.Screen name="analytics" options={{ title: 'Predictive & Trained ML Hub' }} />
      <Stack.Screen name="support" options={{ title: 'Support & Grievances' }} />
    </Stack>
  );
}
