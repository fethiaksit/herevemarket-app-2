import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, createElement, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { mobileMoneyCents } from "../utils/centralCatalog";

export type CartItem = {
  productId: string;
  title: string;
  unitPrice: number;
  quantity: number;
};

function useCartStore() {
  const CART_STORAGE_KEY = "herevemarket_cart";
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
                quantity: Number(item?.quantity ?? 0),
              }))
              .filter((item) => { try { return !!item.productId && Number.isInteger(item.quantity) && item.quantity > 0 && mobileMoneyCents(item.unitPrice) > 0; } catch { return false; } })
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

    loadCart().catch((error) => {
      console.warn("[Cart] unhandled restore error", error);
      if (mounted) {
        setIsHydrated(true);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;

    const persistCart = async () => {
      try {
        await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      } catch (error) {
        console.warn("[Cart] failed to persist cart", error);
      }
    };

    persistCart().catch((error) => {
      console.warn("[Cart] unhandled persist error", error);
    });
  }, [CART_STORAGE_KEY, cart, isHydrated]);

  const increase = (item: { productId: string; title: string; unitPrice: number; stock?: number }) => {
    try { if (mobileMoneyCents(item.unitPrice)<=0) return; } catch { return; }
    const {stock, ...snapshot}=item;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === item.productId);
      const max = Math.min(99, typeof stock==='number' ? Math.floor(stock) : 99);
      if (max < 1 || (existing && existing.quantity >= max)) return prev;
      if (existing) {
        return prev.map((i) =>
          i.productId === item.productId
            ? { ...i, title: item.title, unitPrice: item.unitPrice, quantity: i.quantity + 1 }
            : i
        );
      }
      return [...prev, { ...snapshot, quantity: 1 }];
    });
  };

  const decrease = (productId: string) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId ? { ...i, quantity: i.quantity - 1 } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const getQuantity = (productId: string) =>
    cart.find((i) => i.productId === productId)?.quantity ?? 0;

  const clearCart = () => setCart([]);
  const remapProductId = useCallback((oldId:string,newId:string) => setCart(prev => {
    if(oldId===newId || !prev.some(i=>i.productId===oldId)) return prev;
    const result:CartItem[]=[];
    for(const item of prev){
      const id=item.productId===oldId?newId:item.productId;
      const existing=result.find(i=>i.productId===id);
      if(existing) existing.quantity+=item.quantity;
      else result.push({...item,productId:id});
    }
    return result;
  }),[]);

  return { cart, increase, decrease, getQuantity, clearCart, remapProductId };
}

const CartContext = createContext<ReturnType<typeof useCartStore> | null>(null);
export function CartProvider({children}:{children:ReactNode}) {
  const value=useCartStore();
  return createElement(CartContext.Provider,{value},children);
}
export function useCart(){
  const value=useContext(CartContext);
  if(!value) throw new Error("CartProvider is required");
  return value;
}
