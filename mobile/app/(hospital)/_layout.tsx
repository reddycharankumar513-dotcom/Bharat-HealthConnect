import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function HospitalStackLayout() {
  const theme = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
      }}
    >
      <Stack.Screen name="dashboard" options={{ title: 'Hospital Administration' }} />
      <Stack.Screen name="reception" options={{ title: 'Reception & OPD Desk' }} />
      <Stack.Screen name="nursing" options={{ title: 'Nursing Station' }} />
      <Stack.Screen name="ipd-beds" options={{ title: 'IPD, Bed & ICU Grid' }} />
      <Stack.Screen name="ot" options={{ title: 'Operation Theatre Console' }} />
      <Stack.Screen name="hr" options={{ title: 'HR & Staff Roster' }} />
      <Stack.Screen name="blood-bank" options={{ title: 'Blood Bank Management' }} />
      <Stack.Screen name="insurance" options={{ title: 'Insurance & PM-JAY Desk' }} />
      <Stack.Screen name="telemedicine" options={{ title: 'Telemedicine Visits' }} />
      <Stack.Screen name="finance" options={{ title: 'Offline Billing & Finance' }} />
      <Stack.Screen name="maintenance" options={{ title: 'Maintenance & Housekeeping' }} />
    </Stack>
  );
}
