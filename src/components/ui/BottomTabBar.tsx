import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ActiveTab } from "../../store/CatalogStore";
import { COLORS, RADIUS, SHADOWS } from "../../theme";
import { triggerHaptic } from "../../utils/productHelpers";

type Props = {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  cartCount: number;
};

const TABS: Array<{
  key: ActiveTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}> = [
  { key: "home", label: "Ana Sayfa", icon: "storefront-outline", activeIcon: "storefront" },
  { key: "categories", label: "Kategoriler", icon: "grid-outline", activeIcon: "grid" },
  { key: "campaigns", label: "Kampanyalar", icon: "Flame" in Ionicons.glyphMap ? "flame-outline" : "pricetag-outline", activeIcon: "pricetag" },
  { key: "cart", label: "Sepet", icon: "bag-handle-outline", activeIcon: "bag-handle" },
  { key: "account", label: "Hesabım", icon: "person-outline", activeIcon: "person" },
];

export const BottomTabBar: React.FC<Props> = ({ activeTab, onSelectTab, cartCount }) => {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, SHADOWS.md, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((tab) => {
        const isActive = activeTab === tab.key;
        const isCart = tab.key === "cart";

        return (
          <TouchableOpacity
            key={tab.key}
            activeOpacity={0.85}
            onPress={() => {
              triggerHaptic("light");
              onSelectTab(tab.key);
            }}
            style={styles.tabButton}
          >
            {isActive ? <View style={styles.activeIndicator} /> : null}
            <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
              <Ionicons
                name={isActive ? tab.activeIcon : tab.icon}
                size={21}
                color={isActive ? COLORS.primary : COLORS.textSecondary}
              />
              {isCart && cartCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{cartCount > 99 ? "99+" : cartCount}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, isActive && styles.labelActive]} numberOfLines={1}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingTop: 8,
  },
  tabButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    position: "relative",
  },
  activeIndicator: {
    position: "absolute",
    top: -8,
    width: 28,
    height: 3.5,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: COLORS.primary,
  },
  iconWrap: {
    width: 44,
    height: 30,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  iconWrapActive: {
    backgroundColor: COLORS.primaryLight,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  labelActive: {
    color: COLORS.primary,
    fontWeight: "700",
  },
  badge: {
    position: "absolute",
    top: -3,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.campaign,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  badgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: "800",
  },
});
