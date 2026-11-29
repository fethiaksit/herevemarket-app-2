import React, { useState } from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, HIT_SLOP, RADIUS, SPACING } from "../../theme";

type Props = TextInputProps & {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  isPassword?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

export const Input: React.FC<Props> = ({
  label,
  error,
  helperText,
  leftIcon,
  isPassword = false,
  containerStyle,
  style,
  editable = true,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const [secureVisible, setSecureVisible] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.inputWrapper,
          focused && styles.inputWrapperFocused,
          Boolean(error) && styles.inputWrapperError,
          !editable && styles.inputWrapperDisabled,
        ]}
      >
        {leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={19}
            color={error ? COLORS.campaign : focused ? COLORS.primary : COLORS.textSecondary}
            style={styles.leftIcon}
          />
        ) : null}
        <TextInput
          {...rest}
          editable={editable}
          secureTextEntry={isPassword && !secureVisible}
          placeholderTextColor={COLORS.textMuted}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[styles.input, rest.multiline && styles.multilineInput, style]}
        />
        {isPassword ? (
          <TouchableOpacity
            onPress={() => setSecureVisible((v) => !v)}
            hitSlop={HIT_SLOP.sm}
            style={styles.eyeButton}
          >
            <Ionicons
              name={secureVisible ? "eye-off-outline" : "eye-outline"}
              size={20}
              color={COLORS.textSecondary}
            />
          </TouchableOpacity>
        ) : null}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {!error && helperText ? <Text style={styles.helperText}>{helperText}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.md,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    backgroundColor: COLORS.surface,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
  },
  inputWrapperFocused: {
    borderColor: COLORS.primary,
    backgroundColor: "#FAFCFA",
  },
  inputWrapperError: {
    borderColor: COLORS.campaign,
    backgroundColor: COLORS.campaignSoft,
  },
  inputWrapperDisabled: {
    backgroundColor: COLORS.surfaceMuted,
  },
  leftIcon: {
    marginRight: SPACING.xs,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.text,
    paddingVertical: 12,
  },
  multilineInput: {
    minHeight: 84,
    textAlignVertical: "top",
  },
  eyeButton: {
    paddingLeft: SPACING.xs,
    paddingVertical: 6,
  },
  errorText: {
    fontSize: 12,
    fontWeight: "500",
    color: COLORS.campaign,
    marginTop: 5,
  },
  helperText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 5,
  },
});
