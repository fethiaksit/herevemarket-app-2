import React, { useCallback, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { useAuth } from "../context/AuthContext";
import { updateCurrentUserProfile } from "../services/api/auth";
import { normalizeApiError } from "../services/api/client";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";
import { normalizeTurkishPhone } from "../utils/authValidation";

export default function EditProfileScreen() {
  const navigation = useNavigation();
  const { user, token, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [email] = useState(user?.email ?? "");
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [saving, setSaving] = useState(false);

  const validate = useCallback(() => {
    const next: { name?: string; phone?: string } = {};
    if (name.trim().length < 2) {
      next.name = "Ad Soyad en az 2 karakter olmalıdır.";
    }
    const phoneCheck = normalizeTurkishPhone(phone, { required: true });
    if (!phoneCheck.valid) {
      next.phone = phoneCheck.error;
    }
    setErrors(next);
    return {
      isValid: Object.keys(next).length === 0,
      normalizedPhone: phoneCheck.value ?? "",
    };
  }, [name, phone]);

  const handleSave = async () => {
    const validation = validate();
    if (!token || !validation.isValid) return;
    setSaving(true);
    try {
      await updateCurrentUserProfile(
        {
          name: name.trim(),
          phone: validation.normalizedPhone,
        },
        token
      );
      await refreshUser();
      Alert.alert("Başarılı", "Profil bilgileriniz güncellendi.");
      navigation.goBack();
    } catch (err) {
      const normalized = normalizeApiError(err);
      Alert.alert("Hata", normalized.message || "Profil güncellenemedi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScreenHeader title="Profili Düzenle" showBack variant="primary" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.card, SHADOWS.xs]}>
          <Text style={styles.sectionTitle}>Kişisel Bilgiler</Text>

          <Input
            label="Ad Soyad"
            leftIcon="person-outline"
            value={name}
            onChangeText={setName}
            error={errors.name}
            editable={!saving}
          />

          <Input
            label="Cep Telefonu"
            leftIcon="call-outline"
            keyboardType="phone-pad"
            maxLength={18}
            value={phone}
            onChangeText={setPhone}
            error={errors.phone}
            editable={!saving}
          />

          <Input
            label="E-posta Adresi"
            leftIcon="mail-outline"
            value={email}
            editable={false}
            helperText="Güvenliğiniz için kayıtlı e-posta adresi değiştirilemez."
          />

          <Button
            title="Değişiklikleri Kaydet"
            icon="checkmark-circle-outline"
            loading={saving}
            onPress={handleSave}
            size="lg"
            style={{ marginTop: 8 }}
          />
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
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: SPACING.md,
  },
});
