import React, { useMemo } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ProductCard } from "../components/product/ProductCard";
import { ProductImage } from "../components/product/ProductImage";
import { Button } from "../components/ui/Button";
import { PriceText } from "../components/ui/PriceText";
import { QuantitySelector } from "../components/ui/QuantitySelector";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { useFavorites } from "../context/FavoritesContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import { ProductDto } from "../services/api/products";
import { useCartStore } from "../store/CartStore";
import { useCatalog } from "../store/CatalogStore";
import { COLORS, HIT_SLOP, RADIUS, SHADOWS, SPACING } from "../theme";
import { buildImageUrl } from "../utils/buildImageUrl";
import { formatPrice } from "../utils/cartPrice";
import { extractUnitFromName, getProductPricingMeta } from "../utils/productHelpers";

const fallbackLogo = require("../../assets/newlogo1.png");

type Props = NativeStackScreenProps<MainStackParamList, typeof ROUTES.PRODUCT_DETAIL>;

export const ProductDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { product } = route.params;
  const { products, setActiveTab } = useCatalog();
  const { getQuantity, addProduct, decrease, totalItems } = useCartStore();
  const { isFavorite, toggleFavorite } = useFavorites();

  const quantity = getQuantity(product.id);
  const fav = isFavorite(product.id);
  const isOutOfStock = !product.inStock || product.stock <= 0;

  const { originalPrice, effectivePrice, hasPriceDiscount, discountPercent, discountAmount, isCampaignProduct } =
    getProductPricingMeta(product);
  const unitLabel = extractUnitFromName(product.name);
  const resolvedImage = product.imagePath
    ? buildImageUrl(product.imagePath)
    : product.image || product.imageUrl || "";

  const relatedProducts = useMemo(() => {
    const primaryCat = product.category?.[0];
    const pool = products.filter((p) => p.id !== product.id && p.inStock && p.stock > 0);
    if (!primaryCat) return pool.slice(0, 6);
    const sameCat = pool.filter((p) => (p.category || []).includes(primaryCat));
    const others = pool.filter((p) => !(p.category || []).includes(primaryCat));
    return [...sameCat, ...others].slice(0, 6);
  }, [product, products]);

  const handleGoHome = () => {
    setActiveTab("home");
    navigation.navigate(ROUTES.HOME);
  };

  const handleGoToCart = () => {
    setActiveTab("cart");
    navigation.navigate(ROUTES.HOME);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={product.brand || "Ürün Detayı"}
        showBack
        variant="light"
        rightAction={
          <View style={styles.headerRightRow}>
            <TouchableOpacity
              onPress={handleGoHome}
              hitSlop={HIT_SLOP.sm}
              style={styles.headerActionBtn}
            >
              <Ionicons name="home-outline" size={19} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                toggleFavorite(product, () => navigation.navigate(ROUTES.LOGIN))
              }
              hitSlop={HIT_SLOP.sm}
              style={styles.headerActionBtn}
            >
              <Ionicons
                name={fav ? "heart" : "heart-outline"}
                size={20}
                color={fav ? COLORS.campaign : COLORS.text}
              />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Hero Image Showcase */}
        <View style={styles.heroImageCard}>
          <ProductImage
            imagePath={product.imagePath}
            imageUrl={product.image || product.imageUrl}
            productId={product.id}
            barcode={product.barcode}
            productName={product.name}
            variant="detail"
          />

          {hasPriceDiscount && discountPercent > 0 ? (
            <View style={styles.discountBannerPill}>
              <Ionicons name="pricetag" size={13} color={COLORS.white} />
              <Text style={styles.discountBannerText}>%{discountPercent} İndirim</Text>
            </View>
          ) : isCampaignProduct ? (
            <View style={[styles.discountBannerPill, { backgroundColor: COLORS.primary }]}>
              <Text style={styles.discountBannerText}>Kampanyalı Ürün</Text>
            </View>
          ) : null}
        </View>

        {/* Main Product Info Card */}
        <View style={[styles.infoCard, SHADOWS.xs]}>
          <View style={styles.tagRow}>
            {product.brand ? (
              <View style={styles.brandChip}>
                <Text style={styles.brandChipText}>{product.brand}</Text>
              </View>
            ) : null}
            {(product.category || []).map((cat) => (
              <View key={cat} style={styles.categoryChip}>
                <Text style={styles.categoryChipText}>{cat}</Text>
              </View>
            ))}
            {unitLabel ? (
              <View style={styles.unitChip}>
                <Text style={styles.unitChipText}>{unitLabel}</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.productName}>{product.name}</Text>

          <View style={styles.priceBox}>
            <PriceText
              price={effectivePrice}
              originalPrice={hasPriceDiscount ? originalPrice : undefined}
              size="lg"
              showDiscountBadge
            />
            <View
              style={[
                styles.stockPill,
                isOutOfStock ? styles.stockPillOut : styles.stockPillIn,
              ]}
            >
              <View
                style={[
                  styles.stockDot,
                  { backgroundColor: isOutOfStock ? COLORS.campaign : COLORS.accent },
                ]}
              />
              <Text
                style={[
                  styles.stockPillText,
                  { color: isOutOfStock ? COLORS.campaign : COLORS.primary },
                ]}
              >
                {isOutOfStock ? "Stokta Yok" : `Stokta (${product.stock} adet)`}
              </Text>
            </View>
          </View>

          {hasPriceDiscount && discountAmount > 0 ? (
            <View style={styles.campaignCallout}>
              <Ionicons name="sparkles" size={16} color={COLORS.campaign} />
              <Text style={styles.campaignCalloutText}>
                Bu üründe birim başına{" "}
                <Text style={{ fontWeight: "800" }}>{formatPrice(discountAmount)}</Text> kampanya
                avantajı uygulanmaktadır.
              </Text>
            </View>
          ) : null}

          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>Ürün Bilgileri</Text>
          <Text style={styles.descriptionText}>
            {product.description && product.description.trim().length > 0
              ? product.description
              : `${product.name}, Her Eve Market güvencesiyle taze ve hijyenik koşullarda adresinize teslim edilir.`}
          </Text>

          {product.barcode ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Barkod</Text>
              <Text style={styles.metaValue}>{product.barcode}</Text>
            </View>
          ) : null}
        </View>

        {/* Related Products */}
        {relatedProducts.length > 0 ? (
          <View style={styles.relatedSection}>
            <Text style={styles.relatedHeading}>Benzer Ürünler</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.relatedScroll}
            >
              {relatedProducts.map((rel) => (
                <ProductCard
                  key={rel.id}
                  product={rel}
                  width={166}
                  onPress={(nextProduct: ProductDto) =>
                    navigation.replace(ROUTES.PRODUCT_DETAIL, { product: nextProduct })
                  }
                  onAuthRequired={() => navigation.navigate(ROUTES.LOGIN)}
                  style={{ marginRight: 12 }}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky Bottom Add-to-Cart Footer */}
      <View
        style={[
          styles.stickyFooter,
          SHADOWS.lg,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        {quantity <= 0 ? (
          <View style={styles.footerSingleRow}>
            <View style={styles.footerPriceCol}>
              <Text style={styles.footerPriceLabel}>Birim Fiyat</Text>
              <Text style={styles.footerPriceVal}>{formatPrice(effectivePrice)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title={isOutOfStock ? "Stokta Yok" : "Sepete Ekle"}
                icon={isOutOfStock ? "ban-outline" : "bag-add-outline"}
                disabled={isOutOfStock}
                onPress={() => addProduct(product)}
                size="lg"
              />
            </View>
          </View>
        ) : (
          <View style={styles.footerActiveRow}>
            <QuantitySelector
              quantity={quantity}
              maxStock={product.stock}
              size="lg"
              onIncrease={() => addProduct(product)}
              onDecrease={() => decrease(product.id)}
            />
            <View style={{ flex: 1 }}>
              <Button
                title={`Sepete Git (${totalItems}) • ${formatPrice(effectivePrice * quantity)}`}
                rightIcon="arrow-forward"
                onPress={handleGoToCart}
                size="lg"
              />
            </View>
          </View>
        )}
      </View>
    </View>
  );
};

export default ProductDetailScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerRightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerActionBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    paddingBottom: 120,
  },
  heroImageCard: {
    backgroundColor: COLORS.surface,
    height: 256,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
    position: "relative",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  heroImage: {
    width: "82%",
    height: "82%",
  },
  placeholderWrap: {
    width: 150,
    height: 150,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  placeholderLogo: {
    width: 100,
    height: 56,
  },
  discountBannerPill: {
    position: "absolute",
    bottom: 14,
    left: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.campaign,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    gap: 5,
  },
  discountBannerText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: "800",
  },
  infoCard: {
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.md,
    marginTop: SPACING.md,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  brandChip: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  brandChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.primary,
    textTransform: "uppercase",
  },
  categoryChip: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  unitChip: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  unitChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#B45309",
  },
  productName: {
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.text,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  priceBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: SPACING.md,
  },
  stockPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    gap: 6,
  },
  stockPillIn: {
    backgroundColor: COLORS.primarySoft,
  },
  stockPillOut: {
    backgroundColor: COLORS.campaignSoft,
  },
  stockDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  stockPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  campaignCallout: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.campaignSoft,
    borderRadius: RADIUS.sm,
    padding: 10,
    marginTop: 12,
    borderWidth: 1,
    borderColor: COLORS.campaignBorder,
    gap: 8,
  },
  campaignCalloutText: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.campaign,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.md,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 6,
  },
  descriptionText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 21,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  metaLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  relatedSection: {
    marginTop: SPACING.lg,
  },
  relatedHeading: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.text,
    paddingHorizontal: SPACING.md,
    marginBottom: 10,
  },
  relatedScroll: {
    paddingHorizontal: SPACING.md,
  },
  stickyFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  footerSingleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  footerPriceCol: {
    minWidth: 86,
  },
  footerPriceLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: "600",
  },
  footerPriceVal: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.primary,
  },
  footerActiveRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
