import { Platform, ViewStyle } from "react-native";

export const COLORS = {
  primary: "#14532D",
  primaryDark: "#0F3F22",
  primaryLight: "#DCFCE7",
  primarySoft: "#ECFDF5",
  accent: "#22C55E",
  accentDark: "#16A34A",
  background: "#F5F7F5",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F2",
  text: "#17211B",
  textSecondary: "#64748B",
  textMuted: "#94A3B8",
  campaign: "#DC2626",
  campaignSoft: "#FEF2F2",
  campaignBorder: "#FECACA",
  warning: "#D97706",
  warningSoft: "#FFFBEB",
  success: "#16A34A",
  successSoft: "#F0FDF4",
  border: "#E2E8E4",
  borderLight: "#EDF2EE",
  white: "#FFFFFF",
  black: "#000000",
  overlay: "rgba(15, 23, 18, 0.48)",
} as const;

export const SPACING = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const RADIUS = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const TYPOGRAPHY = {
  h1: {
    fontSize: 24,
    fontWeight: "800" as const,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: COLORS.text,
  },
  h2: {
    fontSize: 20,
    fontWeight: "700" as const,
    lineHeight: 26,
    letterSpacing: -0.3,
    color: COLORS.text,
  },
  h3: {
    fontSize: 17,
    fontWeight: "700" as const,
    lineHeight: 22,
    letterSpacing: -0.2,
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: "600" as const,
    lineHeight: 20,
    color: COLORS.text,
  },
  body: {
    fontSize: 14,
    fontWeight: "400" as const,
    lineHeight: 20,
    color: COLORS.text,
  },
  bodyMedium: {
    fontSize: 14,
    fontWeight: "500" as const,
    lineHeight: 20,
    color: COLORS.text,
  },
  caption: {
    fontSize: 12,
    fontWeight: "500" as const,
    lineHeight: 16,
    color: COLORS.textSecondary,
  },
  badge: {
    fontSize: 11,
    fontWeight: "700" as const,
    lineHeight: 14,
    letterSpacing: 0.2,
  },
};

export const SHADOWS: Record<"xs" | "sm" | "md" | "lg", ViewStyle> = {
  xs: Platform.select({
    ios: {
      shadowColor: "#0F291A",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 3,
    },
    default: {
      elevation: 1,
    },
  }) as ViewStyle,
  sm: Platform.select({
    ios: {
      shadowColor: "#0F291A",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
    },
    default: {
      elevation: 2,
    },
  }) as ViewStyle,
  md: Platform.select({
    ios: {
      shadowColor: "#0F291A",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.09,
      shadowRadius: 14,
    },
    default: {
      elevation: 4,
    },
  }) as ViewStyle,
  lg: Platform.select({
    ios: {
      shadowColor: "#0F291A",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.14,
      shadowRadius: 22,
    },
    default: {
      elevation: 8,
    },
  }) as ViewStyle,
};

export const HIT_SLOP = {
  sm: { top: 8, right: 8, bottom: 8, left: 8 },
  md: { top: 12, right: 12, bottom: 12, left: 12 },
} as const;
