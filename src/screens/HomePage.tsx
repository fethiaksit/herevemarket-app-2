import React from "react";
import { StyleSheet, View } from "react-native";
import { BottomTabBar } from "../components/ui/BottomTabBar";
import { useCartStore } from "../store/CartStore";
import { useCatalog } from "../store/CatalogStore";
import { COLORS } from "../theme";
import { AccountTabScreen } from "./tabs/AccountTabScreen";
import { CampaignsTabScreen } from "./tabs/CampaignsTabScreen";
import { CartTabScreen } from "./tabs/CartTabScreen";
import { CategoriesTabScreen } from "./tabs/CategoriesTabScreen";
import { HomeTabScreen } from "./tabs/HomeTabScreen";

export default function HomePage() {
  const { activeTab, setActiveTab } = useCatalog();
  const { totalItems } = useCartStore();

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {activeTab === "home" ? <HomeTabScreen /> : null}
        {activeTab === "categories" ? <CategoriesTabScreen /> : null}
        {activeTab === "campaigns" ? <CampaignsTabScreen /> : null}
        {activeTab === "cart" ? <CartTabScreen /> : null}
        {activeTab === "account" ? <AccountTabScreen /> : null}
      </View>

      <BottomTabBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cartCount={totalItems}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
  },
});
