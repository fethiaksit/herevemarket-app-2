import React from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { ProductCard } from "../components/product/ProductCard";
import { EmptyState } from "../components/ui/EmptyState";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { ProductGridSkeleton } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { useFavorites } from "../context/FavoritesContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import { useCatalog } from "../store/CatalogStore";
import { COLORS, SPACING } from "../theme";

type Nav = NativeStackNavigationProp<MainStackParamList>;

export default function FavoritesScreen() {
  const navigation = useNavigation<Nav>();
  const { token } = useAuth();
  const { favorites, loading, refreshFavorites } = useFavorites();
  const { setActiveTab } = useCatalog();

  if (!token) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Favorilerim" showBack variant="primary" />
        <View style={styles.centerWrap}>
          <EmptyState
            icon="heart-outline"
            title="Favoriler İçin Giriş Yapın"
            description="Sevdiğiniz ürünleri favorilerinize eklemek ve her zaman hızlıca ulaşmak için giriş yapın."
            actionTitle="Giriş Yap"
            onAction={() => navigation.navigate(ROUTES.LOGIN)}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Favorilerim"
        subtitle={favorites.length > 0 ? `${favorites.length} kayıtlı ürün` : undefined}
        showBack
        variant="primary"
      />

      {loading && favorites.length === 0 ? (
        <View style={{ paddingTop: SPACING.md }}>
          <ProductGridSkeleton count={4} />
        </View>
      ) : (
        <FlatList
          data={favorites}
          numColumns={2}
          keyExtractor={(item) => item.id}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={refreshFavorites}
              tintColor={COLORS.primary}
            />
          }
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={(p) => navigation.navigate(ROUTES.PRODUCT_DETAIL, { product: p })}
              onAuthRequired={() => navigation.navigate(ROUTES.LOGIN)}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="heart-outline"
              title="Henüz Favori Ürününüz Yok"
              description="Ürün kartlarının sağ üst köşesindeki kalp ikonuna dokunarak sevdiğiniz ürünleri buraya ekleyebilirsiniz."
              actionTitle="Ürünleri Keşfet"
              onAction={() => {
                setActiveTab("home");
                navigation.navigate(ROUTES.HOME);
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
  centerWrap: {
    flex: 1,
    justifyContent: "center",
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
