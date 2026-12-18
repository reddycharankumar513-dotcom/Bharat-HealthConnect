import React from 'react';
import { Tabs } from 'expo-router';
import { LayoutDashboard, Users, ClipboardList, BrainCircuit, User } from 'lucide-react-native';
import { COLORS } from '@/utils/theme';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function DoctorTabsLayout() {
  const theme = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.cardBorder },
        tabBarActiveTintColor: COLORS.medicalTeal,
        tabBarInactiveTintColor: theme.textMuted,
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} /> }} />
      <Tabs.Screen name="patients" options={{ title: 'Patients', tabBarIcon: ({ color, size }) => <Users color={color} size={size} /> }} />
      <Tabs.Screen name="consultations" options={{ title: 'Consultations', tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} /> }} />
      <Tabs.Screen name="ai-tools" options={{ title: 'AI Tools', tabBarIcon: ({ color, size }) => <BrainCircuit color={color} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
