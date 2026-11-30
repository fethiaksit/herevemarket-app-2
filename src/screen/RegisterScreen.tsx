import React, { useState } from "react";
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
import { registerUserRaw, updateCurrentUserProfile } from "../services/api/auth";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";

const logoImg = require("../../assets/newlogo1.png");

export type RegisterScreenProps = NativeStackScreenProps<
  MainStackParamList,
  typeof ROUTES.REGISTER
>;

export default function RegisterScreen({ navigation }: RegisterScreenProps) {
  const { setAuthenticatedSession, continueAsGuest } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = () => {
    const next: {
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
    } = {};
    setSubmitError(null);

    if (name.trim().length < 2) {
      next.name = "Lütfen adınızı ve soyadınızı girin.";
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = "Geçerli bir e-posta adresi girin.";
    }
    const phoneDigits = phone.replace(/\D/g, "");
    if (phone.trim().length > 0 && phoneDigits.length < 10) {
      next.phone = "Telefon numarası en az 10 haneli olmalıdır.";
    }
    if (password.length < 6) {
      next.password = "Şifreniz en az 6 karakter olmalıdır.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (isSubmitting || !validate()) return;

    setIsSubmitting(true);
    try {
      const result = await registerUserRaw({
        name: name.trim(),
        email: email.trim(),
        password,
      });

      const data = result.data ?? {};
      if (!result.ok) {
        const message =
          (typeof data.error === "string" && data.error) ||
          (typeof data.details === "string" && data.details) ||
          (typeof data.message === "string" && data.message) ||
          "Kayıt işlemi başarısız oldu. Lütfen bilgilerinizi kontrol edin.";
        setSubmitError(message);
        return;
      }

      if (data.accessToken) {
        const phoneDigits = phone.replace(/\D/g, "");
        if (phoneDigits.length >= 10) {
          await updateCurrentUserProfile(
            { name: name.trim(), phone: phoneDigits },
            data.accessToken
          ).catch(() => {});
        }
        await setAuthenticatedSession(data.accessToken);
        navigation.reset({ index: 0, routes: [{ name: ROUTES.HOME }] });
        return;
      }

      navigation.replace(ROUTES.LOGIN, { prefillEmail: email.trim() });
    } catch {
      setSubmitError("Sunucu ile bağlantı kurulamadı. Lütfen tekrar deneyin.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScreenHeader title="Yeni Üyelik" showBack variant="primary" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandHero}>
          <View style={styles.logoBadge}>
            <Image source={logoImg} style={styles.logo} resizeMode="contain" />
          </View>
          <Text style={styles.heroTitle}>Hızlıca Hesap Oluşturun</Text>
          <Text style={styles.heroSubtitle}>
            Her Eve Market ayrıcalıklarından yararlanmak için bilgilerinizi doldurun.
          </Text>
        </View>

        <View style={[styles.formCard, SHADOWS.sm]}>
          {submitError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{submitError}</Text>
            </View>
          ) : null}

          <Input
            label="Ad Soyad *"
            placeholder="Örn: Ahmet Yılmaz"
            leftIcon="person-outline"
            value={name}
            onChangeText={setName}
            error={errors.name}
            editable={!isSubmitting}
          />

          <Input
            label="E-posta Adresi *"
            placeholder="ornek@eposta.com"
            leftIcon="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            editable={!isSubmitting}
          />

          <Input
            label="Cep Telefonu"
            placeholder="05XX XXX XX XX"
            leftIcon="call-outline"
            keyboardType="phone-pad"
            maxLength={14}
            value={phone}
            onChangeText={setPhone}
            error={errors.phone}
            editable={!isSubmitting}
          />

          <Input
            label="Şifre *"
            placeholder="En az 6 karakter"
            leftIcon="lock-closed-outline"
            isPassword
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            editable={!isSubmitting}
          />

          <Button
            title="Hesap Oluştur"
            icon="person-add-outline"
            loading={isSubmitting}
            onPress={handleSubmit}
            size="lg"
          />

          <Button
            title="Misafir Olarak Alışverişe Devam Et"
            variant="ghost"
            size="sm"
            onPress={async () => {
              await continueAsGuest();
              navigation.reset({ index: 0, routes: [{ name: ROUTES.HOME }] });
            }}
            style={{ marginTop: 10 }}
          />

          <TouchableOpacity
            onPress={() =>
              navigation.replace(ROUTES.LOGIN, {
                prefillEmail: email.trim() || undefined,
              })
            }
            style={styles.loginLinkWrap}
          >
            <Text style={styles.loginPrompt}>
              Zaten hesabınız var mı?{" "}
              <Text style={styles.loginLinkBold}>Giriş Yapın</Text>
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
    paddingVertical: SPACING.md,
  },
  logoBadge: {
    width: 104,
    height: 54,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    marginBottom: SPACING.sm,
  },
  logo: {
    width: "100%",
    height: "75%",
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.text,
  },
  heroSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: 4,
    maxWidth: 300,
  },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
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
  loginLinkWrap: {
    marginTop: SPACING.md,
    alignItems: "center",
  },
  loginPrompt: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  loginLinkBold: {
    color: COLORS.primary,
    fontWeight: "800",
  },
});
