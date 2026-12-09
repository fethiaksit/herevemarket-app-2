import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  TextInput,
  LayoutChangeEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { THEME } from "../../constants/theme";
import { styles } from "../styles";
import { CategoryDto } from "../../services/api/categories";
import { Screen } from "../../types/home";

export default function HomeHeader({
  isCategoryScreen,
  setActiveScreen,
  categories,
  selectedCategoryId,
  setSelectedCategoryId,
  handleAccountPress,

  // ✅ Arama prop'ları
  searchQuery,
  setSearchQuery,
}: {
  isCategoryScreen: boolean;
  setActiveScreen: React.Dispatch<React.SetStateAction<Screen>>;
  categories: CategoryDto[];
  selectedCategoryId: string | null;
  setSelectedCategoryId: React.Dispatch<React.SetStateAction<string | null>>;
  handleAccountPress: () => void;

  // ✅ Arama prop'ları
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
}) {
  // ✅ Hook component içinde olmalı
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const categoryScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const categoryPositions = useRef<Record<string, { x: number; width: number }>>({});

  const handleCategoryLayout = (categoryId: string, event: LayoutChangeEvent) => {
    categoryPositions.current[categoryId] = {
      x: event.nativeEvent.layout.x,
      width: event.nativeEvent.layout.width,
    };
  };

  useEffect(() => {
    if (!selectedCategoryId) return;

    const selectedLayout = categoryPositions.current[selectedCategoryId];
    if (!selectedLayout) return;

    const targetX = Math.max(selectedLayout.x - 16, 0);
    categoryScrollRef.current?.scrollTo({ x: targetX, animated: true });
  }, [selectedCategoryId]);

  return (
    <View style={styles.mainHeader}>
      <View style={styles.logoRow}>
        {isCategoryScreen && (
          <TouchableOpacity
            onPress={() => setActiveScreen("home")}
            style={{
              marginRight: 10,
              position: "absolute",
              left: 16,
              zIndex: 10,
            }}
          >
            <Text style={{ color: THEME.white, fontSize: 24 }}>←</Text>
          </TouchableOpacity>
        )}

        <View style={styles.headerLogoContainer}>
          <Image source={require("../../../assets/newlogo1.png")} style={styles.headerLogo} resizeMode="contain" />
        </View>

        {/* Test notu: iOS/Android'de logo + hesap ikonu aynı yatay çizgide, header yüksekliği sabit kaldı. */}
        <View style={styles.accountRow}>
          <TouchableOpacity
            style={styles.accountButton}
            onPress={handleAccountPress}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="person-outline" size={18} color={THEME.white} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.categoryContainer}>
        <ScrollView
          ref={categoryScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryPillList}
          keyboardShouldPersistTaps="handled"
        >
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[
                styles.categoryPill,
                selectedCategoryId === cat.id && styles.categoryPillActive,
              ]}
              onLayout={(event) => handleCategoryLayout(String(cat.id), event)}
              onPress={() => {
                setSelectedCategoryId(cat.id);

                if (!isCategoryScreen) setActiveScreen("category");
              }}
            >
              <Text
                style={[
                  styles.categoryPillText,
                  selectedCategoryId === cat.id && styles.categoryPillTextActive,
                ]}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ✅ ARAMA BAR (basınca klavye kesin açılsın) */}
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => inputRef.current?.focus()}
            style={{
              height: 44,
              borderRadius: 12,
              backgroundColor: "rgba(255,255,255,0.15)",
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.25)",
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 12,
            }}
          >
            <Text style={{ color: THEME.white, fontSize: 16, marginRight: 8 }}>
              🔎
            </Text>

            <TextInput
              ref={inputRef}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Ürün ara..."
              placeholderTextColor="rgba(255,255,255,0.7)"
              style={{
                flex: 1,
                color: THEME.white,
                fontSize: 15,
                paddingVertical: 0,
              }}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              clearButtonMode="while-editing"
              // Android için daha iyi focus davranışı
              underlineColorAndroid="transparent"
            />

            {searchQuery.trim().length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery("");
                  // temizleyince tekrar focus kalsın
                  requestAnimationFrame(() => inputRef.current?.focus());
                }}
                style={{ paddingLeft: 10, paddingVertical: 6 }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={{ color: THEME.white, fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
