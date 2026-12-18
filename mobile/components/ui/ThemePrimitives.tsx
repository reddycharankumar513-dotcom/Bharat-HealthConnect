import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { createTheme, COLORS } from '@/utils/theme';

export function useAppTheme() {
  const { isDark, fontScale, reducedMotion, highContrast } = useSettingsStore();
  return createTheme({ isDark, fontScale, reducedMotion, highContrast });
}

export const HealthcareCard: React.FC<{
  children: React.ReactNode;
  style?: ViewStyle;
}> = ({ children, style }) => {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.cardBorder,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

export const ActionButton: React.FC<{
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'danger' | 'outline' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
}> = ({ label, onPress, variant = 'primary', loading, disabled, icon, accessibilityLabel }) => {
  const theme = useAppTheme();
  const bg =
    variant === 'danger'
      ? COLORS.emergencyRed
      : variant === 'secondary'
      ? COLORS.healthcareBlue
      : variant === 'outline'
      ? 'transparent'
      : COLORS.medicalTeal;
  const txtColor = variant === 'outline' ? theme.primary : '#FFFFFF';

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: bg,
          borderColor: variant === 'outline' ? theme.primary : 'transparent',
          borderWidth: variant === 'outline' ? 1.5 : 0,
          opacity: disabled || loading ? 0.55 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={txtColor} size="small" />
      ) : (
        <View style={styles.btnInner}>
          {icon}
          <Text style={[styles.btnText, { color: txtColor, fontSize: 15 * theme.fontScale }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
};

export const BadgePill: React.FC<{ label: string; color?: string }> = ({ label, color = COLORS.medicalTeal }) => (
  <View style={[styles.pill, { backgroundColor: `${color}1A`, borderColor: `${color}55` }]}>
    <Text style={[styles.pillText, { color }]}>{label}</Text>
  </View>
);

export const OfflineStatusBanner: React.FC<{ pendingCount: number; onSyncPress?: () => void }> = ({ pendingCount, onSyncPress }) => {
  const { manualOffline, networkConnected } = useSettingsStore();
  if (!manualOffline && networkConnected && pendingCount === 0) return null;
  const isOffline = manualOffline || !networkConnected;
  return (
    <View style={[styles.banner, { backgroundColor: isOffline ? '#7C2D12' : '#0F766E' }]}>
      <Text style={styles.bannerText}>
        {isOffline
          ? `Offline Mode (${pendingCount} queued) — Emergency 112/108 remains active`
          : `${pendingCount} offline item(s) queued — tap to sync`}
      </Text>
      {!isOffline && onSyncPress && (
        <Pressable onPress={onSyncPress} accessibilityRole="button" style={styles.syncChip}>
          <Text style={styles.syncChipText}>Sync Now</Text>
        </Pressable>
      )}
    </View>
  );
};

/**
 * Lightweight 2D/3D-inspired AI Voice & ECG Pulse visual with automatic static 2D fallback under reducedMotion.
 */
export const VoiceOrbVisual: React.FC<{ active?: boolean; size?: number }> = ({ active = false, size = 112 }) => {
  const { reducedMotion } = useSettingsStore();
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityLabel="Bharat HealthConnect AI Voice Indicator">
        <Circle cx="60" cy="60" r="54" stroke={active ? COLORS.cyan : COLORS.medicalTeal} strokeWidth={active && !reducedMotion ? 3.5 : 2} strokeOpacity={0.35} fill={COLORS.deepNavy} />
        <Circle cx="60" cy="60" r="38" stroke={COLORS.emerald} strokeWidth={2.5} strokeOpacity={0.8} fill="#0B2942" />
        <Path
          d="M24 60 L44 60 L51 42 L59 78 L67 48 L74 60 L96 60"
          stroke={active ? COLORS.cyan : '#FFFFFF'}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#071A2B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  btn: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnText: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  banner: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  syncChip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  syncChipText: {
    color: '#0F766E',
    fontSize: 11,
    fontWeight: '800',
  },
});
