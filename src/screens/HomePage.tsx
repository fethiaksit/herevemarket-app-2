import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TouchableOpacity,
  Image,
  Animated,
  PanResponder,
  Dimensions,
  Alert,
  Linking,
  StatusBar,
  SafeAreaView,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

// --- IMPORT ---
import { ProductDetailScreen } from "./ProductDetailScreen";

// --- HOOKS / UTILS / API ---
import { useCart } from "../hooks/useCart";
import { mobileMoneyCents } from "../utils/centralCatalog";
import { formatPrice } from "../utils/cartPrice";
import { getEffectivePrice } from "../utils/getEffectivePrice";
import { buildImageUrl } from "../utils/buildImageUrl";
import { ProductImage } from "../components/ProductImage";
import { getProductById, getProducts } from "../services/api/products";
import { getCategories, CategoryDto } from "../services/api/categories";
import { createAddress, deleteAddress, getAddresses, updateAddress } from "../services/api/addresses";
import { normalizeApiError } from "../services/api/client";
import { submitOrder } from "../services/api/orders";
import { useAuth } from "../context/AuthContext";
import { useFavorites } from "../context/FavoritesContext";
import { ROUTES } from "../navigation/routes";
import { tokenStorage } from "../services/auth/tokenStorage";

// --- TYPES / STYLES / CONSTANTS ---
import { Address, AuthOrderPayload, GuestOrderPayload } from "../types";
import { styles } from "./styles";
import { THEME } from "../constants/theme";
import {
  CAMPAIGN_CATEGORY_ID,
  dailyDeals,
  initialAddresses,
  initialPaymentMethods,
  markalar,
  placeholderImage,
  ensureCampaignCategory,
} from "../constants/mockData";
import { LEGAL_URLS } from "../constants/legalUrls";
import { CartLineItem, LegalUrlKey, PaymentMethod, Product, Screen } from "../types/home";

// --- SCREENS ---
import CartSheetContent from "../components/CartSheetContent";
import AddressScreen from "./flow/AddressScreen";
import GuestAddressScreen from "./flow/GuestAddressScreen";
import PaymentScreen from "./flow/PaymentScreen";
import AddAddressScreen from "./flow/AddAddressScreen";
import AddCardScreen from "./flow/AddCardScreen";
import SummaryScreen from "./flow/SummaryScreen";
import SuccessScreen from "./flow/SuccessScreen";

// --- HOME COMPONENTS ---
import HomeHeader from "./home/HomeHeader";
import HomeSlider from "./home/HomeSlider";
import BrandScroller from "./home/BrandScroller";
import AuthGateSheet from "../components/AuthGateSheet";
import BottomSheetModal from "../components/BottomSheetModal";

const buildGuestOrderPayload = (
  cartDetails: CartLineItem[],
  address: Address,
  payment: PaymentMethod
): GuestOrderPayload => ({
  items: cartDetails
    .map(({ product, quantity, unitPrice }) => ({
      productId: String(product.id || "").trim(),
      name: String(product.name || "").trim(),
      quantity: Number(quantity),
      price: Number(unitPrice),
    }))
    .filter((item) => item.productId && item.name && Number.isFinite(item.price) && Number.isFinite(item.quantity) && item.quantity > 0),
  totalPrice: Number(
    cartDetails.reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0), 0)
  ),
  customer: {
    title: String(address.title || "").trim(),
    detail: String(address.detail || "").trim(),
    note: String(address.note || "").trim(),
  },
  paymentMethod: {
    id: String(payment.id || "").trim(),
    label: String(payment.label || "").trim(),
  },
});

const buildAuthOrderPayload = (cartDetails: CartLineItem[], address: Address, payment: PaymentMethod): AuthOrderPayload => ({
  items: cartDetails
    .map(({ product, quantity, unitPrice }) => ({
      productId: String(product.id || "").trim(),
      name: String(product.name || "").trim(),
      price: Number(unitPrice),
      quantity: Number(quantity),
    }))
    .filter((item) => item.productId && item.name && Number.isFinite(item.price) && Number.isFinite(item.quantity) && item.quantity > 0),
  totalPrice: Number(
    cartDetails.reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0), 0)
  ),
  customer: {
    title: String(address.title || "").trim(),
    detail: String(address.detail || "").trim(),
    note: String(address.note || "").trim(),
  },
  paymentMethod: {
    id: String(payment.id || "").trim(),
    label: String(payment.label || "").trim(),
  },
});

export default function HomePage() {
  const navigation = useNavigation<any>();
  const { user, token, authChecked, isGuest, logout } = useAuth();
  const { cart, increase, decrease, getQuantity, clearCart, remapProductId } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();

  const [activeScreen, setActiveScreen] = useState<Screen>("home");
  const [items, setItems] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [isLoadingFirst, setIsLoadingFirst] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canFetchMoreWithoutPagination, setCanFetchMoreWithoutPagination] = useState(true);

  const products = items;
  const [cartProducts,setCartProducts]=useState<Record<string,Product>>({});
  useEffect(()=>{
    // Keep cart snapshots and the current page, not an unbounded second catalog.
    setCartProducts(prev=>({
      ...Object.fromEntries(cart.filter(i=>prev[i.productId]).map(i=>[i.productId,prev[i.productId]])),
      ...Object.fromEntries(items.map(p=>[p.id,p])),
    }));
  },[items,cart]);
  useEffect(()=>{
    let active=true;
    const missing=cart.filter(i=>!cartProducts[i.productId]);
    if(!missing.length)return;
    (async()=>{
      const resolved:{oldId:string;product:Product}[]=[];
      for(let offset=0;offset<missing.length;offset+=4){
        const batch=await Promise.all(missing.slice(offset,offset+4).map(async item=>{
          try{return {oldId:item.productId,product:await getProductById(item.productId)};}
          catch{return null;}
        }));
        if(!active)return;
        for(const entry of batch)if(entry)resolved.push(entry);
      }
      if(!active || !resolved.length)return;
      setCartProducts(prev=>({...prev,...Object.fromEntries(resolved.map(r=>[r.product.id,r.product]))}));
      for(const r of resolved)if(r.oldId!==r.product.id)remapProductId(r.oldId,r.product.id);
    })();
    return ()=>{active=false;};
  },[cart,cartProducts,remapProductId]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(CAMPAIGN_CATEGORY_ID);

  // ✅ Arama state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => { const timer=setTimeout(()=>setDebouncedSearch(searchQuery.trim()),350); return ()=>clearTimeout(timer); },[searchQuery]);
  const catalogGeneration=useRef(0);

  // Detay sayfası state'leri
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [previousScreen, setPreviousScreen] = useState<Screen>("home");

  // Diğer State'ler
  const [addresses, setAddresses] = useState<Address[]>(initialAddresses);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(initialPaymentMethods);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(initialAddresses[0]?.id ?? "");
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>(initialPaymentMethods[0]?.id ?? "");
  const [orderId, setOrderId] = useState<string>("");
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [addressSubmitLoading, setAddressSubmitLoading] = useState(false);
  const [guestAddress, setGuestAddress] = useState({ title: "", detail: "", note: "" });
  const [guestInfo, setGuestInfo] = useState({ fullName: "", phone: "", email: "" });
  const [guestErrors, setGuestErrors] = useState<{ fullName?: string; phone?: string; detail?: string }>({});
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [showAuthGate, setShowAuthGate] = useState(false);
  const [showCartSheet, setShowCartSheet] = useState(false);
  const [checkoutAccessToken, setCheckoutAccessToken] = useState<string | null>(null);

  const [, setActiveDealIndex] = useState(0);
  const [isInteractingWithBrands, setIsInteractingWithBrands] = useState(false);
  const sliderRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const sliderAutoplayRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const productListRef = useRef<FlatList<Product> | null>(null);
  const productListOffset = useRef(0);

  const { width } = Dimensions.get("window");
  const insets = useSafeAreaInsets();
  const sliderItemWidth = width * 0.86;
  const sliderGap = 12;
  const sliderSidePeek = (width - sliderItemWidth) / 2;
  const sliderSnapInterval = sliderItemWidth + sliderGap;

  const handleApiError = useCallback(
    async (error: unknown, title: string) => {
      const normalized = normalizeApiError(error);

      if (normalized.status === 401) {
        Alert.alert("Oturum", "Oturum süreniz doldu. Lütfen tekrar giriş yapın.");
        await logout();
        navigation.navigate(ROUTES.LOGIN);
        return;
      }

      if (normalized.status === 400) {
        Alert.alert(title, "İstek doğrulanamadı. Lütfen bilgilerinizi kontrol edip tekrar deneyin.");
        return;
      }

      if (normalized.status === 0) {
        Alert.alert(title, "İnternet bağlantınızı kontrol edip tekrar deneyin.");
        return;
      }

      Alert.alert(title, normalized.message || "İşlem sırasında bir hata oluştu.");
    },
    [logout, navigation]
  );

  const fetchPage = useCallback(
    async (nextPage: number) => {
      return getProducts({
        page: nextPage,
        limit,
        search: debouncedSearch || undefined,
        category: selectedCategoryId && selectedCategoryId !== CAMPAIGN_CATEGORY_ID ? selectedCategoryId : undefined,
        campaign: selectedCategoryId === CAMPAIGN_CATEGORY_ID && !debouncedSearch,
      });
    },
    [limit, selectedCategoryId, debouncedSearch]
  );

  const loadFirstPage = useCallback(async () => {
    const generation=++catalogGeneration.current;
    setItems([]);
    try {
      setError(null);
      const response = await fetchPage(1);
      if (generation!==catalogGeneration.current) return;
      const firstItems = response.items;
      setItems(firstItems);
      setPage(1);
      setTotalPages(response.pagination?.totalPages ?? null);
      setCanFetchMoreWithoutPagination(true);
    } catch (e) {
      if (generation!==catalogGeneration.current) return;
      const message = e instanceof Error ? e.message : "Ürünler alınamadı.";
      setError(message);
      setItems([]);
      setPage(1);
      setTotalPages(1);
      setCanFetchMoreWithoutPagination(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    (async () => {
      setIsLoadingFirst(true);
      try {
        await loadFirstPage();
      } catch (error) {
        console.error("[Home] first page load failed", error);
      } finally {
        setIsLoadingFirst(false);
      }
    })();
  }, [loadFirstPage]);

  useEffect(() => {
    if (!authChecked) {
      return;
    }

    setShowAuthGate(!user);
  }, [authChecked, user]);

  const handleAuthGateLogin = useCallback(async () => {
    setShowAuthGate(false);
    await logout();
    navigation.navigate(ROUTES.LOGIN);
  }, [logout, navigation]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing || isLoadingFirst || isFetchingMore) return;
    setIsRefreshing(true);
    try {
      await loadFirstPage();
    } catch (error) {
      console.error("[Home] refresh failed", error);
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, isLoadingFirst, isFetchingMore, loadFirstPage]);

  const fetchMore = useCallback(async () => {
    if (isFetchingMore || isLoadingFirst || isRefreshing) return;
    if (totalPages !== null && page >= totalPages) return;
    if (totalPages === null && !canFetchMoreWithoutPagination) return;

    const generation=catalogGeneration.current;
    const nextPage = page + 1;
    setIsFetchingMore(true);

    try {
      const response = await fetchPage(nextPage);
      if (generation!==catalogGeneration.current) return;
      const nextItems = response.items;

      setItems((prev) => [...prev, ...nextItems]);
      setPage(nextPage);
      setError(null);

      if (response.pagination) {
        setTotalPages(response.pagination.totalPages);
      } else if (nextItems.length === 0) {
        setCanFetchMoreWithoutPagination(false);
      }
    } catch (e) {
      if (generation!==catalogGeneration.current) return;
      const message = e instanceof Error ? e.message : "Daha fazla ürün alınamadı.";
      setError(message);
    } finally {
      setIsFetchingMore(false);
    }
  }, [
    isFetchingMore,
    isLoadingFirst,
    isRefreshing,
    totalPages,
    page,
    canFetchMoreWithoutPagination,
    fetchPage,
  ]);

  const loadAddresses = useCallback(async (accessToken: string | null) => {
    if (!accessToken) {
      setAddresses([]);
      setSelectedAddressId("");
      return;
    }
    setAddressesLoading(true);
    try {
      const data = await getAddresses(accessToken);
      const safeData = Array.isArray(data) ? data : [];
      setAddresses(safeData);
      const defaultAddress = safeData.find((address) => address.isDefault) ?? safeData[0];
      setSelectedAddressId(defaultAddress?.id ?? "");
    } catch (error) {
      await handleApiError(error, "Adresler");
      console.error("[Home] load addresses failed", error);
    } finally {
      setAddressesLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    if (activeScreen === "address" && checkoutAccessToken) {
      loadAddresses(checkoutAccessToken);
    }
  }, [activeScreen, checkoutAccessToken, loadAddresses]);

  useEffect(() => {
    if (!checkoutAccessToken) {
      setAddresses([]);
      setSelectedAddressId("");
    }
  }, [checkoutAccessToken]);

  // Categories
  useEffect(() => {
    (async () => {
      try {
        setCategoriesLoading(true);
        const data = await getCategories();
        const active = (data || []).filter((c) => c.isActive);
        setCategories(ensureCampaignCategory(active));
      } catch {
        setCategories(ensureCampaignCategory([]));
      } finally {
        setCategoriesLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedCategoryId && categories.length) setSelectedCategoryId(CAMPAIGN_CATEGORY_ID);
  }, [categories, selectedCategoryId]);

  const clearSliderAutoplay = useCallback(() => {
    if (sliderAutoplayRef.current) {
      clearInterval(sliderAutoplayRef.current);
      sliderAutoplayRef.current = null;
    }
  }, []);

  const startSliderAutoplay = useCallback(() => {
    clearSliderAutoplay();

    if (dailyDeals.length <= 1) return;

    sliderAutoplayRef.current = setInterval(() => {
      setActiveDealIndex((prev) => {
        const isLastSlide = prev >= dailyDeals.length - 1;
        const nextIndex = isLastSlide ? 0 : prev + 1;

        sliderRef.current?.scrollTo({ x: nextIndex * sliderSnapInterval, animated: !isLastSlide });

        if (isLastSlide) {
          sliderRef.current?.scrollTo({ x: 0, animated: false });
        }

        return nextIndex;
      });
    }, 4000);
  }, [clearSliderAutoplay, sliderSnapInterval]);

  useEffect(() => {
    startSliderAutoplay();
    return clearSliderAutoplay;
  }, [startSliderAutoplay, clearSliderAutoplay]);

  const resetSliderAutoplay = useCallback(() => {
    startSliderAutoplay();
  }, [startSliderAutoplay]);

  // Filtreleme
  const selectedCategory = useMemo(
    () => categories.find((c) => String(c.id) === String(selectedCategoryId)),
    [categories, selectedCategoryId]
  );

  const handleCategorySwipe = useCallback((direction: "next" | "prev") => {
    if (activeScreen !== "category" || !selectedCategoryId || categories.length === 0) return;

    const currentIndex = categories.findIndex((c) => String(c.id) === String(selectedCategoryId));
    if (currentIndex < 0) return;

    const nextIndex = direction === "next"
      ? Math.min(currentIndex + 1, categories.length - 1)
      : Math.max(currentIndex - 1, 0);

    if (nextIndex === currentIndex) return;
    setSelectedCategoryId(categories[nextIndex]?.id ?? null);
    setSearchQuery("");
    productListRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [activeScreen, categories, selectedCategoryId]);

  const categorySwipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (activeScreen !== "category") return false;
          const isHorizontalSwipe = Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
          return isHorizontalSwipe && Math.abs(gestureState.dx) > 18;
        },
        onPanResponderRelease: (_, gestureState) => {
          if (activeScreen !== "category") return;
          if (gestureState.dx <= -40) handleCategorySwipe("next");
          if (gestureState.dx >= 40) handleCategorySwipe("prev");
        },
      }),
    [activeScreen, handleCategorySwipe]
  );

  const campaignProducts = useMemo(
    () => products.filter((product) => product.isCampaign && product.inStock && product.stock > 0),
    [products]
  );

  const selectedCategoryProducts = useMemo(() => {
    if (!selectedCategoryId) return [];
    if (selectedCategoryId === CAMPAIGN_CATEGORY_ID) return campaignProducts;

    return products.filter((product) => {
      const productCategoryIds = [...(product.category || []), ...(product.categoryIds || [])].map(String);
      return (
        productCategoryIds.includes(String(selectedCategoryId)) ||
        (selectedCategory && productCategoryIds.includes(String(selectedCategory.name)))
      );
    });
  }, [products, selectedCategoryId, selectedCategory, campaignProducts]);

  const isCategoryScreen = activeScreen === "category";

  // ✅ Arama yoksa: mevcut ekran mantığı (kampanya / kategori)
  // ✅ Arama varsa: TÜM ürünlerde arama
  const displayProductsBase = isCategoryScreen ? selectedCategoryProducts : campaignProducts;

  const displayProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return displayProductsBase;

    const categoryNameById = new Map<string, string>();
    categories.forEach((c) => categoryNameById.set(String(c.id), (c.name || "").toLowerCase()));

    return products.filter((p) => {
      const name = (p.name || "").toLowerCase();
      const brand = (p.brand || "").toLowerCase();
      const desc = (p.description || "").toLowerCase();

      const rawCats = [...(p.category || []), ...(p.categoryIds || [])].map(String);
      const catNames = rawCats
        .map((x) => categoryNameById.get(x) || x.toLowerCase())
        .join(" ");

      return name.includes(q) || brand.includes(q) || desc.includes(q) || catNames.includes(q) || (p.barcode || "").toLowerCase().includes(q);
    });
  }, [searchQuery, displayProductsBase, products, categories]);

  const pageTitle = isCategoryScreen ? (selectedCategory?.name || "Ürünler") : "Kampanyalı Fırsatlar";

  useEffect(() => {
    if (activeScreen === "home" || activeScreen === "category") {
      requestAnimationFrame(() => {
        productListRef.current?.scrollToOffset({ offset: productListOffset.current, animated: false });
      });
    }
  }, [activeScreen]);

  // Sepet
  const cartDetails = useMemo(
    () =>
      cart
        .map((item) => {
          const p = cartProducts[item.productId];
          return p
            ? { product: p, quantity: item.quantity, unitPrice: item.unitPrice, title: item.title }
            : null;
        })
        .filter(Boolean) as CartLineItem[],
    [cart, cartProducts]
  );

  const cartTotal = useMemo(
    () => cartDetails.reduce((sum, item) => sum + mobileMoneyCents(item.unitPrice) * item.quantity, 0) / 100,
    [cartDetails]
  );

  const isOutOfStock = useCallback((product: Product) => !product.inStock || product.stock < 1, []);

  const handleIncrease = useCallback(
    async (productId: string) => {
      if (isAddingToCart) {
        console.log("[CART][ADD] return", { reason: "done" });
        return;
      }

      setIsAddingToCart(true);
      try {
        const storedToken = await tokenStorage.getAccessToken();
        const accessToken = token || storedToken;
        const hasToken = !!accessToken;

        console.log("[CART][ADD] start", { hasToken });
        console.log("[CART][ADD] tokenOptional", { hasToken });

        const product = products.find((item) => item.id === productId);
        if (!product) {
          Alert.alert("Ürün", "Ürün bilgisi alınamadı.");
          console.log("[CART][ADD] return", { reason: "done" });
          return;
        }

        if (isOutOfStock(product)) {
          Alert.alert("Bu ürün stokta bulunmuyor");
          console.log("[CART][ADD] return", { reason: "done" });
          return;
        }

        if (getQuantity(product.id) >= Math.floor(product.stock)) { Alert.alert("Stok", "Mevcut stok miktarına ulaştınız."); return; }
        increase({
          productId: product.id,
          title: product.name,
          unitPrice: getEffectivePrice(product),
          stock: product.stock,
        });
        console.log("[CART][ADD] added", {
          productId: product.id,
          qty: getQuantity(product.id) + 1,
        });
        console.log("[CART][ADD] return", { reason: "done" });
      } catch (error) {
        console.error("[CART][ADD] error", error);
        Alert.alert("Hata", "Sepete eklenemedi.");
      } finally {
        setIsAddingToCart(false);
        console.log("[CART][ADD] finally");
      }
    },
    [getQuantity, increase, isAddingToCart, isOutOfStock, products, token]
  );

  // Ürün Tıklama
  const handleProductPress = (product: Product) => {
    setSelectedProduct(product);
    setPreviousScreen(activeScreen);
    setActiveScreen("productDetail");
  };

  const handleCloseDetail = () => {
    // Test notu: Ürün detaydan geri dönünce liste aynı offset'te kalıyor.
    setActiveScreen(previousScreen);
    setSelectedProduct(null);
  };

  const handleGoToCartFromDetail = () => {
    // Test notu: "Sepete Git" sonrası ana listeye düşmeden sepet sheet'i direkt açılır.
    setSelectedProduct(null);
    setActiveScreen("home");
    requestAnimationFrame(() => setShowCartSheet(true));
  };

  const handleGoHomeFromDetail = () => {
    setSelectedProduct(null);
    setActiveScreen("home");
    navigation.navigate(ROUTES.HOME);
  };

  // Floating Cart
  const pan = useRef(new Animated.ValueXY({ x: 16, y: Dimensions.get("window").height - 120 })).current;
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
      onPanResponderGrant: () => {
        pan.extractOffset();
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: () => {
        pan.flattenOffset();
      },
    })
  ).current;

  const handleFavoriteToggle = useCallback(async (product: Product) => {
    const result = await toggleFavorite(product, () => setShowAuthGate(true));
    if (result.error) {
      Alert.alert("Favoriler", result.error);
    }
  }, [toggleFavorite]);

  const relatedProducts = useMemo(() => {
    if (!selectedProduct) return [];

    const selectedCategories = new Set((selectedProduct.category || []).map((cat) => String(cat).toLowerCase()));
    const pool = products.filter((item) => {
      if (item.id === selectedProduct.id) return false;
      const candidateCategories = (item.category || []).map((cat) => String(cat).toLowerCase());
      return candidateCategories.some((cat) => selectedCategories.has(cat));
    });

    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 12);
  }, [products, selectedProduct]);

  const handleRelatedProductPress = useCallback((product: Product) => {
    setSelectedProduct(product);
    setActiveScreen("productDetail");
  }, []);

  const renderProductCard = (urun: Product) => {
    const qty = getQuantity(urun.id);
    const outOfStock = isOutOfStock(urun);
    const isFav = isFavorite(urun.id);
    const imageUrl = buildImageUrl(urun.imagePath || urun.image || urun.imageUrl);
    const activePrice = getEffectivePrice(urun);
    const isOnSale = activePrice < Number(urun.price);

    return (
      <TouchableOpacity
        style={[styles.productCard, outOfStock && styles.productCardDisabled]}
        onPress={() => handleProductPress(urun)}
        activeOpacity={0.9}
      >
        <View style={styles.productImageContainer}>
          <TouchableOpacity
            onPress={() => handleFavoriteToggle(urun)}
            style={styles.favoriteButton}
            hitSlop={{ top: 6, left: 6, right: 6, bottom: 6 }}
          >
            <Ionicons
              name={isFav ? "heart" : "heart-outline"}
              size={20}
              color={isFav ? THEME.danger : THEME.textGray}
            />
          </TouchableOpacity>
          <ProductImage uri={imageUrl} style={styles.productImage} resizeMode="contain" />
        </View>

        <View style={styles.productInfoContainer}>
          <Text style={styles.productName} numberOfLines={2}>
            {urun.name}
          </Text>

          {urun.brand ? <Text style={styles.productBrand}>{urun.brand}</Text> : null}

          {urun.description && urun.description.trim().length > 0 ? (
            <Text style={styles.productDescriptionPreview} numberOfLines={1} ellipsizeMode="tail">
              {urun.description}
            </Text>
          ) : null}

          {outOfStock ? <Text style={styles.outOfStockBadge}>TÜKENDİ</Text> : null}

          <View style={styles.productBottomRow}>
            <View style={styles.productPriceGroup}>
              <Text style={styles.productPrice}>{formatPrice(activePrice)}</Text>
              {isOnSale ? <Text style={styles.productOriginalPrice}>{formatPrice(urun.price)}</Text> : null}
            </View>

            {qty === 0 ? (
              <TouchableOpacity
                style={[styles.addButton, outOfStock && styles.addButtonDisabled]}
                onPress={() => handleIncrease(urun.id)}
                disabled={outOfStock}
              >
                <Text style={[styles.addButtonText, outOfStock && styles.addButtonTextDisabled]}>
                  {outOfStock ? "YOK" : "EKLE"}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.counterContainer}>
                <TouchableOpacity onPress={() => decrease(urun.id)} style={styles.counterBtn}>
                  <Text style={styles.counterBtnText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.counterValue}>{qty}</Text>
                <TouchableOpacity onPress={() => handleIncrease(urun.id)} style={styles.counterBtn}>
                  <Text style={styles.counterBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // Navigasyonlar
  const handleCheckout = async () => {
    if (!cartDetails.length) return Alert.alert("Sepet Boş");

    const accessToken = await tokenStorage.getAccessToken();
    const isAuthed = !!accessToken;
    setCheckoutAccessToken(accessToken ?? null);

    if (isAuthed) {
      await loadAddresses(accessToken);
    }

    setActiveScreen("address");
  };

  const handleSaveAddress = async (data: any) => {
    if (!token) return;
    setAddressSubmitLoading(true);
    try {
      const created = await createAddress(token, { ...data, isDefault: addresses.length === 0 });
      setAddresses((prev) => [...prev, created]);
      setSelectedAddressId(created.id || created._id || "");
      await loadAddresses(token);
      Alert.alert("Başarılı", "Adres kaydedildi.");
      setActiveScreen("address");
    } catch (error) {
      await handleApiError(error, "Adres");
      console.error("[Home] create address failed", error);
    } finally {
      setAddressSubmitLoading(false);
    }
  };

  const handleSaveCard = (data: any) => {
    const id = Date.now().toString();
    setPaymentMethods([...paymentMethods, { id, label: data.holder, description: `**** ${data.number.slice(-4)}` }]);
    setSelectedPaymentId(id);
    setActiveScreen("payment");
  };

  const handleDeleteAddress = (id: string) => {
    if (!token) return;
    Alert.alert("Adres Sil", "Adresi silmek istediğinize emin misiniz?", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteAddress(token, id);
            setAddresses((prev) => prev.filter((address) => address.id !== id));
          } catch (error) {
            await handleApiError(error, "Adres");
          }
        },
      },
    ]);
  };

  const handleSetDefaultAddress = async (address: Address) => {
    if (!token) return;
    try {
      const currentDefault = addresses.find((item) => item.isDefault);

      if (currentDefault && currentDefault.id !== address.id) {
        await updateAddress(token, currentDefault.id, {
          title: currentDefault.title,
          detail: currentDefault.detail,
          note: currentDefault.note,
          isDefault: false,
        });
      }

      const updated = await updateAddress(token, address.id, {
        title: address.title,
        detail: address.detail,
        note: address.note,
        isDefault: true,
      });

      setAddresses((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? updated
            : { ...item, isDefault: item.id === currentDefault?.id ? false : item.isDefault }
        )
      );
      setSelectedAddressId(updated.id);
    } catch (error) {
      await handleApiError(error, "Adres");
    }
  };

  const handleSubmitOrder = async () => {
    if (!cartDetails.length) return Alert.alert("Sepet Boş");
    if (isSubmittingOrder) return;

    const accessToken = await tokenStorage.getAccessToken();
    const isAuthed = !!accessToken;

    console.log("[CHECKOUT] start", { isAuthed, itemsCount: cartDetails.length });

    if (isAuthed && !selectedAddressId) {
      Alert.alert("Adres Gerekli", "Lütfen teslimat adresi seçin.");
      return;
    }

    const selectedAddress = isAuthed ? addresses.find((a) => a.id === selectedAddressId) : ({ id: "guest", ...guestAddress } as any);
    if (!selectedAddress) {
      Alert.alert("Adres Gerekli", "Lütfen teslimat adresi seçin.");
      return;
    }

    if (!isAuthed) {
      const nextErrors: { fullName?: string; phone?: string; detail?: string } = {};
      if (!guestInfo.fullName.trim()) nextErrors.fullName = "Ad soyad zorunludur.";
      if (guestInfo.phone.replace(/\D/g, "").length < 10) nextErrors.phone = "Geçerli telefon numarası girin.";
      if (!guestAddress.title.trim()) {
        Alert.alert("Adres", "Adres başlığı zorunludur (ör. Ev, İş).");
        return;
      }
      if (!guestAddress.detail.trim()) nextErrors.detail = "Adres detayı zorunludur.";
      setGuestErrors(nextErrors);
      if (Object.keys(nextErrors).length) return;
    }

    const selectedPayment = paymentMethods.find((p) => p.id === selectedPaymentId) ?? { id: "cash", label: "Nakit", description: "Kapıda ödeme" };
    if (!selectedPayment) {
      Alert.alert("Ödeme", "Lütfen ödeme yöntemi seçin.");
      return;
    }

    const payload = !isAuthed
      ? buildGuestOrderPayload(cartDetails, selectedAddress, selectedPayment)
      : buildAuthOrderPayload(cartDetails, selectedAddress, selectedPayment);

    if (!payload.items.length) {
      Alert.alert("Sepet", "Sipariş için en az bir geçerli ürün olmalıdır.");
      return;
    }

    if (!isAuthed) {
      payload.customer.title = guestInfo.fullName.trim();
      payload.customer.fullName = guestInfo.fullName.trim();
      payload.customer.phone = guestInfo.phone.trim();
      payload.customer.email = guestInfo.email.trim() || undefined;
      payload.customer.detail = guestAddress.detail.trim() + "\nTelefon: " + guestInfo.phone.trim();
    }
    if (cartDetails.length !== cart.length) { Alert.alert("Sepet", "Bazı ürünler katalogda doğrulanamadı. Sepetinizi güncelleyin."); return; }
    const hasCustomer = Boolean(payload.customer?.title && payload.customer?.detail);
    if (!hasCustomer) {
      Alert.alert("Adres", "Lütfen teslimat başlığı ve açık adres bilgilerini doldurun.");
      return;
    }

    setIsSubmittingOrder(true);
    try {
      console.log("[CHECKOUT] calling /orders");

      const response = await submitOrder(payload as GuestOrderPayload | AuthOrderPayload, accessToken ?? null);
      const nextOrderId = response.id;

      setOrderId(nextOrderId);
      clearCart();
      setActiveScreen("success");
    } catch (error) {
      const normalized = normalizeApiError(error);
      console.log("[CHECKOUT] error", {
        status: normalized.status,
        message: normalized.message,
      });

      if (normalized.status === 429) {
        Alert.alert("Sipariş", "Çok sık deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.");
      } else if (normalized.status === 409) {
        Alert.alert("Stok", normalized.message || "Bazı ürünlerde stok yetersiz.");
      } else if (normalized.status === 400) {
        Alert.alert("Sipariş", normalized.message || "Sipariş bilgileri eksik veya hatalı. Lütfen bilgileri kontrol edin.");
      } else {
        await handleApiError(error, "Sipariş");
      }
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const handleAccountPress = () => {
    if (!token) {
      setShowAuthGate(true);
      return;
    }

    navigation.navigate(ROUTES.ACCOUNT);
  };

  // --- MAIN HOME UI ---
  const showTopSlider = !isCategoryScreen && searchQuery.trim().length === 0;

  const listFooter = useMemo(() => {
    if (!isFetchingMore) return null;
    return (
      <View style={{ paddingVertical: 16 }}>
        <ActivityIndicator size="small" color={THEME.primary} />
      </View>
    );
  }, [isFetchingMore]);

  const listHeader = useMemo(
    () => (
      <>
        {showTopSlider && (
          <View style={styles.sliderSection}>
            <HomeSlider
              dailyDeals={dailyDeals}
              sliderRef={sliderRef}
              itemWidth={sliderItemWidth}
              sidePeek={sliderSidePeek}
              gap={sliderGap}
              snapInterval={sliderSnapInterval}
              setActiveDealIndex={setActiveDealIndex}
              onUserInteraction={resetSliderAutoplay}
            />
            {/* Test notu: Marka listesini kaydırırken kategori state'i değişmiyor (gesture çakışması yok). */}
            <BrandScroller
              markalar={markalar}
              onTouchStart={() => setIsInteractingWithBrands(true)}
              onTouchEnd={() => setIsInteractingWithBrands(false)}
            />
          </View>
        )}

        <View style={styles.productsSection}>
          <Text style={styles.sectionTitle}>{pageTitle}</Text>
          {isLoadingFirst ? <ActivityIndicator size="small" color={THEME.primary} /> : null}
          {error ? <Text style={styles.noProductText}>{error}</Text> : null}
        </View>
      </>
    ),
    [showTopSlider, sliderItemWidth, sliderSidePeek, sliderGap, sliderSnapInterval, pageTitle, isLoadingFirst, error, resetSliderAutoplay]
  );

  if (!authChecked) {
    return <View style={{ flex: 1, backgroundColor: "#fff" }} />;
  }

  // --- RENDER ROUTES ---
  if (activeScreen === "productDetail" && selectedProduct) {
    const currentQty = getQuantity(selectedProduct.id);
    return (
      <ProductDetailScreen
        product={selectedProduct}
        quantity={currentQty}
        isFavorite={isFavorite(selectedProduct.id)}
        onToggleFavorite={() => handleFavoriteToggle(selectedProduct)}
        onBack={handleCloseDetail}
        onGoHome={handleGoHomeFromDetail}
        onIncrease={handleIncrease}
        onDecrease={decrease}
        onGoToCart={handleGoToCartFromDetail}
        relatedProducts={relatedProducts}
        relatedLoading={isLoadingFirst}
        onSelectRelatedProduct={handleRelatedProductPress}
      />
    );
  }

  if (activeScreen === "address") {
    if (!checkoutAccessToken) {
      return (
        <GuestAddressScreen
          address={guestAddress}
          guestInfo={guestInfo}
          errors={guestErrors}
          onChange={setGuestAddress}
          onGuestChange={setGuestInfo}
          onBack={() => {
            setActiveScreen("home");
            setShowCartSheet(true);
          }}
          onContinue={() => setActiveScreen("payment")}
        />
      );
    }
    return (
      <AddressScreen
        addresses={addresses}
        selectedId={selectedAddressId}
        onSelect={setSelectedAddressId}
        onBack={() => {
          setActiveScreen("home");
          setShowCartSheet(true);
        }}
        onContinue={() => setActiveScreen("payment")}
        onAddAddress={() => setActiveScreen("addAddress")}
        onDelete={handleDeleteAddress}
        onSetDefault={handleSetDefaultAddress}
        onManageAddresses={() => navigation.navigate(ROUTES.ADDRESS_LIST)}
        showManageButton
        loading={addressesLoading}
      />
    );
  }

  if (activeScreen === "addAddress") return <AddAddressScreen loading={addressSubmitLoading} onSave={handleSaveAddress} onCancel={() => setActiveScreen("address")} />;
  if (activeScreen === "payment")
    return (
      <PaymentScreen
        methods={paymentMethods}
        selectedId={selectedPaymentId}
        onSelect={setSelectedPaymentId}
        onBack={() => setActiveScreen("address")}
        onContinue={() => setActiveScreen("summary")}
        onAddCard={() => setActiveScreen("addCard")}
        onDelete={(id: string) => setPaymentMethods(paymentMethods.filter((p) => p.id !== id))}
      />
    );

  if (activeScreen === "addCard") return <AddCardScreen onSave={handleSaveCard} onCancel={() => setActiveScreen("payment")} />;

  if (activeScreen === "summary") {
    const summaryAddress = checkoutAccessToken ? addresses.find((a) => a.id === selectedAddressId) : ({ id: "guest", ...guestAddress } as any);
    return (
      <SummaryScreen
        cartDetails={cartDetails}
        total={cartTotal}
        address={summaryAddress}
        payment={paymentMethods.find((p) => p.id === selectedPaymentId)}
        onBack={() => setActiveScreen("payment")}
        onSubmit={handleSubmitOrder}
        isSubmitting={isSubmittingOrder}
        onPressLegal={(key: LegalUrlKey) => Linking.openURL(LEGAL_URLS[key])}
      />
    );
  }

  if (activeScreen === "success") return <SuccessScreen orderId={orderId} onReturnHome={() => setActiveScreen("home")} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: THEME.primary, paddingTop: Math.max(insets.top - 6, 0) }}>
      <StatusBar barStyle="light-content" />

      <HomeHeader
        isCategoryScreen={isCategoryScreen}
        setActiveScreen={setActiveScreen}
        categories={categories}
        selectedCategoryId={selectedCategoryId}
        setSelectedCategoryId={(id) => {
          setSelectedCategoryId(id);
          setSearchQuery("");
        }}
        handleAccountPress={handleAccountPress}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
      />

      <View style={styles.contentArea} {...categorySwipeResponder.panHandlers}>
        <FlatList
          ref={productListRef}
          data={displayProducts}
          numColumns={2}
          columnWrapperStyle={displayProducts.length > 1 ? styles.gridContainer : undefined}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 }}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => renderProductCard(item)}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={fetchMore}
          onEndReachedThreshold={0.4}
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter ?? undefined}
          ListEmptyComponent={!isLoadingFirst ? <Text style={styles.noProductText}>Bu kategoride henüz ürün bulunmuyor.</Text> : undefined}
          onScroll={(event) => {
            // Test notu: Ürün detaya gir-geri yapıldığında Home scroll offset'i korunuyor.
            productListOffset.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
        />
      </View>

      {cart.length > 0 && (
        <Animated.View
          style={[styles.floatingCart, { transform: pan.getTranslateTransform() }]}
          {...panResponder.panHandlers}
        >
          <TouchableOpacity onPress={() => setShowCartSheet(true)} style={styles.floatingBtnInner}>
            <View style={styles.cartIconWrapper}>
              <Text style={{ fontSize: 24 }}>🛒</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{cart.reduce((a, b) => a + b.quantity, 0)}</Text>
              </View>
            </View>
            <View style={styles.floatingTotal}>
              <Text style={styles.floatingTotalText}>{formatPrice(cartTotal)}</Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      )}

      <AuthGateSheet visible={showAuthGate} onDismiss={() => setShowAuthGate(false)} onLogin={handleAuthGateLogin} />
      <BottomSheetModal visible={showCartSheet} onDismiss={() => setShowCartSheet(false)}>
        <CartSheetContent
          cartDetails={cartDetails}
          total={cartTotal}
          onDismiss={() => setShowCartSheet(false)}
          onCheckout={() => {
            setShowCartSheet(false);
            handleCheckout();
          }}
          onIncrease={handleIncrease}
          onDecrease={decrease}
          isOutOfStock={isOutOfStock}
        />
      </BottomSheetModal>
    </SafeAreaView>
  );
}
