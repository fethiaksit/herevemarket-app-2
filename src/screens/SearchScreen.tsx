import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ProductCard } from "../components/product/ProductCard";
import { EmptyState } from "../components/ui/EmptyState";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { SearchBar } from "../components/ui/SearchBar";
import { ProductGridSkeleton } from "../components/ui/Skeleton";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import { getProducts, ProductDto } from "../services/api/products";
import { useCatalog } from "../store/CatalogStore";
import { COLORS, RADIUS, SPACING } from "../theme";
import { getEffectivePrice } from "../utils/getEffectivePrice";

type Props = NativeStackScreenProps<MainStackParamList, typeof ROUTES.SEARCH>;
type SortKey = "relevance" | "price_asc" | "price_desc";
type PriceFilterKey = "all" | "under_50" | "50_200" | "over_200";

export default function SearchScreen({ navigation, route }: Props) {
  const {
    products: cachedProducts,
    categories,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
  } = useCatalog();

  const [query, setQuery] = useState(route.params?.initialQuery ?? "");
  const [debouncedQuery, setDebouncedQuery] = useState(route.params?.initialQuery ?? "");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    route.params?.initialCategory ?? null
  );
  const [priceFilter, setPriceFilter] = useState<PriceFilterKey>("all");
  const [sortBy, setSortBy] = useState<SortKey>("relevance");
  const [remoteResults, setRemoteResults] = useState<ProductDto[] | null>(null);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const lastSearchedTermRef = useRef<string>("");

  // 350ms Debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  // Trigger remote search only when debouncedQuery has >= 2 chars and differs from previous call
  useEffect(() => {
    const term = debouncedQuery;
    if (term.length < 2) {
      setRemoteResults(null);
      setSearchingRemote(false);
      return;
    }

    if (lastSearchedTermRef.current === term) {
      return;
    }
    lastSearchedTermRef.current = term;

    let cancelled = false;
    setSearchingRemote(true);

    getProducts({ search: term, limit: 30 })
      .then((res) => {
        if (cancelled) return;
        setRemoteResults(res.items);
      })
      .catch(() => {
        if (cancelled) return;
        setRemoteResults(null);
      })
      .finally(() => {
        if (!cancelled) setSearchingRemote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  const results = useMemo(() => {
    const basePool =
      remoteResults && remoteResults.length > 0 ? remoteResults : cachedProducts;
    let list = [...basePool];

    if (debouncedQuery.length > 0) {
      const q = debouncedQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q)) ||
          (p.category || []).some((c) => c.toLowerCase().includes(q))
      );
    }

    if (selectedCategory) {
      const catLower = selectedCategory.toLowerCase();
      list = list.filter((p) =>
        (p.category || []).some((c) => c.toLowerCase() === catLower)
      );
    }

    if (priceFilter === "under_50") {
      list = list.filter((p) => getEffectivePrice(p) <= 50);
    } else if (priceFilter === "50_200") {
      list = list.filter((p) => {
        const pr = getEffectivePrice(p);
        return pr > 50 && pr <= 200;
      });
    } else if (priceFilter === "over_200") {
      list = list.filter((p) => getEffectivePrice(p) > 200);
    }

    if (sortBy === "price_asc") {
      list.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
    }

    return list;
  }, [remoteResults, cachedProducts, debouncedQuery, selectedCategory, priceFilter, sortBy]);

  const handleOpenProduct = (product: ProductDto) => {
    if (query.trim().length >= 2) {
      addRecentSearch(query.trim());
    }
    navigation.navigate(ROUTES.PRODUCT_DETAIL, { product });
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Ürün Ara" showBack variant="primary" />

      <View style={styles.topSearchPanel}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          onSubmit={() => {
            if (query.trim().length >= 2) addRecentSearch(query.trim());
          }}
          autoFocus
          placeholder="Ürün, marka veya kategori ara..."
        />

        {/* Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          <TouchableOpacity
            onPress={() => setSelectedCategory(null)}
            style={[styles.chip, !selectedCategory && styles.chipActive]}
          >
            <Text style={[styles.chipText, !selectedCategory && styles.chipTextActive]}>
              Tüm Kategoriler
            </Text>
          </TouchableOpacity>
          {categories.map((cat) => {
            const active = selectedCategory === cat.name;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setSelectedCategory(active ? null : cat.name)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Price & Sort Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          {(
            [
              { key: "all", label: "Tüm Fiyatlar" },
              { key: "under_50", label: "0 - 50 ₺" },
              { key: "50_200", label: "50 - 200 ₺" },
              { key: "over_200", label: "200 ₺+" },
            ] as const
          ).map((pf) => {
            const active = priceFilter === pf.key;
            return (
              <TouchableOpacity
                key={pf.key}
                onPress={() => setPriceFilter(pf.key)}
                style={[styles.subChip, active && styles.subChipActive]}
              >
                <Text style={[styles.subChipText, active && styles.subChipTextActive]}>
                  {pf.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            onPress={() =>
              setSortBy((prev) =>
                prev === "relevance"
                  ? "price_asc"
                  : prev === "price_asc"
                  ? "price_desc"
                  : "relevance"
              )
            }
            style={[styles.subChip, sortBy !== "relevance" && styles.subChipActive]}
          >
            <Ionicons
              name="swap-vertical-outline"
              size={13}
              color={sortBy !== "relevance" ? COLORS.primary : COLORS.textSecondary}
            />
            <Text
              style={[
                styles.subChipText,
                sortBy !== "relevance" && styles.subChipTextActive,
              ]}
            >
              {sortBy === "price_asc"
                ? "Fiyat: Artan"
                : sortBy === "price_desc"
                ? "Fiyat: Azalan"
                : "Sırala"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Recent Searches when query is empty */}
      {query.trim().length === 0 && recentSearches.length > 0 ? (
        <View style={styles.recentBox}>
          <View style={styles.recentHeader}>
            <Text style={styles.recentTitle}>Son Aramalar</Text>
            <TouchableOpacity onPress={clearRecentSearches}>
              <Text style={styles.clearText}>Temizle</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.recentTagsWrap}>
            {recentSearches.map((term) => (
              <View key={term} style={styles.recentTag}>
                <TouchableOpacity
                  onPress={() => setQuery(term)}
                  style={styles.recentTagTouch}
                >
                  <Ionicons name="time-outline" size={14} color={COLORS.textSecondary} />
                  <Text style={styles.recentTagText}>{term}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => removeRecentSearch(term)}>
                  <Ionicons name="close" size={14} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {searchingRemote ? (
        <View style={{ paddingTop: SPACING.md }}>
          <ProductGridSkeleton count={4} />
        </View>
      ) : (
        <FlatList
          data={results}
          numColumns={2}
          keyExtractor={(item) => item.id}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.listContent}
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
              title="Sonuç Bulunamadı"
              description={`"${query}" aramasına veya seçili filtrelere uygun ürün bulunamadı.`}
              actionTitle="Filtreleri Sıfırla"
              onAction={() => {
                setQuery("");
                setSelectedCategory(null);
                setPriceFilter("all");
                setSortBy("relevance");
              }}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topSearchPanel: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  filterStrip: {
    paddingTop: 10,
    paddingBottom: 4,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.text,
  },
  chipTextActive: {
    color: COLORS.white,
    fontWeight: "700",
  },
  subChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    gap: 4,
  },
  subChipActive: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  subChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  subChipTextActive: {
    color: COLORS.primary,
    fontWeight: "700",
  },
  recentBox: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  recentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  recentTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textSecondary,
  },
  clearText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.campaign,
  },
  recentTagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  recentTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  recentTagTouch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  recentTagText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.text,
  },
  gridRow: {
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
  },
  listContent: {
    paddingTop: SPACING.md,
    paddingBottom: 40,
  },
});
