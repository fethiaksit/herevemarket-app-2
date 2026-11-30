import React, { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "./src/context/AuthContext";
import { FavoritesProvider } from "./src/context/FavoritesContext";
import RootNavigator from "./src/navigation/RootNavigator";
import { CartProvider } from "./src/store/CartStore";
import { CatalogProvider } from "./src/store/CatalogStore";
import { sanitizeCardStorage } from "./src/utils/sanitizeStorage";

export default function App() {
  useEffect(() => {
    sanitizeCardStorage().catch((err) => {
      console.warn("[App] Card storage sanitization error:", err);
    });
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>
            <CatalogProvider>
              <RootNavigator />
            </CatalogProvider>
          </FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
