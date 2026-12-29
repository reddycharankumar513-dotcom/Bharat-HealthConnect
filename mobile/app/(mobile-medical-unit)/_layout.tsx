import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function MobileMedicalUnitLayout() {
  const theme = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
      }}
    >
      <Stack.Screen name="dashboard" options={{ title: 'Mobile Medical Units & Camps' }} />
    </Stack>
  );
}
