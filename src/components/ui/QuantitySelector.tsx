import React from "react";
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, HIT_SLOP, RADIUS } from "../../theme";
import { triggerHaptic } from "../../utils/productHelpers";

type Props = {
  quantity: number;
  onIncrease: () => void;
  onDecrease: () => void;
  maxStock?: number;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
};

export const QuantitySelector: React.FC<Props> = ({
  quantity,
  onIncrease,
  onDecrease,
  maxStock,
  disabled = false,
  size = "md",
  style,
}) => {
  const isMaxReached = maxStock != null && maxStock > 0 && quantity >= maxStock;

  if (quantity <= 0) {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={disabled}
        onPress={() => {
          triggerHaptic("light");
          onIncrease();
        }}
        hitSlop={HIT_SLOP.sm}
        style={[
          styles.addBtn,
          size === "sm" && styles.addBtnSm,
          size === "lg" && styles.addBtnLg,
          disabled && styles.disabledBtn,
          style,
        ]}
      >
        <Ionicons name="add" size={size === "sm" ? 18 : 20} color={COLORS.white} />
      </TouchableOpacity>
    );
  }

  return (
    <View
      style={[
        styles.counterWrap,
        size === "sm" && styles.counterWrapSm,
        size === "lg" && styles.counterWrapLg,
        style,
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => {
          triggerHaptic("light");
          onDecrease();
        }}
        hitSlop={HIT_SLOP.sm}
        style={[styles.stepBtn, size === "sm" && styles.stepBtnSm]}
      >
        <Ionicons
          name={quantity === 1 ? "trash-outline" : "remove"}
          size={size === "sm" ? 15 : 17}
          color={quantity === 1 ? COLORS.campaign : COLORS.primary}
        />
      </TouchableOpacity>

      <Text style={[styles.qtyText, size === "sm" && styles.qtyTextSm, size === "lg" && styles.qtyTextLg]}>
        {quantity}
      </Text>

      <TouchableOpacity
        activeOpacity={0.8}
        disabled={disabled || isMaxReached}
        onPress={() => {
          triggerHaptic("light");
          onIncrease();
        }}
        hitSlop={HIT_SLOP.sm}
        style={[
          styles.stepBtn,
          styles.stepBtnPlus,
          size === "sm" && styles.stepBtnSm,
          (disabled || isMaxReached) && styles.disabledBtn,
        ]}
      >
        <Ionicons name="add" size={size === "sm" ? 15 : 17} color={COLORS.white} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnSm: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.xs,
  },
  addBtnLg: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
  },
  disabledBtn: {
    backgroundColor: COLORS.border,
    opacity: 0.6,
  },
  counterWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.sm,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  counterWrapSm: {
    borderRadius: RADIUS.xs,
    padding: 2,
  },
  counterWrapLg: {
    borderRadius: RADIUS.md,
    padding: 4,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  stepBtnSm: {
    width: 26,
    height: 26,
  },
  stepBtnPlus: {
    backgroundColor: COLORS.primary,
  },
  qtyText: {
    minWidth: 26,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
  },
  qtyTextSm: {
    minWidth: 22,
    fontSize: 13,
  },
  qtyTextLg: {
    minWidth: 32,
    fontSize: 16,
  },
});
