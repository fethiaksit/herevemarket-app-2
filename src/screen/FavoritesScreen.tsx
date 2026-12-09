import React, { useCallback } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useCart } from "../hooks/useCart";
import { useFavorites } from "../context/FavoritesContext";
import { styles } from "../screens/styles";
import AppHeader from "../components/AppHeader";
import { THEME } from "../constants/theme";
import { MainStackParamList } from "../navigation/types";
import { ROUTES } from "../navigation/routes";
import { formatPrice } from "../utils/cartPrice";
import { buildImageUrl } from "../utils/buildImageUrl";
import { ProductImage } from "../components/ProductImage";
import { getEffectivePrice } from "../utils/getEffectivePrice";
import { ProductDto } from "../services/api/products";

type Navigation = NativeStackNavigationProp<MainStackParamList>;

export default function FavoritesScreen() {
  const navigation = useNavigation<Navigation>();
  const { favorites, loading, toggleFavorite } = useFavorites();
  const { increase, decrease, getQuantity } = useCart();

  const handleToggle = useCallback(async (product: ProductDto) => {
    const result = await toggleFavorite(product);
    if (result.error) {
      Alert.alert("Favoriler", result.error);
    }
  }, [toggleFavorite]);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <AppHeader title="Favoriler" />

      {loading ? <ActivityIndicator size="small" color={THEME.primary} style={{ marginTop: 20 }} /> : null}

      {!loading && favorites.length === 0 ? (
        <View style={styles.emptyStateContainer}>
          <Text style={styles.emptyStateTitle}>Henüz favorin yok</Text>
          <TouchableOpacity style={[styles.primaryButton, { marginTop: 16, paddingHorizontal: 20 }]} onPress={() => navigation.navigate(ROUTES.HOME)}>
            <Text style={styles.primaryButtonText}>Ana Sayfaya Dön</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <FlatList
        data={favorites}
        numColumns={2}
        columnWrapperStyle={favorites.length > 1 ? styles.gridContainer : undefined}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 }}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const qty = getQuantity(item.id);
          const imageUrl = buildImageUrl(item.imagePath || item.image || item.imageUrl);

          return (
            <View style={styles.productCard}>
              <View style={styles.productImageContainer}>
                <TouchableOpacity onPress={() => handleToggle(item)} style={styles.favoriteButton}>
                  <Ionicons name="heart" size={20} color={THEME.danger} />
                </TouchableOpacity>
                <ProductImage uri={imageUrl} style={styles.productImage} resizeMode="contain" />
              </View>
              <View style={styles.productInfoContainer}>
                <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
                <View style={styles.productBottomRow}>
                  <Text style={styles.productPrice}>{formatPrice(getEffectivePrice(item))}</Text>
                  {qty === 0 ? (
                    <TouchableOpacity disabled={!item.inStock || item.stock < 1} style={styles.addButton} onPress={() => increase({ productId: item.id, title: item.name, unitPrice: getEffectivePrice(item), stock: item.stock })}>
                      <Text style={styles.addButtonText}>EKLE</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.counterContainer}>
                      <TouchableOpacity onPress={() => decrease(item.id)} style={styles.counterBtn}><Text style={styles.counterBtnText}>-</Text></TouchableOpacity>
                      <Text style={styles.counterValue}>{qty}</Text>
                      <TouchableOpacity disabled={!item.inStock || qty >= Math.floor(item.stock)} onPress={() => increase({ productId: item.id, title: item.name, unitPrice: getEffectivePrice(item), stock: item.stock })} style={styles.counterBtn}><Text style={styles.counterBtnText}>+</Text></TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}
