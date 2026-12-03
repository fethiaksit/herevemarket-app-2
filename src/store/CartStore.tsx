import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getEnvScopedStorageKey } from "../config/env";
import { useAuth } from "../context/AuthContext";
import { normalizeApiError } from "../services/api/client";
import {
  AppliedCampaignSummary,
  previewCartPricing,
  validateCouponCode,
} from "../services/api/marketing";
import { ProductDto } from "../services/api/products";
import { buildImageUrl } from "../utils/buildImageUrl";
import { getEffectivePrice } from "../utils/getEffectivePrice";
import { triggerHaptic } from "../utils/productHelpers";

export type CartItem = {
  productId: string;
  title: string;
  unitPrice: number;
  originalPrice?: number;
  quantity: number;
  image?: string;
  brand?: string;
  stock?: number;
};

type AddCartInput = {
  productId: string;
  title: string;
  unitPrice: number;
  originalPrice?: number;
  image?: string;
  brand?: string;
  stock?: number;
};

type CartContextValue = {
  cart: CartItem[];
  isHydrated: boolean;
  totalItems: number;
  subtotalOriginal: number;
  campaignDiscount: number;
  couponDiscount: number;
  appliedCouponCode: string | null;
  appliedCouponTitle: string | null;
  appliedCampaigns: AppliedCampaignSummary[];
  freeDelivery: boolean;
  deliveryFee: number;
  totalAmount: number;
  isApplyingCoupon: boolean;
  couponError: string | null;
  increase: (item: AddCartInput) => void;
  addProduct: (product: ProductDto) => void;
  decrease: (productId: string) => void;
  removeItem: (productId: string) => void;
  getQuantity: (productId: string) => number;
  applyCoupon: (code: string, phone?: string) => Promise<{ ok: boolean; message?: string }>;
  removeCoupon: () => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const CART_STORAGE_KEY = getEnvScopedStorageKey("herevemarket_cart");
  const { token } = useAuth();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [appliedCouponTitle, setAppliedCouponTitle] = useState<string | null>(null);
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [serverCampaignDiscount, setServerCampaignDiscount] = useState<number | null>(null);
  const [serverTotal, setServerTotal] = useState<number | null>(null);
  const [freeDelivery, setFreeDelivery] = useState<boolean>(false);
  const [appliedCampaigns, setAppliedCampaigns] = useState<AppliedCampaignSummary[]>([]);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadCart = async () => {
      try {
        const rawCart = await AsyncStorage.getItem(CART_STORAGE_KEY);
        if (!mounted || !rawCart) return;
        const parsed = JSON.parse(rawCart);
        if (Array.isArray(parsed)) {
          setCart(
            parsed
              .map((item) => ({
                productId: String(item?.productId ?? ""),
                title: String(item?.title ?? ""),
                unitPrice: Number(item?.unitPrice ?? 0),
                originalPrice:
                  item?.originalPrice != null && Number(item.originalPrice) > 0
                    ? Number(item.originalPrice)
                    : Number(item?.unitPrice ?? 0),
                quantity: Number(item?.quantity ?? 0),
                image: item?.image ? String(item.image) : undefined,
                brand: item?.brand ? String(item.brand) : undefined,
                stock: item?.stock != null ? Number(item.stock) : undefined,
              }))
              .filter((item) => item.productId && item.quantity > 0)
          );
        }
      } catch (error) {
        console.warn("[Cart] failed to restore cart", error);
      } finally {
        if (mounted) {
          setIsHydrated(true);
        }
      }
    };

    loadCart().catch(() => {
      if (mounted) setIsHydrated(true);
    });

    return () => {
      mounted = false;
    };
  }, [CART_STORAGE_KEY]);

  useEffect(() => {
    if (!isHydrated) return;
    AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart)).catch((error) => {
      console.warn("[Cart] failed to persist cart", error);
    });
  }, [CART_STORAGE_KEY, cart, isHydrated]);

  // Synchronize authoritative backend pricing (cart campaigns + applied coupon) whenever cart changes
  useEffect(() => {
    if (cart.length === 0) {
      setServerCampaignDiscount(null);
      setServerTotal(null);
      setCouponDiscount(0);
      setAppliedCampaigns([]);
      setFreeDelivery(false);
      return;
    }

    let cancelled = false;
    const itemsPayload = cart.map((i) => ({ productId: i.productId, quantity: i.quantity }));
    previewCartPricing(itemsPayload, appliedCouponCode || undefined, token)
      .then((res) => {
        if (cancelled) return;
        const totalSaleAndCamp = Number(((res.saleDiscount || 0) + (res.campaignDiscount || 0)).toFixed(2));
        setServerCampaignDiscount(totalSaleAndCamp);
        setCouponDiscount(Number((res.couponDiscount || 0).toFixed(2)));
        setServerTotal(Number((res.total || 0).toFixed(2)));
        setFreeDelivery(Boolean(res.freeDelivery));
        setAppliedCampaigns(Array.isArray(res.appliedCampaigns) ? res.appliedCampaigns : []);
        if (res.appliedCoupon) {
          setAppliedCouponTitle(res.appliedCoupon.title || res.appliedCoupon.code);
        }
        setCouponError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (appliedCouponCode) {
          const { message } = normalizeApiError(err);
          setAppliedCouponCode(null);
          setAppliedCouponTitle(null);
          setCouponDiscount(0);
          setCouponError(message || "Kupon koşulları artık sağlanmıyor.");
          // Re-run preview without coupon
          previewCartPricing(itemsPayload, undefined, token)
            .then((res2) => {
              if (cancelled) return;
              const totalSaleAndCamp = Number(((res2.saleDiscount || 0) + (res2.campaignDiscount || 0)).toFixed(2));
              setServerCampaignDiscount(totalSaleAndCamp);
              setServerTotal(Number((res2.total || 0).toFixed(2)));
              setAppliedCampaigns(Array.isArray(res2.appliedCampaigns) ? res2.appliedCampaigns : []);
            })
            .catch(() => {});
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cart, appliedCouponCode, token]);

  const applyCoupon = useCallback(
    async (rawCode: string, phone?: string): Promise<{ ok: boolean; message?: string }> => {
      const cleaned = rawCode.trim().toUpperCase();
      if (!cleaned) {
        setCouponError("Lütfen bir kupon kodu girin.");
        return { ok: false, message: "Lütfen bir kupon kodu girin." };
      }
      if (cart.length === 0) {
        return { ok: false, message: "Sepetiniz boş." };
      }

      setIsApplyingCoupon(true);
      setCouponError(null);
      try {
        const res = await validateCouponCode(
          cleaned,
          cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          token,
          phone
        );
        setAppliedCouponCode(res.code);
        setAppliedCouponTitle(res.title || res.code);
        setCouponDiscount(Number((res.couponDiscount || 0).toFixed(2)));
        setServerTotal(Number((res.total || 0).toFixed(2)));
        triggerHaptic("success");
        return { ok: true };
      } catch (err) {
        const { message } = normalizeApiError(err);
        const msg = message || "Kupon kodu geçersiz veya uygulanamıyor.";
        setCouponError(msg);
        return { ok: false, message: msg };
      } finally {
        setIsApplyingCoupon(false);
      }
    },
    [cart, token]
  );

  const removeCoupon = useCallback(() => {
    setAppliedCouponCode(null);
    setAppliedCouponTitle(null);
    setCouponDiscount(0);
    setCouponError(null);
  }, []);

  const increase = useCallback((item: AddCartInput) => {
    triggerHaptic("light");
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === item.productId);
      if (existing) {
        if (item.stock != null && item.stock > 0 && existing.quantity >= item.stock) {
          return prev;
        }
        return prev.map((i) =>
          i.productId === item.productId
            ? {
                ...i,
                title: item.title || i.title,
                unitPrice: item.unitPrice,
                originalPrice: item.originalPrice ?? i.originalPrice ?? item.unitPrice,
                image: item.image ?? i.image,
                brand: item.brand ?? i.brand,
                stock: item.stock ?? i.stock,
                quantity: i.quantity + 1,
              }
            : i
        );
      }
      return [
        ...prev,
        {
          ...item,
          originalPrice: item.originalPrice ?? item.unitPrice,
          quantity: 1,
        },
      ];
    });
  }, []);

  const addProduct = useCallback(
    (product: ProductDto) => {
      if (!product.inStock || product.stock <= 0) return;
      const effectivePrice = getEffectivePrice(product);
      const imageUrl = product.imagePath ? buildImageUrl(product.imagePath) : product.image ?? "";
      increase({
        productId: product.id,
        title: product.name,
        unitPrice: effectivePrice,
        originalPrice: Number(product.price) || effectivePrice,
        image: imageUrl,
        brand: product.brand,
        stock: product.stock,
      });
    },
    [increase]
  );

  const decrease = useCallback((productId: string) => {
    triggerHaptic("light");
    setCart((prev) =>
      prev
        .map((i) => (i.productId === productId ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0)
    );
  }, []);

  const removeItem = useCallback((productId: string) => {
    triggerHaptic("medium");
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const getQuantity = useCallback(
    (productId: string) => cart.find((i) => i.productId === productId)?.quantity ?? 0,
    [cart]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedCouponCode(null);
    setAppliedCouponTitle(null);
    setCouponDiscount(0);
    setCouponError(null);
  }, []);

  const metrics = useMemo(() => {
    let totalItems = 0;
    let subtotalOriginal = 0;
    let totalEffective = 0;

    for (const item of cart) {
      const qty = Number(item.quantity) || 0;
      const eff = Number(item.unitPrice) || 0;
      const orig = item.originalPrice && item.originalPrice > eff ? Number(item.originalPrice) : eff;
      totalItems += qty;
      subtotalOriginal += orig * qty;
      totalEffective += eff * qty;
    }

    const fallbackCampDisc = Math.max(0, Number((subtotalOriginal - totalEffective).toFixed(2)));
    const campaignDiscount =
      serverCampaignDiscount != null ? serverCampaignDiscount : fallbackCampDisc;
    const deliveryFee = 0;
    const computedLocalTotal = Math.max(
      0,
      Number((subtotalOriginal - campaignDiscount - couponDiscount + deliveryFee).toFixed(2))
    );
    const totalAmount = serverTotal != null ? serverTotal : computedLocalTotal;

    return {
      totalItems,
      subtotalOriginal: Number(subtotalOriginal.toFixed(2)),
      campaignDiscount,
      deliveryFee,
      totalAmount,
    };
  }, [cart, serverCampaignDiscount, couponDiscount, serverTotal]);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      isHydrated,
      ...metrics,
      couponDiscount,
      appliedCouponCode,
      appliedCouponTitle,
      appliedCampaigns,
      freeDelivery,
      isApplyingCoupon,
      couponError,
      increase,
      addProduct,
      decrease,
      removeItem,
      getQuantity,
      applyCoupon,
      removeCoupon,
      clearCart,
    }),
    [
      cart,
      isHydrated,
      metrics,
      couponDiscount,
      appliedCouponCode,
      appliedCouponTitle,
      appliedCampaigns,
      freeDelivery,
      isApplyingCoupon,
      couponError,
      increase,
      addProduct,
      decrease,
      removeItem,
      getQuantity,
      applyCoupon,
      removeCoupon,
      clearCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCartStore() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCartStore must be used within CartProvider");
  }
  return ctx;
}
