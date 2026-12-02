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
import { registerUserRaw, revokeRefreshToken } from "../services/api/auth";
import { tokenStorage } from "../services/auth/tokenStorage";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";
import {
  normalizeTurkishPhone,
  resolveAuthErrorMessage,
  validateEmailForRegister,
  validateNameForRegister,
  validatePasswordForRegister,
} from "../utils/authValidation";

const logoImg = require("../../assets/newlogo1.png");

export type RegisterScreenProps = NativeStackScreenProps<
  MainStackParamList,
  typeof ROUTES.REGISTER
>;

type FormErrors = {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
};

export default function RegisterScreen({ navigation }: RegisterScreenProps) {
  const { continueAsGuest } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const clearFieldError = (field: keyof FormErrors) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    if (submitError) setSubmitError(null);
  };

  const validate = () => {
    const next: FormErrors = {};
    setSubmitError(null);

    const nameCheck = validateNameForRegister(name);
    if (!nameCheck.valid) {
      next.name = nameCheck.error;
    }

    const emailCheck = validateEmailForRegister(email);
    if (!emailCheck.valid) {
      next.email = emailCheck.error;
    }

    const phoneCheck = normalizeTurkishPhone(phone, { required: false });
    if (!phoneCheck.valid) {
      next.phone = phoneCheck.error;
    }

    // Do NOT trim or modify password before validating or sending
    const passwordCheck = validatePasswordForRegister(password);
    if (!passwordCheck.valid) {
      next.password = passwordCheck.error;
    }

    setErrors(next);
    return {
      isValid: Object.keys(next).length === 0,
      normalizedName: nameCheck.value ?? name.trim(),
      normalizedEmail: emailCheck.value ?? email.trim().toLowerCase(),
      normalizedPhone: phoneCheck.value,
    };
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    const validation = validate();
    if (!validation.isValid) return;

    setIsSubmitting(true);
    try {
      const result = await registerUserRaw({
        name: validation.normalizedName,
        email: validation.normalizedEmail,
        password,
        ...(validation.normalizedPhone ? { phone: validation.normalizedPhone } : {}),
      });

      const data = result.data ?? {};
      if (!result.ok) {
        setSubmitError(
          resolveAuthErrorMessage(
            result.status,
            data,
            "Kayıt işlemi tamamlanamadı. Lütfen bilgilerinizi kontrol edin."
          )
        );
        return;
      }

      // Redirecting to Login screen for explicit sign-in: revoke any unused refresh token
      // created during registration and keep local token storage clean.
      if (data.refreshToken) {
        await revokeRefreshToken(data.refreshToken);
      }
      await tokenStorage.clear();

      navigation.replace(ROUTES.LOGIN, {
        prefillEmail: validation.normalizedEmail,
        registrationSuccess: true,
      });
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === "AbortError";
      setSubmitError(
        isTimeout
          ? "İstek zaman aşımına uğradı. Lütfen tekrar deneyin."
          : "Sunucu ile bağlantı kurulamadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyin."
      );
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
            onChangeText={(value) => {
              setName(value);
              clearFieldError("name");
            }}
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
            onChangeText={(value) => {
              setEmail(value);
              clearFieldError("email");
            }}
            error={errors.email}
            editable={!isSubmitting}
          />

          <Input
            label="Cep Telefonu"
            placeholder="05XX XXX XX XX"
            leftIcon="call-outline"
            keyboardType="phone-pad"
            maxLength={18}
            value={phone}
            onChangeText={(value) => {
              setPhone(value);
              clearFieldError("phone");
            }}
            error={errors.phone}
            helperText="05XX, 5XX veya +90 5XX formatında girebilirsiniz."
            editable={!isSubmitting}
          />

          <Input
            label="Şifre *"
            placeholder="En az 8 karakter"
            leftIcon="lock-closed-outline"
            isPassword
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              clearFieldError("password");
            }}
            error={errors.password}
            helperText="En az 8 karakter, en fazla 72 bayt uzunluğunda olmalıdır."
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
                prefillEmail: email.trim().toLowerCase() || undefined,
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
