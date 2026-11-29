import { useCartStore, CartItem } from "../store/CartStore";

export type { CartItem };

export function useCart() {
  return useCartStore();
}
