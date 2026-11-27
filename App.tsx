import React, { useEffect } from "react";
import RootNavigator from "./src/navigation/RootNavigator";
import { AuthProvider } from "./src/context/AuthContext";
import { FavoritesProvider } from "./src/context/FavoritesContext";
import { SafeAreaProvider } from "react-native-safe-area-context";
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
        <FavoritesProvider>
          <RootNavigator />
        </FavoritesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
