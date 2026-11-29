import React from "react";
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";
import { triggerHaptic } from "../../utils/productHelpers";

export type ButtonVariant = "primary" | "accent" | "secondary" | "outline" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

type Props = {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

export const Button: React.FC<Props> = ({
  title,
  onPress,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  icon,
  rightIcon,
  fullWidth = true,
  style,
}) => {
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    triggerHaptic("light");
    onPress();
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={handlePress}
      disabled={isDisabled}
      style={[
        styles.base,
        sizeStyles[size],
        variantStyles[variant],
        fullWidth && styles.fullWidth,
        variant === "primary" && !isDisabled ? SHADOWS.sm : undefined,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === "outline" || variant === "secondary" || variant === "ghost" ? COLORS.primary : COLORS.white}
        />
      ) : (
        <View style={styles.contentRow}>
          {icon ? (
            <Ionicons
              name={icon}
              size={size === "sm" ? 16 : 18}
              color={textColors[variant]}
              style={{ marginRight: SPACING.xs }}
            />
          ) : null}
          <Text style={[styles.text, textSizes[size], { color: textColors[variant] }]}>{title}</Text>
          {rightIcon ? (
            <Ionicons
              name={rightIcon}
              size={size === "sm" ? 16 : 18}
              color={textColors[variant]}
              style={{ marginLeft: SPACING.xs }}
            />
          ) : null}
        </View>
      )}
    </TouchableOpacity>
  );
};

const variantStyles: Record<ButtonVariant, ViewStyle> = {
  primary: {
    backgroundColor: COLORS.primary,
  },
  accent: {
    backgroundColor: COLORS.accent,
  },
  secondary: {
    backgroundColor: COLORS.primaryLight,
  },
  outline: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  danger: {
    backgroundColor: COLORS.campaignSoft,
    borderWidth: 1,
    borderColor: COLORS.campaignBorder,
  },
  ghost: {
    backgroundColor: "transparent",
  },
};

const textColors: Record<ButtonVariant, string> = {
  primary: COLORS.white,
  accent: COLORS.white,
  secondary: COLORS.primary,
  outline: COLORS.text,
  danger: COLORS.campaign,
  ghost: COLORS.primary,
};

const sizeStyles: Record<ButtonSize, ViewStyle> = {
  sm: {
    minHeight: 38,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  md: {
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
  },
  lg: {
    minHeight: 54,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
  },
};

const textSizes = {
  sm: { fontSize: 13 },
  md: { fontSize: 15 },
  lg: { fontSize: 16 },
};

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  fullWidth: {
    width: "100%",
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  disabled: {
    opacity: 0.52,
  },
});
