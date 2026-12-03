import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Button } from "../../components/ui/Button";
import { ScreenHeader } from "../../components/ui/ScreenHeader";
import { APP_ENV } from "../../config/env";
import { LEGAL_URLS } from "../../constants/legalUrls";
import { useAuth } from "../../context/AuthContext";
import { useFavorites } from "../../context/FavoritesContext";
import { ROUTES } from "../../navigation/routes";
import { MainStackParamList } from "../../navigation/types";
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from "../../services/api/marketing";
import { syncCustomerPushRegistration } from "../../services/notifications/customerPushService";
import { useCatalog } from "../../store/CatalogStore";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";

const logoImg = require("../../../assets/newlogo1.png");

type Nav = NativeStackNavigationProp<MainStackParamList>;

type Props = {
  showBack?: boolean;
};

export const AccountTabScreen: React.FC<Props> = ({ showBack = false }) => {
  const navigation = useNavigation<Nav>();
  const { user, token, logout } = useAuth();
  const { favorites } = useFavorites();
  const { addresses, setActiveTab } = useCatalog();
  const [orderNotifications, setOrderNotifications] = useState(true);
  const [campaignNotifications, setCampaignNotifications] = useState(false);
  const [pushStatusNote, setPushStatusNote] = useState<string>("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    getNotificationPreferences(token)
      .then((res) => {
        if (!active) return;
        setOrderNotifications(res?.data?.orderUpdates !== false);
        setCampaignNotifications(Boolean(res?.data?.marketingConsent));
        if (res?.pushConfig?.explanation) {
          setPushStatusNote(res.pushConfig.explanation);
        }
      })
      .catch(() => {});

    syncCustomerPushRegistration(token).catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  const handleToggleOrderNotifications = async (next: boolean) => {
    setOrderNotifications(next);
    if (!token) return;
    try {
      await updateNotificationPreferences({ orderUpdates: next }, token);
    } catch {
      setOrderNotifications(!next);
    }
  };

  const handleToggleMarketingConsent = async (next: boolean) => {
    setCampaignNotifications(next);
    if (!token) return;
    try {
      await updateNotificationPreferences({ marketingConsent: next }, token);
    } catch {
      setCampaignNotifications(!next);
    }
  };

  const initials = (user?.name || user?.email || "HM")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  const handleLogout = () => {
    Alert.alert("Çıkış Yap", "Hesabınızdan çıkış yapmak istediğinize emin misiniz?", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Çıkış Yap",
        style: "destructive",
        onPress: async () => {
          await logout();
          setActiveTab("home");
          navigation.navigate(ROUTES.HOME);
        },
      },
    ]);
  };

  const renderMenuRow = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    badge?: string | number,
    rightContent?: React.ReactNode
  ) => (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={styles.menuRow}
    >
      <View style={styles.menuIconWrap}>
        <Ionicons name={icon} size={19} color={COLORS.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      {badge != null ? (
        <View style={styles.menuBadge}>
          <Text style={styles.menuBadgeText}>{badge}</Text>
        </View>
      ) : null}
      {rightContent ?? (
        <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Hesabım"
        subtitle={token && user ? user.email : "Misafir Oturumu"}
        showBack={showBack}
        variant="primary"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Authenticated Profile Card OR Dedicated Guest View */}
        {token ? (
          <View style={[styles.profileCard, SHADOWS.xs]}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{initials || "Ü"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName}>{user?.name || "Üye Kullanıcı"}</Text>
              <Text style={styles.profileEmail}>{user?.email || "-"}</Text>
              {user?.phone ? (
                <Text style={styles.profilePhone}>{user.phone}</Text>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate(ROUTES.EDIT_PROFILE)}
              style={styles.editProfileBtn}
            >
              <Ionicons name="create-outline" size={18} color={COLORS.primary} />
              <Text style={styles.editProfileText}>Düzenle</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.guestCard, SHADOWS.sm]}>
            <View style={styles.guestTopRow}>
              <View style={styles.guestLogoBox}>
                <Image source={logoImg} style={styles.guestLogo} resizeMode="contain" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.guestTitle}>Her Eve Market Ayrıcalıkları</Text>
                <Text style={styles.guestSubtitle}>
                  Sipariş takibi, kayıtlı teslimat adresleri ve favori listesi için giriş yapın.
                </Text>
              </View>
            </View>
            <View style={styles.guestButtonsRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Giriş Yap"
                  icon="log-in-outline"
                  onPress={() => navigation.navigate(ROUTES.LOGIN)}
                  size="md"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Üye Ol"
                  icon="person-add-outline"
                  variant="secondary"
                  onPress={() => navigation.navigate(ROUTES.REGISTER)}
                  size="md"
                />
              </View>
            </View>
          </View>
        )}

        {/* Quick Account Sections */}
        <View style={[styles.sectionCard, SHADOWS.xs]}>
          <Text style={styles.sectionTitle}>Hesap & Sipariş Yönetimi</Text>
          {renderMenuRow(
            "receipt-outline",
            "Siparişlerim",
            () =>
              token
                ? navigation.navigate(ROUTES.ORDERS)
                : navigation.navigate(ROUTES.LOGIN)
          )}
          {renderMenuRow(
            "location-outline",
            "Teslimat Adreslerim",
            () =>
              token
                ? navigation.navigate(ROUTES.ADDRESS_LIST)
                : navigation.navigate(ROUTES.LOGIN),
            token && addresses.length > 0 ? addresses.length : undefined
          )}
          {renderMenuRow(
            "heart-outline",
            "Favori Ürünlerim",
            () =>
              token
                ? navigation.navigate(ROUTES.FAVORITES)
                : navigation.navigate(ROUTES.LOGIN),
            token && favorites.length > 0 ? favorites.length : undefined
          )}
          {renderMenuRow(
            "wallet-outline",
            "Ödeme Seçenekleri",
            () => navigation.navigate(ROUTES.PAYMENT_METHODS)
          )}
        </View>

        {/* Preferences: Separate Transactional Order vs Commercial Marketing Consents */}
        <View style={[styles.sectionCard, SHADOWS.xs]}>
          <Text style={styles.sectionTitle}>Bildirim ve İleti Tercihleri</Text>
          {renderMenuRow(
            "cube-outline",
            "Sipariş ve Teslimat Bildirimleri",
            () => handleToggleOrderNotifications(!orderNotifications),
            undefined,
            <Switch
              value={orderNotifications}
              onValueChange={handleToggleOrderNotifications}
              trackColor={{ false: COLORS.border, true: COLORS.primary }}
              thumbColor={COLORS.white}
            />
          )}
          {renderMenuRow(
            "megaphone-outline",
            "Kampanya & Ticari Elektronik İleti İzni",
            () => handleToggleMarketingConsent(!campaignNotifications),
            undefined,
            <Switch
              value={campaignNotifications}
              onValueChange={handleToggleMarketingConsent}
              trackColor={{ false: COLORS.border, true: COLORS.accent }}
              thumbColor={COLORS.white}
            />
          )}
          {pushStatusNote ? (
            <Text style={{ fontSize: 11.5, color: COLORS.textSecondary, paddingHorizontal: 14, paddingBottom: 10 }}>
              {pushStatusNote}
            </Text>
          ) : null}
        </View>

        {/* Support & Legal */}
        <View style={[styles.sectionCard, SHADOWS.xs]}>
          <Text style={styles.sectionTitle}>Yardım & Kurumsal</Text>
          {renderMenuRow(
            "help-buoy-outline",
            "Yardım ve Destek",
            () =>
              Alert.alert(
                "Müşteri Hizmetleri",
                "Her Eve Market Destek Hattı:\n\nE-posta: destek@herevemarket.com\nÇalışma Saatleri: 08:30 - 23:00",
                [{ text: "Tamam" }]
              )
          )}
          {renderMenuRow("information-circle-outline", "Hakkımızda", () =>
            Linking.openURL(LEGAL_URLS.about)
          )}
          {renderMenuRow("shield-checkmark-outline", "Gizlilik Politikası", () =>
            Linking.openURL(LEGAL_URLS.privacy)
          )}
          {renderMenuRow("document-text-outline", "Mesafeli Satış & Kullanım Koşulları", () =>
            Linking.openURL(LEGAL_URLS.distance)
          )}
          {renderMenuRow("refresh-circle-outline", "Teslimat ve İade Koşulları", () =>
            Linking.openURL(LEGAL_URLS.returns)
          )}
        </View>

        {token ? (
          <Button
            title="Hesaptan Çıkış Yap"
            icon="log-out-outline"
            variant="danger"
            onPress={handleLogout}
            style={{ marginTop: 4 }}
          />
        ) : null}

        <Text style={styles.versionFooter}>
          Her Eve Market v1.0.1 • Expo SDK 58 ({APP_ENV.toUpperCase()})
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 40,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    gap: 12,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: COLORS.white,
    fontSize: 19,
    fontWeight: "800",
  },
  profileName: {
    fontSize: 16.5,
    fontWeight: "800",
    color: COLORS.text,
  },
  profileEmail: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  profilePhone: {
    fontSize: 12.5,
    color: COLORS.primary,
    fontWeight: "600",
    marginTop: 2,
  },
  editProfileBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    gap: 4,
  },
  editProfileText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: COLORS.primary,
  },
  guestCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  guestTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: SPACING.md,
  },
  guestLogoBox: {
    width: 60,
    height: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
  },
  guestLogo: {
    width: "100%",
    height: "100%",
  },
  guestTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
  },
  guestSubtitle: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginTop: 3,
  },
  guestButtonsRow: {
    flexDirection: "row",
    gap: 10,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: 4,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  menuLabel: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "600",
    color: COLORS.text,
  },
  menuBadge: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    marginRight: 8,
  },
  menuBadgeText: {
    fontSize: 12,
    fontWeight: "800",
    color: COLORS.primary,
  },
  versionFooter: {
    textAlign: "center",
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: SPACING.md,
  },
});
