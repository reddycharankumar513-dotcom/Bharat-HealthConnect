import React from 'react';
import { Tabs } from 'expo-router';
import { HeartHandshake, Building2, Baby, Radio } from 'lucide-react-native';
import { COLORS } from '@/utils/theme';
import { useAppTheme } from '@/components/ui/ThemePrimitives';

export default function CommunityHealthLayout() {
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
      <Tabs.Screen name="asha" options={{ title: 'ASHA / ANM', tabBarIcon: ({ color, size }) => <HeartHandshake color={color} size={size} /> }} />
      <Tabs.Screen name="phc" options={{ title: 'PHC Desk', tabBarIcon: ({ color, size }) => <Building2 color={color} size={size} /> }} />
      <Tabs.Screen name="maternal-child" options={{ title: 'Mother & Child', tabBarIcon: ({ color, size }) => <Baby color={color} size={size} /> }} />
      <Tabs.Screen name="rural-requests" options={{ title: 'PHC Assist', tabBarIcon: ({ color, size }) => <Radio color={color} size={size} /> }} />
    </Tabs>
  );
}
