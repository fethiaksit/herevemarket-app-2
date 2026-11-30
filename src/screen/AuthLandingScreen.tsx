import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";

const logoImg = require("../../assets/newlogo1.png");

type Props = NativeStackScreenProps<MainStackParamList, typeof ROUTES.AUTH_LANDING>;

export default function AuthLandingScreen({ navigation }: Props) {
  const { continueAsGuest } = useAuth();

  const handleGuest = async () => {
    await continueAsGuest();
    navigation.reset({ index: 0, routes: [{ name: ROUTES.HOME }] });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={[styles.logoBox, SHADOWS.md]}>
          <Image source={logoImg} style={styles.logo} resizeMode="contain" />
        </View>
        <Text style={styles.title}>Her Eve Market</Text>
        <Text style={styles.subtitle}>
          Taze market ürünleri, gerçek kampanyalar ve kapıda ödeme kolaylığıyla dakikalar içinde kapınızda.
        </Text>

        <View style={[styles.card, SHADOWS.sm]}>
          <Button
            title="Giriş Yap"
            icon="log-in-outline"
            size="lg"
            onPress={() => navigation.navigate(ROUTES.LOGIN)}
          />
          <Button
            title="Yeni Hesap Oluştur"
            icon="person-add-outline"
            variant="secondary"
            size="lg"
            onPress={() => navigation.navigate(ROUTES.REGISTER)}
            style={{ marginTop: 12 }}
          />
          <Button
            title="Misafir Olarak Devam Et"
            icon="storefront-outline"
            variant="outline"
            size="md"
            onPress={handleGuest}
            style={{ marginTop: 12 }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  logoBox: {
    width: 132,
    height: 72,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    marginBottom: SPACING.md,
  },
  logo: {
    width: "100%",
    height: "75%",
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 20,
    marginTop: 8,
    marginBottom: SPACING.xl,
    maxWidth: 310,
  },
  card: {
    width: "100%",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
});
