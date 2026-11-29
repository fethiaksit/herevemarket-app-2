import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getEnvScopedStorageKey } from "../config/env";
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
  deliveryFee: number;
  totalAmount: number;
  increase: (item: AddCartInput) => void;
  addProduct: (product: ProductDto) => void;
  decrease: (productId: string) => void;
  removeItem: (productId: string) => void;
  getQuantity: (productId: string) => number;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const CART_STORAGE_KEY = getEnvScopedStorageKey("herevemarket_cart");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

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

    const campaignDiscount = Math.max(0, Number((subtotalOriginal - totalEffective).toFixed(2)));
    const deliveryFee = 0; // Backend calculates order total from items without charging extra shipping fee
    const totalAmount = Number((totalEffective + deliveryFee).toFixed(2));

    return {
      totalItems,
      subtotalOriginal: Number(subtotalOriginal.toFixed(2)),
      campaignDiscount,
      deliveryFee,
      totalAmount,
    };
  }, [cart]);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      isHydrated,
      ...metrics,
      increase,
      addProduct,
      decrease,
      removeItem,
      getQuantity,
      clearCart,
    }),
    [cart, isHydrated, metrics, increase, addProduct, decrease, removeItem, getQuantity, clearCart]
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
