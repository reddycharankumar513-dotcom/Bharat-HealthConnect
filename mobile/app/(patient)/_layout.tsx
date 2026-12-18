import React from 'react';
import { Tabs } from 'expo-router';
import { Home, Calendar, Bot, FileText, User } from 'lucide-react-native';
import { COLORS } from '@/utils/theme';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function PatientTabsLayout() {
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
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }} />
      <Tabs.Screen name="appointments" options={{ title: 'Appointments', tabBarIcon: ({ color, size }) => <Calendar color={color} size={size} /> }} />
      <Tabs.Screen name="assistant-tab" options={{ title: 'AI Assistant', tabBarIcon: ({ color, size }) => <Bot color={color} size={size} /> }} />
      <Tabs.Screen name="records" options={{ title: 'Health Records', tabBarIcon: ({ color, size }) => <FileText color={color} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }} />
      <Tabs.Screen name="services" options={{ href: null, title: 'Connected Services' }} />
    </Tabs>
  );
}
