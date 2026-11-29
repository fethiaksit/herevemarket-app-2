import React from "react";
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from "react-native";
import { COLORS, RADIUS } from "../../theme";
import { formatPrice } from "../../utils/cartPrice";

type Props = {
  price: number;
  originalPrice?: number;
  size?: "sm" | "md" | "lg";
  showDiscountBadge?: boolean;
  style?: StyleProp<ViewStyle>;
  priceStyle?: StyleProp<TextStyle>;
};

export const PriceText: React.FC<Props> = ({
  price,
  originalPrice,
  size = "md",
  showDiscountBadge = false,
  style,
  priceStyle,
}) => {
  const hasDiscount =
    originalPrice != null && Number(originalPrice) > Number(price) && Number(price) > 0;
  const discountPercent = hasDiscount
    ? Math.round(((Number(originalPrice) - Number(price)) / Number(originalPrice)) * 100)
    : 0;

  return (
    <View style={[styles.container, style]}>
      <View style={styles.priceGroup}>
        <Text
          style={[
            styles.currentPrice,
            size === "sm" && styles.priceSm,
            size === "lg" && styles.priceLg,
            hasDiscount && styles.discountedColor,
            priceStyle,
          ]}
        >
          {formatPrice(price)}
        </Text>
        {hasDiscount ? (
          <Text style={[styles.originalPrice, size === "lg" && styles.originalLg]}>
            {formatPrice(Number(originalPrice))}
          </Text>
        ) : null}
      </View>

      {hasDiscount && showDiscountBadge && discountPercent > 0 ? (
        <View style={styles.discountBadge}>
          <Text style={styles.discountBadgeText}>%{discountPercent}</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
  },
  priceGroup: {
    flexDirection: "column",
  },
  currentPrice: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.primary,
    letterSpacing: -0.3,
  },
  priceSm: {
    fontSize: 14,
  },
  priceLg: {
    fontSize: 22,
  },
  discountedColor: {
    color: COLORS.primary,
  },
  originalPrice: {
    fontSize: 12,
    fontWeight: "500",
    color: COLORS.textMuted,
    textDecorationLine: "line-through",
    marginTop: 1,
  },
  originalLg: {
    fontSize: 14,
  },
  discountBadge: {
    marginLeft: 8,
    backgroundColor: COLORS.campaign,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
  },
  discountBadgeText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: "800",
  },
});
