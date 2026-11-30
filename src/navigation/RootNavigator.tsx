import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import HomePage from "../screens/HomePage";
import SearchScreen from "../screens/SearchScreen";
import ProductDetailScreen from "../screens/ProductDetailScreen";
import CheckoutScreen from "../screens/CheckoutScreen";
import OrdersScreen from "../screens/OrdersScreen";
import AuthLandingScreen from "../screen/AuthLandingScreen";
import LoginScreen from "../screen/LoginScreen";
import RegisterScreen from "../screen/RegisterScreen";
import AddressListScreen from "../screen/AddressListScreen";
import AccountScreen from "../screen/AccountScreen";
import EditProfileScreen from "../screen/EditProfileScreen";
import FavoritesScreen from "../screen/FavoritesScreen";
import PaymentMethodsScreen from "../screen/PaymentMethodsScreen";
import { MainStackParamList } from "./types";
import { ROUTES } from "./routes";

const MainStack = createNativeStackNavigator<MainStackParamList>();

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <MainStack.Navigator
        initialRouteName={ROUTES.HOME}
        screenOptions={{ headerShown: false, animation: "slide_from_right" }}
      >
        <MainStack.Screen name={ROUTES.HOME} component={HomePage} />
        <MainStack.Screen name={ROUTES.SEARCH} component={SearchScreen} />
        <MainStack.Screen name={ROUTES.PRODUCT_DETAIL} component={ProductDetailScreen} />
        <MainStack.Screen name={ROUTES.CHECKOUT} component={CheckoutScreen} />
        <MainStack.Screen name={ROUTES.ORDERS} component={OrdersScreen} />
        <MainStack.Screen name={ROUTES.ACCOUNT} component={AccountScreen} />
        <MainStack.Screen name={ROUTES.EDIT_PROFILE} component={EditProfileScreen} />
        <MainStack.Screen name={ROUTES.ADDRESS_LIST} component={AddressListScreen} />
        <MainStack.Screen name={ROUTES.FAVORITES} component={FavoritesScreen} />
        <MainStack.Screen name={ROUTES.PAYMENT_METHODS} component={PaymentMethodsScreen} />
        <MainStack.Screen name={ROUTES.AUTH_LANDING} component={AuthLandingScreen} />
        <MainStack.Screen name={ROUTES.LOGIN} component={LoginScreen} />
        <MainStack.Screen name={ROUTES.REGISTER} component={RegisterScreen} />
      </MainStack.Navigator>
    </NavigationContainer>
  );
}
