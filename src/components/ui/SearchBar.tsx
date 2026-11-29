import React, { useRef } from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, HIT_SLOP, RADIUS, SHADOWS, SPACING } from "../../theme";

type Props = {
  value?: string;
  onChangeText?: (text: string) => void;
  onSubmit?: () => void;
  onPress?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
  variant?: "light" | "elevated";
  style?: StyleProp<ViewStyle>;
};

export const SearchBar: React.FC<Props> = ({
  value = "",
  onChangeText,
  onSubmit,
  onPress,
  placeholder = "Ürün, kategori veya marka ara...",
  autoFocus = false,
  readOnly = false,
  variant = "elevated",
  style,
}) => {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  if (readOnly || onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        style={[styles.container, variant === "elevated" && SHADOWS.xs, style]}
      >
        <View style={styles.searchIconBadge}>
          <Ionicons name="search" size={18} color={COLORS.primary} />
        </View>
        <Text style={styles.placeholderText} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <View style={styles.filterBadge}>
          <Ionicons name="options-outline" size={16} color={COLORS.primary} />
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={() => inputRef.current?.focus()}
      style={[styles.container, variant === "elevated" && SHADOWS.xs, style]}
    >
      <View style={styles.searchIconBadge}>
        <Ionicons name="search" size={18} color={COLORS.primary} />
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={COLORS.textMuted}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={styles.input}
      />
      {value.trim().length > 0 ? (
        <TouchableOpacity
          onPress={() => {
            onChangeText?.("");
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          hitSlop={HIT_SLOP.sm}
          style={styles.clearButton}
        >
          <Ionicons name="close-circle" size={19} color={COLORS.textSecondary} />
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    height: 48,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchIconBadge: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: SPACING.xs,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.text,
    paddingVertical: 0,
  },
  placeholderText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  filterBadge: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: SPACING.xs,
  },
  clearButton: {
    paddingLeft: SPACING.xs,
  },
});
