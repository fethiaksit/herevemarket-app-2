import React, { memo } from "react";
import {
  Image,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFavorites } from "../../context/FavoritesContext";
import { ProductDto } from "../../services/api/products";
import { useCartStore } from "../../store/CartStore";
import { COLORS, HIT_SLOP, RADIUS, SHADOWS, SPACING } from "../../theme";
import { buildImageUrl } from "../../utils/buildImageUrl";
import { extractUnitFromName, getProductPricingMeta, triggerHaptic } from "../../utils/productHelpers";
import { PriceText } from "../ui/PriceText";
import { QuantitySelector } from "../ui/QuantitySelector";

const fallbackLogo = require("../../../assets/newlogo1.png");

type Props = {
  product: ProductDto;
  onPress?: (product: ProductDto) => void;
  onAuthRequired?: () => void;
  width?: number | "48%" | "100%";
  style?: StyleProp<ViewStyle>;
};

export const ProductCard: React.FC<Props> = memo(
  ({ product, onPress, onAuthRequired, width = "48%", style }) => {
    const { getQuantity, addProduct, decrease } = useCartStore();
    const { isFavorite, toggleFavorite } = useFavorites();

    const quantity = getQuantity(product.id);
    const fav = isFavorite(product.id);
    const isOutOfStock = !product.inStock || product.stock <= 0;

    const { originalPrice, effectivePrice, hasPriceDiscount, discountPercent, isCampaignProduct } =
      getProductPricingMeta(product);

    const unitLabel = extractUnitFromName(product.name);
    const resolvedImage = product.imagePath
      ? buildImageUrl(product.imagePath)
      : product.image || product.imageUrl || "";

    const handleFavoritePress = () => {
      triggerHaptic("light");
      toggleFavorite(product, onAuthRequired);
    };

    return (
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => onPress?.(product)}
        disabled={!onPress}
        style={[
          styles.card,
          SHADOWS.xs,
          { width },
          quantity > 0 && styles.cardInCart,
          isOutOfStock && styles.cardOutOfStock,
          style,
        ]}
      >
        {/* Top Image Box */}
        <View style={styles.imageContainer}>
          {resolvedImage ? (
            <Image source={{ uri: resolvedImage }} style={styles.image} resizeMode="contain" />
          ) : (
            <View style={styles.placeholderBox}>
              <Image source={fallbackLogo} style={styles.placeholderLogo} resizeMode="contain" />
            </View>
          )}

          {/* Discount or Campaign Badge */}
          {hasPriceDiscount && discountPercent > 0 ? (
            <View style={styles.discountBadge}>
              <Text style={styles.discountBadgeText}>%{discountPercent} İndirim</Text>
            </View>
          ) : isCampaignProduct ? (
            <View style={[styles.discountBadge, styles.campaignTagBadge]}>
              <Text style={styles.discountBadgeText}>Kampanya</Text>
            </View>
          ) : null}

          {/* Favorite Heart Button */}
          <TouchableOpacity
            onPress={handleFavoritePress}
            hitSlop={HIT_SLOP.sm}
            style={styles.favoriteBtn}
          >
            <Ionicons
              name={fav ? "heart" : "heart-outline"}
              size={18}
              color={fav ? COLORS.campaign : COLORS.textSecondary}
            />
          </TouchableOpacity>

          {/* Out of Stock Overlay */}
          {isOutOfStock ? (
            <View style={styles.outOfStockOverlay}>
              <View style={styles.outOfStockPill}>
                <Text style={styles.outOfStockText}>Stokta Yok</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Product Info */}
        <View style={styles.infoSection}>
          <View style={styles.metaRow}>
            {product.brand ? (
              <Text style={styles.brandText} numberOfLines={1}>
                {product.brand}
              </Text>
            ) : (
              <Text style={styles.brandText} numberOfLines={1}>
                {product.category?.[0] ?? "Market"}
              </Text>
            )}
            {unitLabel ? (
              <View style={styles.unitPill}>
                <Text style={styles.unitText}>{unitLabel}</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.productTitle} numberOfLines={2}>
            {product.name}
          </Text>

          <View style={styles.bottomRow}>
            <PriceText
              price={effectivePrice}
              originalPrice={hasPriceDiscount ? originalPrice : undefined}
              size="md"
            />

            {isOutOfStock ? (
              <View style={styles.soldOutIconWrap}>
                <Ionicons name="ban-outline" size={16} color={COLORS.textMuted} />
              </View>
            ) : (
              <QuantitySelector
                quantity={quantity}
                maxStock={product.stock}
                size="sm"
                onIncrease={() => addProduct(product)}
                onDecrease={() => decrease(product.id)}
              />
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  }
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
    height: 258,
    justifyContent: "space-between",
  },
  cardInCart: {
    borderColor: COLORS.accent,
    borderWidth: 1.5,
  },
  cardOutOfStock: {
    opacity: 0.72,
  },
  imageContainer: {
    width: "100%",
    height: 118,
    backgroundColor: "#F9FBF9",
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    overflow: "hidden",
    padding: 8,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  placeholderBox: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.xs,
  },
  placeholderLogo: {
    width: "62%",
    height: 44,
    opacity: 0.85,
  },
  discountBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    backgroundColor: COLORS.campaign,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  campaignTagBadge: {
    backgroundColor: COLORS.primary,
  },
  discountBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  favoriteBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  outOfStockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  outOfStockPill: {
    backgroundColor: COLORS.text,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  outOfStockText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: "700",
  },
  infoSection: {
    flex: 1,
    justifyContent: "space-between",
    paddingTop: 8,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandText: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.3,
    flex: 1,
    marginRight: 4,
  },
  unitPill: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  unitText: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.primary,
  },
  productTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.text,
    lineHeight: 18,
    minHeight: 36,
    marginTop: 2,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: 4,
  },
  soldOutIconWrap: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
});
