import React from 'react';
import { Tabs } from 'expo-router';
import { Pill, QrCode, Truck, User } from 'lucide-react-native';
import { COLORS } from '@/utils/theme';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function PharmacyTabsLayout() {
  const theme = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.cardBorder },
        tabBarActiveTintColor: COLORS.emerald,
        tabBarInactiveTintColor: theme.textMuted,
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Rx & Stock', tabBarIcon: ({ color, size }) => <Pill color={color} size={size} /> }} />
      <Tabs.Screen name="scanner" options={{ title: 'QR Scanner', tabBarIcon: ({ color, size }) => <QrCode color={color} size={size} /> }} />
      <Tabs.Screen name="supplier" options={{ title: 'Supplier POs', tabBarIcon: ({ color, size }) => <Truck color={color} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Settings', tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
