import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { COLORS, HIT_SLOP, RADIUS, SPACING } from "../../theme";

type Props = {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  variant?: "light" | "primary";
};

export const ScreenHeader: React.FC<Props> = ({
  title,
  subtitle,
  showBack = false,
  onBack,
  rightAction,
  variant = "light",
}) => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const isPrimary = variant === "primary";

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  return (
    <View
      style={[
        styles.container,
        isPrimary ? styles.containerPrimary : styles.containerLight,
        { paddingTop: Math.max(insets.top, 10) + 6 },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.leftArea}>
          {showBack ? (
            <TouchableOpacity
              onPress={handleBack}
              hitSlop={HIT_SLOP.sm}
              style={[styles.backBtn, isPrimary && styles.backBtnPrimary]}
            >
              <Ionicons
                name="chevron-back"
                size={21}
                color={isPrimary ? COLORS.white : COLORS.text}
              />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.titleWrap}>
          <Text
            style={[styles.title, isPrimary && styles.titlePrimary]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitle, isPrimary && styles.subtitlePrimary]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.rightArea}>{rightAction}</View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.md,
    paddingBottom: 12,
  },
  containerLight: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  containerPrimary: {
    backgroundColor: COLORS.primary,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
  },
  leftArea: {
    minWidth: 44,
    alignItems: "flex-start",
  },
  rightArea: {
    minWidth: 44,
    alignItems: "flex-end",
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  backBtnPrimary: {
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  titleWrap: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: SPACING.xs,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.text,
    letterSpacing: -0.2,
  },
  titlePrimary: {
    color: COLORS.white,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  subtitlePrimary: {
    color: "rgba(255,255,255,0.8)",
  },
});
