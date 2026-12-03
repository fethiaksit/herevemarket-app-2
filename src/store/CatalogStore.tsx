import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getEnvScopedStorageKey } from "../config/env";
import { useAuth } from "../context/AuthContext";
import { Address } from "../types";
import { getAddresses } from "../services/api/addresses";
import { CategoryDto, getCategories } from "../services/api/categories";
import {
  CampaignDto,
  getActiveCampaigns,
  getActiveSliders,
  SliderItemDto,
} from "../services/api/marketing";
import { getProducts, ProductDto } from "../services/api/products";
import { getProductPricingMeta } from "../utils/productHelpers";

export type ActiveTab = "home" | "categories" | "campaigns" | "cart" | "account";

type CatalogContextValue = {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedCategoryFilter: string | null;
  navigateToCategory: (categoryNameOrId: string | null) => void;
  products: ProductDto[];
  campaignProducts: ProductDto[];
  popularProducts: ProductDto[];
  newProducts: ProductDto[];
  categories: CategoryDto[];
  sliders: SliderItemDto[];
  activeCampaigns: CampaignDto[];
  addresses: Address[];
  selectedAddress: Address | null;
  setSelectedAddressId: (id: string) => void;
  refreshAddresses: () => Promise<Address[]>;
  recentSearches: string[];
  addRecentSearch: (term: string) => void;
  removeRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;
  isLoading: boolean;
  isRefreshing: boolean;
  isFetchingMore: boolean;
  error: string | null;
  refreshCatalog: () => Promise<void>;
  loadMoreProducts: () => Promise<void>;
  getProductById: (id: string) => ProductDto | undefined;
};

const CatalogContext = createContext<CatalogContextValue | undefined>(undefined);

const RECENT_SEARCHES_KEY = getEnvScopedStorageKey("herevemarket_recent_searches");

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [sliders, setSliders] = useState<SliderItemDto[]>([]);
  const [activeCampaigns, setActiveCampaigns] = useState<CampaignDto[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressIdState] = useState<string>("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [canFetchMore, setCanFetchMore] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inFlightInitialRef = useRef(false);

  // Load recent searches
  useEffect(() => {
    AsyncStorage.getItem(RECENT_SEARCHES_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter((s): s is string => typeof s === "string" && s.trim().length > 0).slice(0, 10));
        }
      })
      .catch(() => {});
  }, []);

  const persistRecentSearches = useCallback((next: string[]) => {
    setRecentSearches(next);
    AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const addRecentSearch = useCallback(
    (term: string) => {
      const cleaned = term.trim();
      if (cleaned.length < 2) return;
      setRecentSearches((prev) => {
        const next = [cleaned, ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase())].slice(0, 8);
        AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    []
  );

  const removeRecentSearch = useCallback(
    (term: string) => {
      const next = recentSearches.filter((item) => item !== term);
      persistRecentSearches(next);
    },
    [recentSearches, persistRecentSearches]
  );

  const clearRecentSearches = useCallback(() => {
    persistRecentSearches([]);
  }, [persistRecentSearches]);

  const refreshAddresses = useCallback(async () => {
    if (!token) {
      setAddresses([]);
      setSelectedAddressIdState("");
      return [];
    }
    try {
      const list = await getAddresses(token);
      setAddresses(list);
      const defaultAddr = list.find((a) => a.isDefault) ?? list[0];
      if (defaultAddr) {
        setSelectedAddressIdState((prev) => (prev && list.some((a) => a.id === prev) ? prev : defaultAddr.id));
      }
      return list;
    } catch {
      return [];
    }
  }, [token]);

  useEffect(() => {
    refreshAddresses();
  }, [refreshAddresses]);

  const loadCatalogData = useCallback(async (isPullRefresh = false) => {
    if (inFlightInitialRef.current) return;
    inFlightInitialRef.current = true;
    if (isPullRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const [productsResult, categoriesResult, slidersResult, campaignsResult] = await Promise.all([
        getProducts({ page: 1, limit: 24 }),
        getCategories().catch(() => [] as CategoryDto[]),
        getActiveSliders().catch(() => [] as SliderItemDto[]),
        getActiveCampaigns().catch(() => [] as CampaignDto[]),
      ]);

      setSliders(slidersResult || []);
      setActiveCampaigns(campaignsResult || []);

      const fetchedProducts = productsResult.items;
      setProducts(fetchedProducts);
      setPage(1);
      setTotalPages(productsResult.pagination?.totalPages ?? null);
      setCanFetchMore(
        productsResult.pagination
          ? 1 < productsResult.pagination.totalPages
          : fetchedProducts.length >= 24
      );

      // Build categories from backend or derive from real products if backend /categories is empty
      const activeCategories = (categoriesResult || []).filter((c) => c.isActive !== false);
      if (activeCategories.length > 0) {
        setCategories(activeCategories);
      } else {
        const derivedNames = Array.from(
          new Set(
            fetchedProducts.flatMap((p) => (Array.isArray(p.category) ? p.category : [])).filter(Boolean)
          )
        );
        setCategories(
          derivedNames.map((name) => ({
            id: name,
            name,
            isActive: true,
            createdAt: "",
          }))
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Veriler yüklenirken bir hata oluştu.";
      setError(message);
      setCanFetchMore(false);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      inFlightInitialRef.current = false;
    }
  }, []);

  useEffect(() => {
    loadCatalogData(false);
  }, [loadCatalogData]);

  const refreshCatalog = useCallback(async () => {
    await Promise.all([loadCatalogData(true), refreshAddresses()]);
  }, [loadCatalogData, refreshAddresses]);

  const loadMoreProducts = useCallback(async () => {
    if (isLoading || isRefreshing || isFetchingMore || !canFetchMore) return;
    if (totalPages != null && page >= totalPages) return;

    setIsFetchingMore(true);
    try {
      const nextPage = page + 1;
      const res = await getProducts({ page: nextPage, limit: 24 });
      if (!res.items.length) {
        setCanFetchMore(false);
        return;
      }

      setProducts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const uniqueNew = res.items.filter((item) => !existingIds.has(item.id));
        if (uniqueNew.length === 0) {
          setCanFetchMore(false);
          return prev;
        }
        return [...prev, ...uniqueNew];
      });
      setPage(nextPage);
      if (res.pagination) {
        setTotalPages(res.pagination.totalPages);
        setCanFetchMore(nextPage < res.pagination.totalPages);
      } else if (res.items.length < 24) {
        setCanFetchMore(false);
      }
    } catch {
      setCanFetchMore(false);
    } finally {
      setIsFetchingMore(false);
    }
  }, [isLoading, isRefreshing, isFetchingMore, canFetchMore, totalPages, page]);

  // Real campaign products only — no fake discounts
  const campaignProducts = useMemo(
    () => products.filter((p) => getProductPricingMeta(p).isCampaignProduct),
    [products]
  );

  const popularProducts = useMemo(
    () => products.filter((p) => p.inStock && p.stock > 0).slice(0, 8),
    [products]
  );

  const newProducts = useMemo(
    () => [...products].filter((p) => p.inStock && p.stock > 0).reverse().slice(0, 6),
    [products]
  );

  const selectedAddress = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) ?? addresses.find((a) => a.isDefault) ?? addresses[0] ?? null,
    [addresses, selectedAddressId]
  );

  const navigateToCategory = useCallback((categoryNameOrId: string | null) => {
    setSelectedCategoryFilter(categoryNameOrId);
    setActiveTab("categories");
  }, []);

  const getProductById = useCallback(
    (id: string) => products.find((p) => p.id === id),
    [products]
  );

  const value = useMemo<CatalogContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      selectedCategoryFilter,
      navigateToCategory,
      products,
      campaignProducts,
      popularProducts,
      newProducts,
      categories,
      sliders,
      activeCampaigns,
      addresses,
      selectedAddress,
      setSelectedAddressId: setSelectedAddressIdState,
      refreshAddresses,
      recentSearches,
      addRecentSearch,
      removeRecentSearch,
      clearRecentSearches,
      isLoading,
      isRefreshing,
      isFetchingMore,
      error,
      refreshCatalog,
      loadMoreProducts,
      getProductById,
    }),
    [
      activeTab,
      selectedCategoryFilter,
      navigateToCategory,
      products,
      campaignProducts,
      popularProducts,
      newProducts,
      categories,
      sliders,
      activeCampaigns,
      addresses,
      selectedAddress,
      refreshAddresses,
      recentSearches,
      addRecentSearch,
      removeRecentSearch,
      clearRecentSearches,
      isLoading,
      isRefreshing,
      isFetchingMore,
      error,
      refreshCatalog,
      loadMoreProducts,
      getProductById,
    ]
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error("useCatalog must be used within CatalogProvider");
  }
  return ctx;
}
