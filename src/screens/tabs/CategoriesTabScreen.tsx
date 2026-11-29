import React, { useMemo, useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { FloatingCartBar } from "../../components/cart/FloatingCartBar";
import { CategoryCard } from "../../components/home/CategoryCard";
import { ProductCard } from "../../components/product/ProductCard";
import { EmptyState } from "../../components/ui/EmptyState";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { SearchBar } from "../../components/ui/SearchBar";
import { ProductGridSkeleton } from "../../components/ui/Skeleton";
import { ROUTES } from "../../navigation/routes";
import { MainStackParamList } from "../../navigation/types";
import { ProductDto } from "../../services/api/products";
import { useCartStore } from "../../store/CartStore";
import { useCatalog } from "../../store/CatalogStore";
import { COLORS, RADIUS, SPACING } from "../../theme";
import { getEffectivePrice } from "../../utils/getEffectivePrice";

type Nav = NativeStackNavigationProp<MainStackParamList>;
type SortMode = "default" | "price_asc" | "price_desc" | "discount";

export const CategoriesTabScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const { totalItems, totalAmount, campaignDiscount } = useCartStore();
  const {
    products,
    categories,
    selectedCategoryFilter,
    navigateToCategory,
    setActiveTab,
    isLoading,
    isRefreshing,
    refreshCatalog,
  } = useCatalog();

  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("default");
  const [onlyInStock, setOnlyInStock] = useState(false);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const product of products) {
      for (const cat of product.category || []) {
        map[cat] = (map[cat] || 0) + 1;
      }
    }
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (selectedCategoryFilter) {
      const target = selectedCategoryFilter.toLowerCase();
      list = list.filter((p) =>
        (p.category || []).some((c) => c.toLowerCase() === target)
      );
    }

    if (onlyInStock) {
      list = list.filter((p) => p.inStock && p.stock > 0);
    }

    if (query.trim().length > 0) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q)) ||
          (p.category || []).some((c) => c.toLowerCase().includes(q))
      );
    }

    if (sortMode === "price_asc") {
      list.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    } else if (sortMode === "price_desc") {
      list.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    } else if (sortMode === "discount") {
      list.sort((a, b) => {
        const discA = Number(a.price) - getEffectivePrice(a);
        const discB = Number(b.price) - getEffectivePrice(b);
        return discB - discA;
      });
    }

    return list;
  }, [products, selectedCategoryFilter, onlyInStock, query, sortMode]);

  const handleOpenProduct = (product: ProductDto) => {
    navigation.navigate(ROUTES.PRODUCT_DETAIL, { product });
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Kategoriler"
        subtitle={`${filteredProducts.length} ürün listeleniyor`}
        variant="primary"
        rightAction={
          <TouchableOpacity
            onPress={() => navigation.navigate(ROUTES.SEARCH)}
            style={styles.headerSearchBtn}
          >
            <Ionicons name="search" size={18} color={COLORS.white} />
          </TouchableOpacity>
        }
      />

      {/* Category Filter Strip */}
      <View style={styles.filterHeaderBox}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
        >
          <CategoryCard
            id="all"
            name="Tümü"
            count={products.length}
            variant="pill"
            isSelected={!selectedCategoryFilter}
            onPress={() => navigateToCategory(null)}
          />
          {categories.map((cat) => {
            const selected =
              selectedCategoryFilter?.toLowerCase() === cat.name.toLowerCase() ||
              selectedCategoryFilter?.toLowerCase() === cat.id.toLowerCase();
            return (
              <CategoryCard
                key={cat.id}
                id={cat.id}
                name={cat.name}
                count={categoryCounts[cat.name] ?? categoryCounts[cat.id]}
                variant="pill"
                isSelected={selected}
                onPress={() => navigateToCategory(selected ? null : cat.name)}
              />
            );
          })}
        </ScrollView>

        {/* Inline Quick Search + Sort Chips */}
        <View style={styles.searchWrap}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder={
              selectedCategoryFilter
                ? `${selectedCategoryFilter} içinde ara...`
                : "Kategorilerde ürün ara..."
            }
            variant="light"
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sortRow}
        >
          {(
            [
              { key: "default", label: "Önerilen", icon: "sparkles-outline" },
              { key: "price_asc", label: "En Düşük Fiyat", icon: "arrow-up-outline" },
              { key: "price_desc", label: "En Yüksek Fiyat", icon: "arrow-down-outline" },
              { key: "discount", label: "İndirim Oranı", icon: "pricetag-outline" },
            ] as const
          ).map((chip) => {
            const active = sortMode === chip.key;
            return (
              <TouchableOpacity
                key={chip.key}
                onPress={() => setSortMode(chip.key)}
                style={[styles.sortChip, active && styles.sortChipActive]}
              >
                <Ionicons
                  name={chip.icon}
                  size={13}
                  color={active ? COLORS.primary : COLORS.textSecondary}
                />
                <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                  {chip.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            onPress={() => setOnlyInStock((v) => !v)}
            style={[styles.sortChip, onlyInStock && styles.sortChipActive]}
          >
            <Ionicons
              name={onlyInStock ? "checkbox" : "square-outline"}
              size={14}
              color={onlyInStock ? COLORS.primary : COLORS.textSecondary}
            />
            <Text style={[styles.sortChipText, onlyInStock && styles.sortChipTextActive]}>
              Stoktakiler
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={{ paddingTop: SPACING.md }}>
          <ProductGridSkeleton count={6} />
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          numColumns={2}
          keyExtractor={(item) => item.id}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[
            styles.listContent,
            totalItems > 0 && { paddingBottom: 110 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={handleOpenProduct}
              onAuthRequired={() => navigation.navigate(ROUTES.LOGIN)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title="Ürün Bulunamadı"
              description="Seçtiğiniz kategori veya arama kriterlerine uygun ürün bulunamadı."
              actionTitle="Filtreleri Temizle"
              onAction={() => {
                navigateToCategory(null);
                setQuery("");
                setSortMode("default");
                setOnlyInStock(false);
              }}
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
  headerSearchBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  filterHeaderBox: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  categoryScroll: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  searchWrap: {
    paddingHorizontal: SPACING.md,
    marginTop: 4,
  },
  sortRow: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 8,
  },
  sortChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    gap: 5,
  },
  sortChipActive: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  sortChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  sortChipTextActive: {
    color: COLORS.primary,
    fontWeight: "700",
  },
  gridRow: {
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
  },
  listContent: {
    paddingTop: SPACING.md,
    paddingBottom: 32,
  },
});
