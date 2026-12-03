import React from "react";
import {
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { FloatingCartBar } from "../../components/cart/FloatingCartBar";
import { ProductCard } from "../../components/product/ProductCard";
import { ProductImage } from "../../components/product/ProductImage";
import { EmptyState } from "../../components/ui/EmptyState";
import { PriceText } from "../../components/ui/PriceText";
import { QuantitySelector } from "../../components/ui/QuantitySelector";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { ProductGridSkeleton } from "../../components/ui/Skeleton";
import { ROUTES } from "../../navigation/routes";
import { MainStackParamList } from "../../navigation/types";
import { ProductDto } from "../../services/api/products";
import { useCartStore } from "../../store/CartStore";
import { useCatalog } from "../../store/CatalogStore";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";
import { buildImageUrl } from "../../utils/buildImageUrl";
import { formatPrice } from "../../utils/cartPrice";
import { getProductPricingMeta } from "../../utils/productHelpers";

const fallbackLogo = require("../../../assets/newlogo1.png");

type Nav = NativeStackNavigationProp<MainStackParamList>;

export const CampaignsTabScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const { totalItems, totalAmount, campaignDiscount, getQuantity, addProduct, decrease } =
    useCartStore();
  const {
    campaignProducts,
    activeCampaigns,
    setActiveTab,
    isLoading,
    isRefreshing,
    refreshCatalog,
  } = useCatalog();

  const handleOpenProduct = (product: ProductDto) => {
    navigation.navigate(ROUTES.PRODUCT_DETAIL, { product });
  };

  // Spotlight hero card for the top discounted campaign item (strictly real backend data)
  const heroCampaign = campaignProducts[0] ?? null;

  const renderHeroSpotlight = () => {
    const activeRulesBlock =
      activeCampaigns.length > 0 ? (
        <View style={{ marginBottom: 14, gap: 8 }}>
          <Text style={styles.gridHeading}>Aktif Market Kampanyaları ({activeCampaigns.length})</Text>
          {activeCampaigns.map((camp) => {
            const valLabel =
              camp.discountType === "free_delivery" || camp.type === "free_delivery"
                ? "ÜCRETSİZ TESLİMAT"
                : camp.discountType === "fixed_amount"
                ? `${formatPrice(camp.discountValue)} İNDİRİM`
                : `%${camp.discountValue} İNDİRİM`;
            return (
              <View
                key={camp.id}
                style={[
                  styles.heroCard,
                  SHADOWS.xs,
                  { padding: 12, marginBottom: 0 },
                ]}
              >
                <View style={styles.heroBadgeRow}>
                  <View style={styles.heroFlag}>
                    <Ionicons name="sparkles" size={12} color={COLORS.white} />
                    <Text style={styles.heroFlagText}>{valLabel}</Text>
                  </View>
                  {camp.startHour && camp.endHour ? (
                    <Text style={{ fontSize: 11.5, color: COLORS.textSecondary, fontWeight: "700" }}>
                      {camp.startHour} - {camp.endHour}
                    </Text>
                  ) : null}
                </View>
                <Text style={[styles.heroName, { marginTop: 6 }]}>{camp.name}</Text>
                {camp.description ? (
                  <Text style={{ fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 }}>
                    {camp.description}
                  </Text>
                ) : null}
                {camp.minCartAmount && camp.minCartAmount > 0 ? (
                  <Text style={{ fontSize: 11.5, color: COLORS.primary, fontWeight: "700", marginTop: 4 }}>
                    Min. Sepet: {formatPrice(camp.minCartAmount)}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null;

    if (!heroCampaign) return activeRulesBlock ? <View style={styles.headerContainer}>{activeRulesBlock}</View> : null;
    const meta = getProductPricingMeta(heroCampaign);
    const qty = getQuantity(heroCampaign.id);
    const resolvedImage = heroCampaign.imagePath
      ? buildImageUrl(heroCampaign.imagePath)
      : heroCampaign.image || heroCampaign.imageUrl || "";

    return (
      <View style={styles.headerContainer}>
        {activeRulesBlock}
        {/* Honest Campaign Summary Banner */}
        <View style={styles.summaryBanner}>
          <View style={styles.summaryIconBox}>
            <Ionicons name="pricetag" size={22} color={COLORS.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>Gerçek Market İndirimleri</Text>
            <Text style={styles.summarySubtitle}>
              Bu ekranda yalnızca aktif indirim ve kampanyası olan {campaignProducts.length} ürün yer alır.
            </Text>
          </View>
        </View>

        {/* Featured Campaign Hero Card */}
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => handleOpenProduct(heroCampaign)}
          style={[styles.heroCard, SHADOWS.sm]}
        >
          <View style={styles.heroBadgeRow}>
            <View style={styles.heroFlag}>
              <Ionicons name="flame" size={13} color={COLORS.white} />
              <Text style={styles.heroFlagText}>ÖNE ÇIKAN FIRSAT</Text>
            </View>
            {meta.hasPriceDiscount && meta.discountPercent > 0 ? (
              <View style={styles.heroDiscountPill}>
                <Text style={styles.heroDiscountText}>%{meta.discountPercent} İNDİRİM</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.heroContentRow}>
            <View style={styles.heroImageBox}>
              <ProductImage
                imagePath={heroCampaign.imagePath}
                imageUrl={heroCampaign.image || heroCampaign.imageUrl}
                productId={heroCampaign.id}
                barcode={heroCampaign.barcode}
                productName={heroCampaign.name}
                variant="list"
              />
            </View>

            <View style={styles.heroDetails}>
              {heroCampaign.brand ? (
                <Text style={styles.heroBrand}>{heroCampaign.brand}</Text>
              ) : null}
              <Text style={styles.heroName} numberOfLines={2}>
                {heroCampaign.name}
              </Text>
              {meta.discountAmount > 0 ? (
                <View style={styles.savingsTag}>
                  <Text style={styles.savingsTagText}>
                    Net Kazanç: {formatPrice(meta.discountAmount)}
                  </Text>
                </View>
              ) : null}

              <View style={styles.heroActionRow}>
                <PriceText
                  price={meta.effectivePrice}
                  originalPrice={meta.hasPriceDiscount ? meta.originalPrice : undefined}
                  size="lg"
                />
                <QuantitySelector
                  quantity={qty}
                  maxStock={heroCampaign.stock}
                  onIncrease={() => addProduct(heroCampaign)}
                  onDecrease={() => decrease(heroCampaign.id)}
                />
              </View>
            </View>
          </View>
        </TouchableOpacity>

        <Text style={styles.gridHeading}>Tüm Kampanyalı Ürünler ({campaignProducts.length})</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Kampanyalar"
        subtitle={
          campaignProducts.length > 0
            ? `${campaignProducts.length} aktif fırsat ürünü`
            : "Güncel fırsatlar"
        }
        variant="primary"
      />

      {isLoading ? (
        <View style={{ paddingTop: SPACING.md }}>
          <ProductGridSkeleton count={4} />
        </View>
      ) : (
        <FlatList
          data={campaignProducts}
          numColumns={2}
          keyExtractor={(item) => item.id}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[
            styles.listContent,
            totalItems > 0 && { paddingBottom: 110 },
          ]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={renderHeroSpotlight}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={handleOpenProduct}
              onAuthRequired={() => navigation.navigate(ROUTES.LOGIN)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="pricetag-outline"
              title="Aktif Kampanyalı Ürün Yok"
              description="Şu anda indirimde ürün bulunmuyor. Tüm ürünleri keşfetmek için ana sayfaya göz atabilirsiniz."
              actionTitle="Ürünleri Keşfet"
              onAction={() => setActiveTab("home")}
            />
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refreshCatalog}
              tintColor={COLORS.primary}
            />
          }
        />
      )}

      <FloatingCartBar
        totalItems={totalItems}
        totalAmount={totalAmount}
        campaignDiscount={campaignDiscount}
        onPress={() => setActiveTab("cart")}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerContainer: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
  },
  summaryBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: 12,
  },
  summaryIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.campaign,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: "800",
  },
  summarySubtitle: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.campaignBorder,
    marginBottom: SPACING.lg,
  },
  heroBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.sm,
  },
  heroFlag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.campaign,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    gap: 4,
  },
  heroFlagText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: "800",
  },
  heroDiscountPill: {
    backgroundColor: COLORS.campaignSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.campaignBorder,
  },
  heroDiscountText: {
    color: COLORS.campaign,
    fontSize: 11,
    fontWeight: "800",
  },
  heroContentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  heroImageBox: {
    width: 104,
    height: 104,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  heroPlaceholder: {
    width: "75%",
    height: 44,
  },
  heroDetails: {
    flex: 1,
  },
  heroBrand: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.textSecondary,
    textTransform: "uppercase",
  },
  heroName: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
    marginTop: 2,
    lineHeight: 21,
  },
  savingsTag: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 6,
  },
  savingsTagText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: "700",
  },
  heroActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  gridHeading: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  gridRow: {
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
  },
  listContent: {
    paddingBottom: 32,
  },
});
