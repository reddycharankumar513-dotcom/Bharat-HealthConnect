import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function EmergencyStackLayout() {
  const theme = useAppTheme();
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: theme.surface }, headerTintColor: theme.text }}>
      <Stack.Screen name="sos" options={{ title: 'Emergency SOS (Public)' }} />
      <Stack.Screen name="ambulance" options={{ title: 'Ambulance Operator Dispatch' }} />
      <Stack.Screen name="control-room" options={{ title: 'Emergency Control Room' }} />
    </Stack>
  );
}
