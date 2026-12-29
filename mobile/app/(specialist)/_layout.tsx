import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function SpecialistLayout() {
  const theme = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Remote Specialist Tele-Consults' }} />
    </Stack>
  );
}
