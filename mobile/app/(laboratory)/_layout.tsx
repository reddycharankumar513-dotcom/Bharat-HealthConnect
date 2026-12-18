import React from 'react';
import { Tabs } from 'expo-router';
import { FlaskConical, TestTubes, User } from 'lucide-react-native';
import { COLORS } from '@/utils/theme';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function LaboratoryTabsLayout() {
  const theme = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.cardBorder },
        tabBarActiveTintColor: COLORS.warningAmber,
        tabBarInactiveTintColor: theme.textMuted,
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Bookings & Reports', tabBarIcon: ({ color, size }) => <FlaskConical color={color} size={size} /> }} />
      <Tabs.Screen name="bench" options={{ title: 'Technician Bench', tabBarIcon: ({ color, size }) => <TestTubes color={color} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Settings', tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
