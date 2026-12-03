import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AddressFormModal } from "../../components/address/AddressFormModal";
import { FloatingCartBar } from "../../components/cart/FloatingCartBar";
import { CampaignBanner } from "../../components/home/CampaignBanner";
import { CategoryCard } from "../../components/home/CategoryCard";
import { ProductCard } from "../../components/product/ProductCard";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { Modal } from "../../components/ui/Modal";
import { SearchBar } from "../../components/ui/SearchBar";
import { ProductGridSkeleton } from "../../components/ui/Skeleton";
import { markalar } from "../../constants/mockData";
import { useAuth } from "../../context/AuthContext";
import { ROUTES } from "../../navigation/routes";
import { MainStackParamList } from "../../navigation/types";
import { AddressPayload, createAddress } from "../../services/api/addresses";
import { normalizeApiError } from "../../services/api/client";
import {
  CustomerNotificationItemDto,
  getCustomerNotifications,
  SliderItemDto,
} from "../../services/api/marketing";
import { ProductDto } from "../../services/api/products";
import { useCartStore } from "../../store/CartStore";
import { useCatalog } from "../../store/CatalogStore";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";

const logoImg = require("../../../assets/newlogo1.png");

type Nav = NativeStackNavigationProp<MainStackParamList>;

export const HomeTabScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { token, user } = useAuth();
  const { totalItems, totalAmount, campaignDiscount } = useCartStore();
  const {
    products,
    campaignProducts,
    popularProducts,
    newProducts,
    categories,
    sliders,
    activeCampaigns,
    addresses,
    selectedAddress,
    setSelectedAddressId,
    refreshAddresses,
    setActiveTab,
    navigateToCategory,
    getProductById,
    isLoading,
    isRefreshing,
    isFetchingMore,
    error,
    refreshCatalog,
    loadMoreProducts,
  } = useCatalog();

  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [addAddressFormVisible, setAddAddressFormVisible] = useState(false);
  const [savingNewAddress, setSavingNewAddress] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [inboxNotifications, setInboxNotifications] = useState<CustomerNotificationItemDto[]>([]);

  useEffect(() => {
    if (!token) {
      setInboxNotifications([]);
      return;
    }
    getCustomerNotifications(token)
      .then((items) => setInboxNotifications(items))
      .catch(() => {});
  }, [token, notifModalVisible]);

  const handlePressSliderItem = (item: SliderItemDto) => {
    if (item.targetType === "product" && item.targetId) {
      const targetProd = getProductById(item.targetId);
      if (targetProd) {
        navigation.navigate(ROUTES.PRODUCT_DETAIL, { product: targetProd });
        return;
      }
    }
    if (item.targetType === "category" && (item.targetId || item.targetLabel)) {
      navigateToCategory(item.targetId || item.targetLabel || null);
      return;
    }
    if (item.targetType === "campaign") {
      setActiveTab("campaigns");
      return;
    }
    if (item.targetType === "none") {
      return;
    }
    setActiveTab("campaigns");
  };

  const handleSaveNewAddressFromHome = async (payload: AddressPayload) => {
    if (!token) return;
    setSavingNewAddress(true);
    try {
      const created = await createAddress(token, payload);
      await refreshAddresses();
      setSelectedAddressId(created.id);
      setAddAddressFormVisible(false);
    } catch (err) {
      const { message } = normalizeApiError(err);
      Alert.alert("Hata", message || "Adres kaydedilemedi.");
    } finally {
      setSavingNewAddress(false);
    }
  };

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const product of products) {
      for (const cat of product.category || []) {
        map[cat] = (map[cat] || 0) + 1;
      }
    }
    return map;
  }, [products]);

  const handleOpenProduct = (product: ProductDto) => {
    navigation.navigate(ROUTES.PRODUCT_DETAIL, { product });
  };

  const handleAuthRequired = () => {
    navigation.navigate(ROUTES.LOGIN);
  };

  const renderSectionHeader = (
    title: string,
    subtitle?: string,
    onSeeAll?: () => void,
    badgeText?: string
  ) => (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleRow}>
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={styles.sectionTitle}>{title}</Text>
            {badgeText ? (
              <View style={styles.sectionBadge}>
                <Text style={styles.sectionBadgeText}>{badgeText}</Text>
              </View>
            ) : null}
          </View>
          {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {onSeeAll ? (
        <TouchableOpacity onPress={onSeeAll} style={styles.seeAllBtn}>
          <Text style={styles.seeAllText}>Tümünü Gör</Text>
          <Ionicons name="chevron-forward" size={14} color={COLORS.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const listHeader = (
    <View>
      {/* Dynamic Campaign & Banner Carousel (fallback to dailyDeals when API empty) */}
      <CampaignBanner
        sliderItems={sliders}
        onPressSliderItem={handlePressSliderItem}
        onPressBanner={() => setActiveTab("campaigns")}
      />

      {/* Categories Strip */}
      {categories.length > 0 ? (
        <View style={styles.sectionBlock}>
          {renderSectionHeader("Kategoriler", "İhtiyacın olan her şey kapında", () =>
            navigateToCategory(null)
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalScrollPad}
          >
            {categories.map((cat) => (
              <CategoryCard
                key={cat.id}
                id={cat.id}
                name={cat.name}
                count={categoryCounts[cat.name] ?? categoryCounts[cat.id]}
                onPress={() => navigateToCategory(cat.name)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Real Campaign Products Horizontal Showcase */}
      {campaignProducts.length > 0 ? (
        <View style={styles.sectionBlock}>
          {renderSectionHeader(
            "Günün Fırsatları",
            "Gerçek indirimli market ürünleri",
            () => setActiveTab("campaigns"),
            "İNDİRİM"
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalScrollPad}
          >
            {campaignProducts.slice(0, 8).map((item) => (
              <ProductCard
                key={`camp-${item.id}`}
                product={item}
                width={168}
                onPress={handleOpenProduct}
                onAuthRequired={handleAuthRequired}
                style={{ marginRight: 12, marginBottom: 4 }}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Brands Horizontal Strip */}
      <View style={styles.sectionBlock}>
        {renderSectionHeader("Popüler Markalar", "Sevdiğin markalara hızlıca ulaş")}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalScrollPad}
        >
          {markalar.map((brand, idx) => (
            <TouchableOpacity
              key={`${brand.name}-${idx}`}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate(ROUTES.SEARCH, { initialQuery: brand.name })
              }
              style={[styles.brandCard, SHADOWS.xs]}
            >
              <Image source={brand.image} style={styles.brandImg} resizeMode="contain" />
              <Text style={styles.brandName} numberOfLines={1}>
                {brand.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* New Products Strip (if at least 2 items) */}
      {newProducts.length > 1 ? (
        <View style={styles.sectionBlock}>
          {renderSectionHeader("Yeni Eklenenler", "Raflardaki en taze ürünler")}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalScrollPad}
          >
            {newProducts.map((item) => (
              <ProductCard
                key={`new-${item.id}`}
                product={item}
                width={168}
                onPress={handleOpenProduct}
                onAuthRequired={handleAuthRequired}
                style={{ marginRight: 12, marginBottom: 4 }}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Main Grid Header */}
      <View style={styles.sectionBlock}>
        {renderSectionHeader(
          "Popüler Ürünler",
          products.length > 0 ? `${products.length} ürün listeleniyor` : undefined
        )}
      </View>

      {error ? (
        <View style={{ paddingHorizontal: SPACING.md }}>
          <ErrorState message={error} onRetry={refreshCatalog} />
        </View>
      ) : null}

      {isLoading ? <ProductGridSkeleton count={4} /> : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Top Emerald Brand & Delivery Header */}
      <View style={[styles.topHeader, { paddingTop: Math.max(insets.top, 10) + 4 }]}>
        <View style={styles.brandBarRow}>
          <View style={styles.logoWrap}>
            <Image source={logoImg} style={styles.logoImage} resizeMode="contain" />
          </View>

          {/* Address Selector Pill */}
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => setAddressModalVisible(true)}
            style={styles.addressPill}
          >
            <View style={styles.addressIconCircle}>
              <Ionicons name="location" size={14} color={COLORS.primary} />
            </View>
            <View style={styles.addressTextCol}>
              <Text style={styles.addressLabel}>TESLİMAT ADRESİ</Text>
              <Text style={styles.addressValue} numberOfLines={1}>
                {selectedAddress
                  ? `${selectedAddress.title} • ${selectedAddress.detail}`
                  : token
                  ? "Adres Seçin / Ekleyin"
                  : "Misafir Teslimat Adresi"}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={15} color={COLORS.white} />
          </TouchableOpacity>

          {/* Notification Button */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setNotifModalVisible(true)}
            style={styles.notifBtn}
          >
            <Ionicons name="notifications-outline" size={20} color={COLORS.white} />
            {campaignProducts.length > 0 ? <View style={styles.notifDot} /> : null}
          </TouchableOpacity>
        </View>

        {/* Search Trigger Bar */}
        <SearchBar
          readOnly
          placeholder="Süt, zeytinyağı, su veya marka ara..."
          onPress={() => navigation.navigate(ROUTES.SEARCH)}
          style={styles.searchBar}
        />
      </View>

      {/* Main Content List */}
      <FlatList
        data={isLoading ? [] : popularProducts.length > 0 ? products : []}
        numColumns={2}
        keyExtractor={(item) => item.id}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={[
          styles.listContent,
          totalItems > 0 && { paddingBottom: 110 },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={listHeader}
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            onPress={handleOpenProduct}
            onAuthRequired={handleAuthRequired}
          />
        )}
        ListEmptyComponent={
          !isLoading && !error ? (
            <EmptyState
              icon="storefront-outline"
              title="Henüz Ürün Bulunmuyor"
              description="Market kataloğu güncelleniyor. Yenilemek için aşağı çekin."
              actionTitle="Yenile"
              onAction={refreshCatalog}
            />
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refreshCatalog}
            tintColor={COLORS.primary}
          />
        }
        onEndReached={loadMoreProducts}
        onEndReachedThreshold={0.4}
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={7}
      />

      {/* Dynamic Floating Cart Summary Bar */}
      <FloatingCartBar
        totalItems={totalItems}
        totalAmount={totalAmount}
        campaignDiscount={campaignDiscount}
        onPress={() => setActiveTab("cart")}
      />

      {/* Delivery Address Quick Sheet */}
      <Modal
        visible={addressModalVisible}
        onClose={() => setAddressModalVisible(false)}
        title="Teslimat Adresi Seçin"
      >
        {token ? (
          <View>
            {addresses.length > 0 ? (
              addresses.map((addr) => {
                const isSelected = selectedAddress?.id === addr.id;
                return (
                  <TouchableOpacity
                    key={addr.id}
                    activeOpacity={0.85}
                    onPress={() => {
                      setSelectedAddressId(addr.id);
                      setAddressModalVisible(false);
                    }}
                    style={[styles.addrOption, isSelected && styles.addrOptionSelected]}
                  >
                    <View style={styles.addrOptionIcon}>
                      <Ionicons
                        name={isSelected ? "radio-button-on" : "radio-button-off"}
                        size={20}
                        color={isSelected ? COLORS.primary : COLORS.textSecondary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={styles.addrOptionTitle}>{addr.title}</Text>
                        {addr.isDefault ? (
                          <View style={styles.defaultTag}>
                            <Text style={styles.defaultTagText}>Varsayılan</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.addrOptionDetail} numberOfLines={2}>
                        {addr.detail}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            ) : (
              <Text style={styles.modalEmptyText}>
                Henüz kayıtlı adresiniz bulunmuyor.
              </Text>
            )}

            <TouchableOpacity
              onPress={() => {
                setAddressModalVisible(false);
                setAddAddressFormVisible(true);
              }}
              style={[styles.manageAddressBtn, { backgroundColor: COLORS.primary, marginBottom: 8 }]}
            >
              <Ionicons name="add-circle-outline" size={20} color={COLORS.white} />
              <Text style={[styles.manageAddressText, { color: COLORS.white }]}>
                Yeni Adres Ekle (Haritalı)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setAddressModalVisible(false);
                navigation.navigate(ROUTES.ADDRESS_LIST);
              }}
              style={styles.manageAddressBtn}
            >
              <Ionicons name="location-outline" size={20} color={COLORS.primary} />
              <Text style={styles.manageAddressText}>Tüm Adresleri Yönet</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ paddingVertical: 8 }}>
            <Text style={styles.modalEmptyText}>
              Kayıtlı adreslerinizi seçmek için giriş yapabilir veya sipariş adımında misafir teslimat adresinizi girebilirsiniz.
            </Text>
            <TouchableOpacity
              onPress={() => {
                setAddressModalVisible(false);
                navigation.navigate(ROUTES.LOGIN);
              }}
              style={styles.manageAddressBtn}
            >
              <Ionicons name="log-in-outline" size={20} color={COLORS.primary} />
              <Text style={styles.manageAddressText}>Giriş Yap veya Üye Ol</Text>
            </TouchableOpacity>
          </View>
        )}
      </Modal>

      {/* Full Smart Address Form Modal launched directly from Home */}
      <AddressFormModal
        visible={addAddressFormVisible}
        defaultIsDefault={addresses.length === 0}
        isSubmitting={savingNewAddress}
        onClose={() => setAddAddressFormVisible(false)}
        onSubmit={handleSaveNewAddressFromHome}
      />

      {/* Notifications Sheet */}
      <Modal
        visible={notifModalVisible}
        onClose={() => setNotifModalVisible(false)}
        title="Bildirimler & Fırsatlar"
      >
        <View style={{ paddingVertical: 8, gap: 10 }}>
          {inboxNotifications.slice(0, 5).map((n) => (
            <TouchableOpacity
              key={n.id}
              onPress={() => {
                setNotifModalVisible(false);
                if (n.targetScreen === "orders") {
                  navigation.navigate(ROUTES.ORDERS);
                } else if (n.targetScreen === "cart") {
                  setActiveTab("cart");
                } else if (n.targetScreen === "campaigns") {
                  setActiveTab("campaigns");
                } else if (n.targetScreen === "category" && n.targetId) {
                  navigateToCategory(n.targetId);
                }
              }}
              style={styles.notifCard}
            >
              <View
                style={[
                  styles.notifIconWrap,
                  {
                    backgroundColor:
                      n.category === "order" ? COLORS.primaryLight : COLORS.campaignSoft,
                  },
                ]}
              >
                <Ionicons
                  name={n.category === "order" ? "cube-outline" : "megaphone-outline"}
                  size={18}
                  color={n.category === "order" ? COLORS.primary : COLORS.campaign}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.notifCardTitle}>{n.title}</Text>
                <Text style={styles.notifCardBody}>{n.body}</Text>
              </View>
            </TouchableOpacity>
          ))}

          {(campaignProducts.length > 0 || activeCampaigns.length > 0) ? (
            <TouchableOpacity
              onPress={() => {
                setNotifModalVisible(false);
                setActiveTab("campaigns");
              }}
              style={styles.notifCard}
            >
              <View style={styles.notifIconWrap}>
                <Ionicons name="pricetag" size={18} color={COLORS.campaign} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.notifCardTitle}>
                  {activeCampaigns.length > 0
                    ? `${activeCampaigns.length} Aktif Kampanya & ${campaignProducts.length} İndirimli Ürün`
                    : `${campaignProducts.length} Üründe Aktif Kampanya`}
                </Text>
                <Text style={styles.notifCardBody}>
                  Seçili market ürünlerinde gerçek indirim fırsatlarını incelemek için dokunun.
                </Text>
              </View>
            </TouchableOpacity>
          ) : null}

          <View style={styles.notifCard}>
            <View style={[styles.notifIconWrap, { backgroundColor: COLORS.primaryLight }]}>
              <Ionicons name="checkmark-done" size={18} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.notifCardTitle}>
                Hoş Geldiniz{user?.name ? `, ${user.name}` : ""}!
              </Text>
              <Text style={styles.notifCardBody}>
                Her Eve Market ile kapıda nakit veya kartla ödeme seçenekleriyle güvenli alışveriş yapabilirsiniz.
              </Text>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topHeader: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    borderBottomLeftRadius: RADIUS.lg,
    borderBottomRightRadius: RADIUS.lg,
  },
  brandBarRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 8,
  },
  logoWrap: {
    width: 82,
    height: 36,
    justifyContent: "center",
  },
  logoImage: {
    width: "100%",
    height: "100%",
  },
  addressPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: RADIUS.pill,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  addressIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  addressTextCol: {
    flex: 1,
    marginRight: 4,
  },
  addressLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "#A7F3D0",
    letterSpacing: 0.4,
  },
  addressValue: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.white,
  },
  notifBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  notifDot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  searchBar: {
    borderWidth: 0,
  },
  sectionBlock: {
    marginTop: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.text,
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  sectionBadge: {
    backgroundColor: COLORS.campaign,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sectionBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: "800",
  },
  seeAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary,
    marginRight: 2,
  },
  horizontalScrollPad: {
    paddingHorizontal: SPACING.md,
  },
  brandCard: {
    width: 78,
    height: 82,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  brandImg: {
    width: 44,
    height: 36,
    marginBottom: 6,
  },
  brandName: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.text,
  },
  gridRow: {
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
  },
  listContent: {
    paddingBottom: 32,
  },
  addrOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    backgroundColor: COLORS.surface,
  },
  addrOptionSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  addrOptionIcon: {
    marginRight: 10,
  },
  addrOptionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  addrOptionDetail: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  defaultTag: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  defaultTagText: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.primary,
  },
  modalEmptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: 12,
  },
  manageAddressBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    marginTop: 4,
    gap: 8,
  },
  manageAddressText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.primary,
  },
  notifCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: COLORS.surfaceMuted,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    gap: 12,
  },
  notifIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.campaignSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  notifCardTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 3,
  },
  notifCardBody: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
});
