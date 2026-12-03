import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";
import { validateLoginIdentifier } from "../utils/authValidation";

const logoImg = require("../../assets/newlogo1.png");

export type LoginScreenProps = NativeStackScreenProps<
  MainStackParamList,
  typeof ROUTES.LOGIN
>;

export default function LoginScreen({ navigation, route }: LoginScreenProps) {
  const { login, continueAsGuest, loading, token, authChecked } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [prefillNotice, setPrefillNotice] = useState("");
  const handledInitialRedirect = useRef(false);

  useEffect(() => {
    if (!authChecked || handledInitialRedirect.current) return;
    handledInitialRedirect.current = true;
    if (token) {
      navigation.reset({ index: 0, routes: [{ name: ROUTES.HOME }] });
    }
  }, [authChecked, navigation, token]);

  useEffect(() => {
    const prefillEmail = route.params?.prefillEmail?.trim();
    if (prefillEmail) {
      setEmail(prefillEmail);
    }
    if (route.params?.registrationSuccess) {
      setPrefillNotice(
        "Üyeliğiniz başarıyla oluşturuldu! E-posta adresiniz dolduruldu, şifrenizle giriş yapabilirsiniz."
      );
    } else {
      setPrefillNotice("");
    }
  }, [route.params?.prefillEmail, route.params?.registrationSuccess]);

  const validate = () => {
    let valid = true;
    setEmailError(undefined);
    setPasswordError(undefined);
    setSubmitError(null);

    const idCheck = validateLoginIdentifier(email);
    if (!idCheck.valid) {
      setEmailError(idCheck.error);
      valid = false;
    }

    if (!password) {
      setPasswordError("Şifrenizi girin.");
      valid = false;
    }

    return valid;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const idCheck = validateLoginIdentifier(email);
    const identifier = idCheck.value?.identifier ?? email.trim();
    const result = await login(identifier, password);
    if (result.ok) {
      navigation.reset({ index: 0, routes: [{ name: ROUTES.HOME }] });
      return;
    }

    const lower = (result.message || "").toLowerCase();
    if (
      result.status === 401 ||
      lower.includes("invalid credentials") ||
      lower.includes("wrong password")
    ) {
      setSubmitError("E-posta/telefon veya şifre hatalı. Lütfen kontrol edip tekrar deneyin.");
      return;
    }

    if (result.status === 403) {
      setSubmitError(
        result.message ||
          "Erişim reddedildi. Lütfen hesabınızı veya ağ bağlantınızı kontrol edin."
      );
      return;
    }

    setSubmitError(result.message || "Giriş yapılırken bir hata oluştu.");
  };

  const handleContinueAsGuest = async () => {
    await continueAsGuest();
    navigation.reset({ index: 0, routes: [{ name: ROUTES.HOME }] });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScreenHeader title="Giriş Yap" showBack variant="primary" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandHero}>
          <View style={styles.logoBadge}>
            <Image source={logoImg} style={styles.logo} resizeMode="contain" />
          </View>
          <Text style={styles.heroTitle}>Her Eve Market’e Hoş Geldiniz</Text>
          <Text style={styles.heroSubtitle}>
            Siparişlerinizi takip etmek, favorilerinizi kaydetmek ve hızlı adres seçimi için giriş yapın.
          </Text>
        </View>

        <View style={[styles.formCard, SHADOWS.sm]}>
          {prefillNotice ? (
            <View style={styles.noticeBanner}>
              <Text style={styles.noticeText}>{prefillNotice}</Text>
            </View>
          ) : null}

          {submitError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{submitError}</Text>
            </View>
          ) : null}

          <Input
            label="E-posta veya Telefon Numarası"
            placeholder="ornek@eposta.com veya 05XX XXX XX XX"
            leftIcon="person-outline"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (emailError) setEmailError(undefined);
            }}
            error={emailError}
            editable={!loading}
          />

          <Input
            label="Şifre"
            placeholder="Şifrenizi girin"
            leftIcon="lock-closed-outline"
            isPassword
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              if (passwordError) setPasswordError(undefined);
            }}
            error={passwordError}
            editable={!loading}
          />

          <Button
            title="Giriş Yap"
            icon="log-in-outline"
            loading={loading}
            onPress={handleSubmit}
            size="lg"
            style={{ marginTop: 4 }}
          />

          <View style={styles.orDividerRow}>
            <View style={styles.orLine} />
            <Text style={styles.orText}>veya</Text>
            <View style={styles.orLine} />
          </View>

          <Button
            title="Misafir Olarak Devam Et"
            icon="storefront-outline"
            variant="outline"
            onPress={handleContinueAsGuest}
            size="md"
          />

          <TouchableOpacity
            onPress={() => navigation.navigate(ROUTES.REGISTER)}
            style={styles.registerLinkWrap}
          >
            <Text style={styles.registerPrompt}>
              Henüz hesabınız yok mu?{" "}
              <Text style={styles.registerLinkBold}>Hemen Üye Olun</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 40,
  },
  brandHero: {
    alignItems: "center",
    paddingVertical: SPACING.lg,
  },
  logoBadge: {
    width: 112,
    height: 60,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    marginBottom: SPACING.md,
  },
  logo: {
    width: "100%",
    height: "75%",
  },
  heroTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: COLORS.text,
    textAlign: "center",
  },
  heroSubtitle: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 6,
    maxWidth: 310,
  },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  noticeBanner: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: SPACING.md,
  },
  noticeText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.primary,
  },
  errorBanner: {
    backgroundColor: COLORS.campaignSoft,
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.campaignBorder,
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.campaign,
    lineHeight: 18,
  },
  orDividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: SPACING.md,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.borderLight,
  },
  orText: {
    marginHorizontal: 12,
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: "600",
  },
  registerLinkWrap: {
    marginTop: SPACING.lg,
    alignItems: "center",
  },
  registerPrompt: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  registerLinkBold: {
    color: COLORS.primary,
    fontWeight: "800",
  },
});
