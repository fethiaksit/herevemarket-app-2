import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { ProductImage } from "../../components/product/ProductImage";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { PriceText } from "../../components/ui/PriceText";
import { QuantitySelector } from "../../components/ui/QuantitySelector";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { ROUTES } from "../../navigation/routes";
import { MainStackParamList } from "../../navigation/types";
import { CartItem, useCartStore } from "../../store/CartStore";
import { useCatalog } from "../../store/CatalogStore";
import { COLORS, HIT_SLOP, RADIUS, SHADOWS, SPACING } from "../../theme";
import { formatPrice } from "../../utils/cartPrice";

const fallbackLogo = require("../../../assets/newlogo1.png");

type Nav = NativeStackNavigationProp<MainStackParamList>;

export const CartTabScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const {
    cart,
    totalItems,
    subtotalOriginal,
    campaignDiscount,
    couponDiscount,
    appliedCouponCode,
    appliedCouponTitle,
    isApplyingCoupon,
    couponError,
    deliveryFee,
    totalAmount,
    increase,
    decrease,
    removeItem,
    applyCoupon,
    removeCoupon,
    clearCart,
  } = useCartStore();
  const [couponInput, setCouponInput] = useState("");
  const { setActiveTab, getProductById } = useCatalog();

  const handleConfirmClear = () => {
    Alert.alert("Sepeti Temizle", "Sepetinizdeki tüm ürünleri kaldırmak istiyor musunuz?", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Temizle",
        style: "destructive",
        onPress: clearCart,
      },
    ]);
  };

  const renderCartItem = ({ item }: { item: CartItem }) => {
    const liveProduct = getProductById(item.productId);
    const hasDiscount =
      item.originalPrice != null && Number(item.originalPrice) > Number(item.unitPrice);

    return (
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => {
          if (liveProduct) {
            navigation.navigate(ROUTES.PRODUCT_DETAIL, { product: liveProduct });
          }
        }}
        disabled={!liveProduct}
        style={[styles.itemCard, SHADOWS.xs]}
      >
        <View style={styles.itemImageBox}>
          <ProductImage
            imagePath={liveProduct?.imagePath}
            imageUrl={item.image || liveProduct?.image}
            productId={item.productId}
            barcode={liveProduct?.barcode}
            productName={item.title}
            variant="thumb"
          />
        </View>

        <View style={styles.itemBody}>
          <View style={styles.itemTopRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              {item.brand ? <Text style={styles.itemBrand}>{item.brand}</Text> : null}
              <Text style={styles.itemTitle} numberOfLines={2}>
                {item.title}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => removeItem(item.productId)}
              hitSlop={HIT_SLOP.sm}
              style={styles.removeBtn}
            >
              <Ionicons name="close" size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.itemBottomRow}>
            <View>
              <PriceText
                price={item.unitPrice * item.quantity}
                originalPrice={
                  hasDiscount && item.originalPrice
                    ? item.originalPrice * item.quantity
                    : undefined
                }
                size="md"
              />
              <Text style={styles.unitPriceCaption}>
                Birim: {formatPrice(item.unitPrice)}
              </Text>
            </View>

            <QuantitySelector
              quantity={item.quantity}
              maxStock={item.stock ?? liveProduct?.stock}
              size="sm"
              onIncrease={() =>
                increase({
                  productId: item.productId,
                  title: item.title,
                  unitPrice: item.unitPrice,
                  originalPrice: item.originalPrice,
                  image: item.image,
                  brand: item.brand,
                  stock: item.stock ?? liveProduct?.stock,
                })
              }
              onDecrease={() => decrease(item.productId)}
            />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderSummaryFooter = () => (
    <View style={{ gap: 12 }}>
      {/* Discount Coupon Box (FAZ 04.4) */}
      <View style={[styles.summaryCard, SHADOWS.xs]}>
        <Text style={styles.summaryTitle}>İndirim Kuponu</Text>
        {appliedCouponCode ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              backgroundColor: COLORS.primaryLight,
              padding: 10,
              borderRadius: RADIUS.sm,
            }}
          >
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ fontWeight: "800", color: COLORS.primary, fontSize: 13.5 }}>
                {appliedCouponCode} Uygulandı
              </Text>
              {appliedCouponTitle ? (
                <Text style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>
                  {appliedCouponTitle} (-{formatPrice(couponDiscount)})
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={removeCoupon}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: RADIUS.xs,
                backgroundColor: COLORS.white,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: COLORS.campaign }}>
                Kaldır
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <TextInput
              value={couponInput}
              onChangeText={(t) => setCouponInput(t.toUpperCase())}
              placeholder="Kupon kodunuzu girin"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              style={{
                flex: 1,
                height: 42,
                borderWidth: 1,
                borderColor: COLORS.border,
                borderRadius: RADIUS.sm,
                paddingHorizontal: 12,
                fontSize: 14,
                fontWeight: "700",
                color: COLORS.text,
                backgroundColor: COLORS.background,
              }}
            />
            <TouchableOpacity
              disabled={isApplyingCoupon || !couponInput.trim()}
              onPress={async () => {
                const res = await applyCoupon(couponInput);
                if (res.ok) {
                  setCouponInput("");
                }
              }}
              style={{
                height: 42,
                paddingHorizontal: 16,
                borderRadius: RADIUS.sm,
                backgroundColor: couponInput.trim() ? COLORS.primary : COLORS.border,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {isApplyingCoupon ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={{ color: COLORS.white, fontWeight: "800", fontSize: 13 }}>
                  Uygula
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}
        {couponError ? (
          <Text style={{ color: COLORS.campaign, fontSize: 12, marginTop: 6, fontWeight: "600" }}>
            {couponError}
          </Text>
        ) : null}
      </View>

      <View style={[styles.summaryCard, SHADOWS.xs]}>
        <Text style={styles.summaryTitle}>Sipariş Özeti</Text>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Ara Toplam ({totalItems} ürün)</Text>
          <Text style={styles.summaryValue}>{formatPrice(subtotalOriginal)}</Text>
        </View>

        {campaignDiscount > 0 ? (
          <View style={styles.summaryRow}>
            <View style={styles.discountLabelRow}>
              <Ionicons name="pricetag" size={14} color={COLORS.campaign} />
              <Text style={[styles.summaryLabel, { color: COLORS.campaign, fontWeight: "700" }]}>
                Kampanya İndirimi
              </Text>
            </View>
            <Text style={[styles.summaryValue, { color: COLORS.campaign }]}>
              -{formatPrice(campaignDiscount)}
            </Text>
          </View>
        ) : null}

        {couponDiscount > 0 && appliedCouponCode ? (
          <View style={styles.summaryRow}>
            <View style={styles.discountLabelRow}>
              <Ionicons name="ticket-outline" size={14} color={COLORS.primary} />
              <Text style={[styles.summaryLabel, { color: COLORS.primary, fontWeight: "700" }]}>
                Kupon ({appliedCouponCode})
              </Text>
            </View>
            <Text style={[styles.summaryValue, { color: COLORS.primary, fontWeight: "700" }]}>
              -{formatPrice(couponDiscount)}
            </Text>
          </View>
        ) : null}

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Teslimat Ücreti</Text>
          <Text style={[styles.summaryValue, { color: COLORS.accentDark }]}>
            {deliveryFee === 0 ? "Ücretsiz" : formatPrice(deliveryFee)}
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Ödenecek Tutar</Text>
          <Text style={styles.totalValue}>{formatPrice(totalAmount)}</Text>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Sepetim"
        subtitle={totalItems > 0 ? `${totalItems} ürün seçildi` : undefined}
        variant="primary"
        rightAction={
          cart.length > 0 ? (
            <TouchableOpacity onPress={handleConfirmClear} style={styles.clearBtn}>
              <Ionicons name="trash-outline" size={18} color={COLORS.white} />
            </TouchableOpacity>
          ) : undefined
        }
      />

      {cart.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="bag-handle-outline"
            title="Sepetiniz Boş"
            description="Taze market ürünlerini ve günün indirimlerini sepetinize ekleyerek hemen sipariş verebilirsiniz."
            actionTitle="Alışverişe Başla"
            onAction={() => setActiveTab("home")}
          />
        </View>
      ) : (
        <>
          <FlatList
            data={cart}
            keyExtractor={(item) => item.productId}
            renderItem={renderCartItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListFooterComponent={renderSummaryFooter}
          />

          {/* Sticky Checkout Bar */}
          <View style={[styles.stickyFooter, SHADOWS.md]}>
            <View style={styles.stickyPriceCol}>
              <Text style={styles.stickyTotalCaption}>Toplam Tutar</Text>
              <Text style={styles.stickyTotalValue}>{formatPrice(totalAmount)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Siparişi Tamamla"
                rightIcon="arrow-forward"
                size="lg"
                onPress={() => navigation.navigate(ROUTES.CHECKOUT)}
              />
            </View>
          </View>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  clearBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
  },
  listContent: {
    padding: SPACING.md,
    paddingBottom: 120,
  },
  itemCard: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  itemImageBox: {
    width: 78,
    height: 78,
    borderRadius: RADIUS.sm,
    backgroundColor: "#F9FBF9",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    padding: 6,
  },
  itemImage: {
    width: "100%",
    height: "100%",
  },
  placeholderLogo: {
    width: "75%",
    height: 32,
  },
  itemBody: {
    flex: 1,
    justifyContent: "space-between",
  },
  itemTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  itemBrand: {
    fontSize: 10.5,
    fontWeight: "700",
    color: COLORS.textSecondary,
    textTransform: "uppercase",
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
    lineHeight: 19,
  },
  removeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  itemBottomRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: 8,
  },
  unitPriceCaption: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginTop: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 9,
  },
  discountLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  summaryLabel: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: 10,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  totalLabel: {
    fontSize: 15.5,
    fontWeight: "800",
    color: COLORS.text,
  },
  totalValue: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.primary,
  },
  stickyFooter: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 14,
  },
  stickyPriceCol: {
    minWidth: 96,
  },
  stickyTotalCaption: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: "600",
  },
  stickyTotalValue: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.primary,
  },
});
