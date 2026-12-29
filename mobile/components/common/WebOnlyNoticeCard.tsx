import React from 'react';
import { Linking, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/stores/useAuthStore';
import { API_ORIGIN } from '@/services/api/client';
import { ActionButton, BadgePill, HealthcareCard, useAppTheme } from '@/components/ui/ThemePrimitives';
import { COLORS } from '@/utils/theme';

export const WebOnlyNoticeCard: React.FC<{ title?: string; description?: string }> = ({
  title = 'Web-Only Command & Enterprise Dashboard',
  description = 'Hospital administration, multi-ward IPD/OT/finance grids, and government command centres are designed for the Bharat HealthConnect web portal.',
}) => {
  const theme = useAppTheme();
  const router = useRouter();
  const { logout } = useAuthStore();

  return (
    <HealthcareCard style={{ borderColor: COLORS.warningAmber }}>
      <BadgePill label="WEB PORTAL RECOMMENDED (v1 MOBILE SCOPE)" color={COLORS.warningAmber} />
      <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginTop: 8 }}>{title}</Text>
      <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4, lineHeight: 18 }}>{description}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <ActionButton label="Open Web Portal" onPress={() => Linking.openURL(API_ORIGIN)} />
        </View>
        <View style={{ flex: 1 }}>
          <ActionButton
            label="Switch Account"
            variant="outline"
            onPress={async () => {
              await logout();
              router.replace('/(auth)/login');
            }}
          />
        </View>
      </View>
    </HealthcareCard>
  );
};
