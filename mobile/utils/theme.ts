export const COLORS = {
  deepNavy: '#071A2B',
  healthcareBlue: '#2563EB',
  medicalTeal: '#0D9488',
  cyan: '#22D3EE',
  emerald: '#10B981',
  background: '#F4F8FC',
  emergencyRed: '#DC2626',
  warningAmber: '#D97706',
  surfaceLight: '#FFFFFF',
  surfaceDark: '#0F2438',
  backgroundDark: '#040F1A',
  borderLight: '#E2E8F0',
  borderDark: '#1E3A54',
  textPrimaryLight: '#0F172A',
  textSecondaryLight: '#475569',
  textPrimaryDark: '#F8FAFC',
  textSecondaryDark: '#94A3B8',
} as const;

export interface AppTheme {
  isDark: boolean;
  fontScale: number;
  reducedMotion: boolean;
  highContrast: boolean;
  bg: string;
  surface: string;
  cardBorder: string;
  text: string;
  textMuted: string;
  primary: string;
  accent: string;
  danger: string;
  warning: string;
  success: string;
}

export function createTheme(opts: {
  isDark: boolean;
  fontScale: number;
  reducedMotion: boolean;
  highContrast: boolean;
}): AppTheme {
  const { isDark, fontScale, reducedMotion, highContrast } = opts;
  return {
    isDark,
    fontScale,
    reducedMotion,
    highContrast,
    bg: isDark ? COLORS.backgroundDark : COLORS.background,
    surface: isDark ? (highContrast ? '#071A2B' : COLORS.surfaceDark) : COLORS.surfaceLight,
    cardBorder: isDark ? (highContrast ? '#38BDF8' : COLORS.borderDark) : (highContrast ? '#0F172A' : COLORS.borderLight),
    text: isDark ? COLORS.textPrimaryDark : COLORS.textPrimaryLight,
    textMuted: isDark ? (highContrast ? '#CBD5E1' : COLORS.textSecondaryDark) : (highContrast ? '#1E293B' : COLORS.textSecondaryLight),
    primary: COLORS.medicalTeal,
    accent: COLORS.healthcareBlue,
    danger: COLORS.emergencyRed,
    warning: COLORS.warningAmber,
    success: COLORS.emerald,
  };
}
