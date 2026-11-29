import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";
import { formatPrice } from "../../utils/cartPrice";
import { triggerHaptic } from "../../utils/productHelpers";

type Props = {
  totalItems: number;
  totalAmount: number;
  campaignDiscount?: number;
  onPress: () => void;
};

export const FloatingCartBar: React.FC<Props> = ({
  totalItems,
  totalAmount,
  campaignDiscount = 0,
  onPress,
}) => {
  if (totalItems <= 0) return null;

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => {
          triggerHaptic("light");
          onPress();
        }}
        style={[styles.bar, SHADOWS.md]}
      >
        <View style={styles.leftRow}>
          <View style={styles.countCircle}>
            <Text style={styles.countText}>{totalItems}</Text>
          </View>
          <View>
            <Text style={styles.title}>Sepeti Görüntüle</Text>
            {campaignDiscount > 0 ? (
              <Text style={styles.discountSubtitle}>
                {formatPrice(campaignDiscount)} kampanya kazancı
              </Text>
            ) : (
              <Text style={styles.subtitle}>Hızlı teslimat hazır</Text>
            )}
          </View>
        </View>

        <View style={styles.rightRow}>
          <View style={styles.pricePill}>
            <Text style={styles.priceText}>{formatPrice(totalAmount)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.white} />
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: SPACING.md,
    right: SPACING.md,
    bottom: 12,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    paddingVertical: 11,
    paddingHorizontal: SPACING.md,
  },
  leftRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  countCircle: {
    minWidth: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    paddingHorizontal: 6,
  },
  countText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "800",
  },
  title: {
    color: COLORS.white,
    fontSize: 14.5,
    fontWeight: "700",
  },
  subtitle: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 11.5,
    marginTop: 1,
  },
  discountSubtitle: {
    color: "#86EFAC",
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 1,
  },
  rightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pricePill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  priceText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: "800",
  },
});
