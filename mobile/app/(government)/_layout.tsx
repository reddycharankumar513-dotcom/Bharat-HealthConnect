import React from 'react';
import { Tabs } from 'expo-router';
import { Landmark, MapPin, ShieldAlert, MessageSquareWarning } from 'lucide-react-native';
import { COLORS } from '@/utils/theme';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function GovernmentTabsLayout() {
  const theme = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.cardBorder },
        tabBarActiveTintColor: COLORS.healthcareBlue,
        tabBarInactiveTintColor: theme.textMuted,
      }}
    >
      <Tabs.Screen name="overview" options={{ title: 'Overview', tabBarIcon: ({ color, size }) => <Landmark color={color} size={size} /> }} />
      <Tabs.Screen name="map" options={{ title: 'GIS Map', tabBarIcon: ({ color, size }) => <MapPin color={color} size={size} /> }} />
      <Tabs.Screen name="alerts" options={{ title: 'Surveillance', tabBarIcon: ({ color, size }) => <ShieldAlert color={color} size={size} /> }} />
      <Tabs.Screen name="grievances" options={{ title: 'Grievances', tabBarIcon: ({ color, size }) => <MessageSquareWarning color={color} size={size} /> }} />
    </Tabs>
  );
}
