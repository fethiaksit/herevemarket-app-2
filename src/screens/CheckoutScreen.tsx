import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ProductImage } from "../components/product/ProductImage";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Modal } from "../components/ui/Modal";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { LEGAL_URLS } from "../constants/legalUrls";
import { initialPaymentMethods } from "../constants/mockData";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import { createAddress } from "../services/api/addresses";
import { normalizeApiError } from "../services/api/client";
import { submitOrder } from "../services/api/orders";
import { tokenStorage } from "../services/auth/tokenStorage";
import { useCartStore } from "../store/CartStore";
import { useCatalog } from "../store/CatalogStore";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";
import { formatPrice } from "../utils/cartPrice";

type Props = NativeStackScreenProps<MainStackParamList, typeof ROUTES.CHECKOUT>;

type CheckoutStep = 1 | 2 | 3 | 4 | 5;

const DELIVERY_OPTIONS = [
  {
    id: "instant",
    title: "Standart Hızlı Teslimat (30 - 45 dk)",
    description: "Siparişiniz hazırlanır hazırlanmaz kuryemiz yola çıkar.",
    badge: "Ücretsiz",
  },
  {
    id: "leave_at_door",
    title: "Zili Çalma / Kapıya Bırak",
    description: "Temassız teslimat — kuryemiz paketi kapınıza bırakıp bilgilendirir.",
    badge: "Temassız",
  },
] as const;

export default function CheckoutScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { token, user } = useAuth();
  const {
    cart,
    totalItems,
    subtotalOriginal,
    campaignDiscount,
    totalAmount,
    clearCart,
  } = useCartStore();
  const {
    addresses,
    selectedAddress,
    setSelectedAddressId,
    refreshAddresses,
    setActiveTab,
  } = useCatalog();

  const [step, setStep] = useState<CheckoutStep>(1);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string>("instant");
  const [deliveryExtraNote, setDeliveryExtraNote] = useState<string>("");
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>(
    initialPaymentMethods[0]?.id ?? "cash"
  );

  // Guest Address State
  const [guestFullName, setGuestFullName] = useState(user?.name ?? "");
  const [guestPhone, setGuestPhone] = useState(user?.phone ?? "");
  const [guestEmail, setGuestEmail] = useState(user?.email ?? "");
  const [guestDetail, setGuestDetail] = useState("");
  const [guestNote, setGuestNote] = useState("");
  const [guestErrors, setGuestErrors] = useState<{
    fullName?: string;
    phone?: string;
    detail?: string;
  }>({});

  // Quick Add Address Modal for Authenticated Users
  const [addAddressModalVisible, setAddAddressModalVisible] = useState(false);
  const [newAddrTitle, setNewAddrTitle] = useState("Ev");
  const [newAddrDetail, setNewAddrDetail] = useState("");
  const [newAddrNote, setNewAddrNote] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);

  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string>("");
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (token) {
      refreshAddresses();
    }
  }, [token, refreshAddresses]);

  // Reset idempotency key if cart contents or payment method change
  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [cart, selectedPaymentId, selectedAddress?.id, guestDetail]);

  const selectedPayment = useMemo(
    () =>
      initialPaymentMethods.find((m) => m.id === selectedPaymentId) ??
      initialPaymentMethods[0],
    [selectedPaymentId]
  );

  const selectedDelivery = useMemo(
    () =>
      DELIVERY_OPTIONS.find((d) => d.id === selectedDeliveryId) ??
      DELIVERY_OPTIONS[0],
    [selectedDeliveryId]
  );

  const validateStep1 = useCallback(() => {
    if (token) {
      if (!selectedAddress) {
        Alert.alert(
          "Teslimat Adresi Gerekli",
          "Devam etmek için lütfen bir teslimat adresi seçin veya yeni adres ekleyin."
        );
        return false;
      }
      return true;
    }

    const errors: { fullName?: string; phone?: string; detail?: string } = {};
    const phoneDigits = guestPhone.replace(/\D/g, "");
    if (!guestFullName.trim()) {
      errors.fullName = "Ad Soyad alanı zorunludur.";
    }
    if (phoneDigits.length < 10) {
      errors.phone = "Geçerli bir telefon numarası girin (en az 10 hane).";
    }
    if (guestDetail.trim().length < 8) {
      errors.detail = "Lütfen açık teslimat adresinizi detaylı yazın.";
    }
    setGuestErrors(errors);
    return Object.keys(errors).length === 0;
  }, [token, selectedAddress, guestFullName, guestPhone, guestDetail]);

  const handleCreateQuickAddress = async () => {
    if (!token) return;
    if (!newAddrTitle.trim() || !newAddrDetail.trim()) {
      Alert.alert("Eksik Bilgi", "Adres başlığı ve açık adres zorunludur.");
      return;
    }
    setSavingAddress(true);
    try {
      const created = await createAddress(token, {
        title: newAddrTitle.trim(),
        detail: newAddrDetail.trim(),
        note: newAddrNote.trim(),
        isDefault: addresses.length === 0,
      });
      await refreshAddresses();
      setSelectedAddressId(created.id);
      setAddAddressModalVisible(false);
      setNewAddrDetail("");
      setNewAddrNote("");
    } catch (err) {
      const normalized = normalizeApiError(err);
      Alert.alert("Hata", normalized.message || "Adres eklenemedi.");
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSubmitOrder = async () => {
    if (submittingOrder || cart.length === 0) return;

    const latestToken = token ?? (await tokenStorage.getAccessToken());
    const deliveryNotePrefix =
      selectedDeliveryId === "leave_at_door" ? "[Kapıya Bırak / Zili Çalma] " : "";
    const extraNote = deliveryExtraNote.trim()
      ? ` ${deliveryExtraNote.trim()}`
      : "";

    let customerPayload;
    if (latestToken && selectedAddress) {
      customerPayload = {
        title: selectedAddress.title.trim(),
        detail: selectedAddress.detail.trim(),
        note: `${deliveryNotePrefix}${selectedAddress.note || ""}${extraNote}`.trim(),
        fullName: user?.name || selectedAddress.title,
        phone: user?.phone || undefined,
      };
    } else {
      customerPayload = {
        title: guestFullName.trim(),
        detail: guestDetail.trim(),
        note: `${deliveryNotePrefix}${guestNote.trim()}${extraNote}`.trim(),
        fullName: guestFullName.trim(),
        phone: guestPhone.trim(),
        email: guestEmail.trim() || undefined,
      };
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = `ord_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 11)}`;
    }

    const orderPayload = {
      items: cart.map((item) => ({
        productId: item.productId,
        name: item.title,
        price: Number(item.unitPrice),
        quantity: Number(item.quantity),
      })),
      totalPrice: Number(totalAmount),
      customer: customerPayload,
      paymentMethod: {
        id: selectedPayment.id,
        label: selectedPayment.label,
      },
    };

    setSubmittingOrder(true);
    try {
      const response = await submitOrder(
        orderPayload,
        latestToken,
        idempotencyKeyRef.current
      );
      idempotencyKeyRef.current = null;
      setCreatedOrderId(response.orderId || response.id || "");
      clearCart();
      setStep(5);
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.status >= 400 && normalized.status < 500 && normalized.status !== 429) {
        idempotencyKeyRef.current = null;
      }
      Alert.alert(
        "Sipariş Oluşturulamadı",
        normalized.message || "Sipariş gönderilirken bir sorun oluştu. Lütfen tekrar deneyin."
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleBackStep = () => {
    if (step === 1) {
      navigation.goBack();
      return;
    }
    if (step === 5) {
      setActiveTab("home");
      navigation.navigate(ROUTES.HOME);
      return;
    }
    setStep((prev) => (prev - 1) as CheckoutStep);
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    } else if (step === 3) {
      setStep(4);
    } else if (step === 4) {
      handleSubmitOrder();
    }
  };

  // Step 5: Success Screen
  if (step === 5) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Sipariş Onayı" variant="primary" />
        <View style={styles.successWrap}>
          <View style={styles.successIconCircle}>
            <Ionicons name="checkmark" size={44} color={COLORS.white} />
          </View>
          <Text style={styles.successTitle}>Siparişiniz Alındı!</Text>
          <Text style={styles.successSubtitle}>
            Siparişiniz başarıyla oluşturuldu ve hazırlanmak üzere market ekibimize iletildi.
          </Text>

          {createdOrderId ? (
            <View style={styles.orderIdCard}>
              <Text style={styles.orderIdLabel}>SİPARİŞ NUMARASI</Text>
              <Text style={styles.orderIdValue}>#{createdOrderId.slice(-8).toUpperCase()}</Text>
            </View>
          ) : null}

          <View style={styles.successActions}>
            {token ? (
              <Button
                title="Siparişlerimi Görüntüle"
                icon="receipt-outline"
                variant="primary"
                size="lg"
                onPress={() => navigation.replace(ROUTES.ORDERS)}
              />
            ) : null}
            <Button
              title="Ana Sayfaya Dön"
              icon="storefront-outline"
              variant={token ? "outline" : "primary"}
              size="lg"
              onPress={() => {
                setActiveTab("home");
                navigation.navigate(ROUTES.HOME);
              }}
              style={{ marginTop: 10 }}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScreenHeader
        title="Siparişi Tamamla"
        subtitle={`Adım ${step} / 4`}
        showBack
        onBack={handleBackStep}
        variant="primary"
      />

      {/* Stepper Progress Bar */}
      <View style={styles.stepperBar}>
        {(
          [
            { id: 1, label: "Adres" },
            { id: 2, label: "Teslimat" },
            { id: 3, label: "Ödeme" },
            { id: 4, label: "Özet" },
          ] as const
        ).map((s, idx) => {
          const done = step > s.id;
          const current = step === s.id;
          return (
            <React.Fragment key={s.id}>
              <TouchableOpacity
                disabled={s.id >= step}
                onPress={() => s.id < step && setStep(s.id)}
                style={styles.stepNode}
              >
                <View
                  style={[
                    styles.stepCircle,
                    done && styles.stepCircleDone,
                    current && styles.stepCircleCurrent,
                  ]}
                >
                  {done ? (
                    <Ionicons name="checkmark" size={14} color={COLORS.white} />
                  ) : (
                    <Text
                      style={[
                        styles.stepNumber,
                        (current || done) && styles.stepNumberActive,
                      ]}
                    >
                      {s.id}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    (current || done) && styles.stepLabelActive,
                  ]}
                >
                  {s.label}
                </Text>
              </TouchableOpacity>
              {idx < 3 ? (
                <View
                  style={[
                    styles.stepLine,
                    step > s.id && styles.stepLineActive,
                  ]}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* STEP 1: ADDRESS */}
        {step === 1 ? (
          <View>
            <Text style={styles.stepHeading}>
              {token ? "Teslimat Adresi Seçin" : "Misafir Teslimat Bilgileri"}
            </Text>
            <Text style={styles.stepSubheading}>
              {token
                ? "Siparişinizin gönderileceği kayıtlı adresinizi seçin veya yeni adres ekleyin."
                : "Üye olmadan hızlıca sipariş vermek için iletişim ve adres bilgilerinizi girin."}
            </Text>

            {token ? (
              <View>
                {addresses.map((addr) => {
                  const isSelected = selectedAddress?.id === addr.id;
                  return (
                    <TouchableOpacity
                      key={addr.id}
                      activeOpacity={0.88}
                      onPress={() => setSelectedAddressId(addr.id)}
                      style={[
                        styles.optionCard,
                        SHADOWS.xs,
                        isSelected && styles.optionCardSelected,
                      ]}
                    >
                      <View style={styles.optionRadio}>
                        <Ionicons
                          name={isSelected ? "radio-button-on" : "radio-button-off"}
                          size={22}
                          color={isSelected ? COLORS.primary : COLORS.textSecondary}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.optionTitleRow}>
                          <Text style={styles.optionTitle}>{addr.title}</Text>
                          {addr.isDefault ? (
                            <View style={styles.badgePill}>
                              <Text style={styles.badgePillText}>Varsayılan</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.optionDesc}>{addr.detail}</Text>
                        {addr.note ? (
                          <Text style={styles.optionNote}>Not: {addr.note}</Text>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}

                <Button
                  title="Yeni Teslimat Adresi Ekle"
                  icon="add-circle-outline"
                  variant="secondary"
                  onPress={() => setAddAddressModalVisible(true)}
                  style={{ marginTop: 6 }}
                />
              </View>
            ) : (
              <View style={[styles.formCard, SHADOWS.xs]}>
                <Input
                  label="Ad Soyad *"
                  placeholder="Örn: Ahmet Yılmaz"
                  leftIcon="person-outline"
                  value={guestFullName}
                  onChangeText={setGuestFullName}
                  error={guestErrors.fullName}
                />
                <Input
                  label="Cep Telefonu *"
                  placeholder="05XX XXX XX XX"
                  leftIcon="call-outline"
                  keyboardType="phone-pad"
                  maxLength={14}
                  value={guestPhone}
                  onChangeText={setGuestPhone}
                  error={guestErrors.phone}
                />
                <Input
                  label="E-posta (İsteğe Bağlı)"
                  placeholder="ornek@eposta.com"
                  leftIcon="mail-outline"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={guestEmail}
                  onChangeText={setGuestEmail}
                />
                <Input
                  label="Açık Teslimat Adresi *"
                  placeholder="Mahalle, sokak, bina no, kat ve daire bilgisi..."
                  leftIcon="location-outline"
                  multiline
                  value={guestDetail}
                  onChangeText={setGuestDetail}
                  error={guestErrors.detail}
                />
                <Input
                  label="Kurye Notu (İsteğe Bağlı)"
                  placeholder="Örn: Güvenliğe bırakabilirsiniz / zili çalmayın"
                  leftIcon="document-text-outline"
                  value={guestNote}
                  onChangeText={setGuestNote}
                />
              </View>
            )}
          </View>
        ) : null}

        {/* STEP 2: DELIVERY OPTIONS */}
        {step === 2 ? (
          <View>
            <Text style={styles.stepHeading}>Teslimat Tercihi</Text>
            <Text style={styles.stepSubheading}>
              Siparişinizin size nasıl teslim edilmesini istediğinizi seçin.
            </Text>

            {DELIVERY_OPTIONS.map((opt) => {
              const isSelected = selectedDeliveryId === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  activeOpacity={0.88}
                  onPress={() => setSelectedDeliveryId(opt.id)}
                  style={[
                    styles.optionCard,
                    SHADOWS.xs,
                    isSelected && styles.optionCardSelected,
                  ]}
                >
                  <View style={styles.optionRadio}>
                    <Ionicons
                      name={isSelected ? "radio-button-on" : "radio-button-off"}
                      size={22}
                      color={isSelected ? COLORS.primary : COLORS.textSecondary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.optionTitleRow}>
                      <Text style={styles.optionTitle}>{opt.title}</Text>
                      <View style={styles.badgePill}>
                        <Text style={styles.badgePillText}>{opt.badge}</Text>
                      </View>
                    </View>
                    <Text style={styles.optionDesc}>{opt.description}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}

            <View style={[styles.formCard, SHADOWS.xs, { marginTop: SPACING.sm }]}>
              <Input
                label="Ek Teslimat Notu (İsteğe Bağlı)"
                placeholder="Kuryemiz için eklemek istediğiniz bir not varsa yazın..."
                leftIcon="chatbox-ellipses-outline"
                value={deliveryExtraNote}
                onChangeText={setDeliveryExtraNote}
                containerStyle={{ marginBottom: 0 }}
              />
            </View>
          </View>
        ) : null}

        {/* STEP 3: PAYMENT METHOD */}
        {step === 3 ? (
          <View>
            <Text style={styles.stepHeading}>Ödeme Yöntemi</Text>
            <Text style={styles.stepSubheading}>
              Teslimat sırasında kapıda nakit veya kapıda POS cihazı ile kartla ödeme yapabilirsiniz.
            </Text>

            {initialPaymentMethods.map((method) => {
              const isSelected = selectedPaymentId === method.id;
              return (
                <TouchableOpacity
                  key={method.id}
                  activeOpacity={0.88}
                  onPress={() => setSelectedPaymentId(method.id)}
                  style={[
                    styles.optionCard,
                    SHADOWS.xs,
                    isSelected && styles.optionCardSelected,
                  ]}
                >
                  <View style={styles.paymentIconCircle}>
                    <Ionicons
                      name={method.id === "cash" ? "cash-outline" : "card-outline"}
                      size={22}
                      color={isSelected ? COLORS.primary : COLORS.textSecondary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.optionTitle}>{method.label}</Text>
                    {method.description ? (
                      <Text style={styles.optionDesc}>{method.description}</Text>
                    ) : null}
                  </View>
                  <Ionicons
                    name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                    size={22}
                    color={isSelected ? COLORS.primary : COLORS.border}
                  />
                </TouchableOpacity>
              );
            })}

            <View style={styles.securityInfoBox}>
              <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.primary} />
              <Text style={styles.securityInfoText}>
                Uygulama içerisinde kredi kartı numarası veya CVV bilgisi saklanmaz. Ödemeniz teslimat anında güvenle alınır.
              </Text>
            </View>
          </View>
        ) : null}

        {/* STEP 4: ORDER SUMMARY */}
        {step === 4 ? (
          <View>
            <Text style={styles.stepHeading}>Sipariş Özeti & Onay</Text>
            <Text style={styles.stepSubheading}>
              Lütfen siparişinizi onaylamadan önce teslimat ve ödeme bilgilerinizi kontrol edin.
            </Text>

            {/* Address Summary */}
            <View style={[styles.summaryBox, SHADOWS.xs]}>
              <View style={styles.summaryBoxHeader}>
                <View style={styles.summaryBoxTitleRow}>
                  <Ionicons name="location-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.summaryBoxTitle}>Teslimat Adresi</Text>
                </View>
                <TouchableOpacity onPress={() => setStep(1)}>
                  <Text style={styles.editLink}>Değiştir</Text>
                </TouchableOpacity>
              </View>
              {token && selectedAddress ? (
                <>
                  <Text style={styles.summaryPrimaryText}>{selectedAddress.title}</Text>
                  <Text style={styles.summarySecondaryText}>{selectedAddress.detail}</Text>
                </>
              ) : (
                <>
                  <Text style={styles.summaryPrimaryText}>
                    {guestFullName} • {guestPhone}
                  </Text>
                  <Text style={styles.summarySecondaryText}>{guestDetail}</Text>
                </>
              )}
              <Text style={styles.summaryDeliveryTag}>
                Tercih: {selectedDelivery.title}
              </Text>
            </View>

            {/* Payment Summary */}
            <View style={[styles.summaryBox, SHADOWS.xs]}>
              <View style={styles.summaryBoxHeader}>
                <View style={styles.summaryBoxTitleRow}>
                  <Ionicons name="wallet-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.summaryBoxTitle}>Ödeme Yöntemi</Text>
                </View>
                <TouchableOpacity onPress={() => setStep(3)}>
                  <Text style={styles.editLink}>Değiştir</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.summaryPrimaryText}>{selectedPayment.label}</Text>
              <Text style={styles.summarySecondaryText}>{selectedPayment.description}</Text>
            </View>

            {/* Items Summary */}
            <View style={[styles.summaryBox, SHADOWS.xs]}>
              <Text style={[styles.summaryBoxTitle, { marginBottom: 10 }]}>
                Sepetteki Ürünler ({totalItems})
              </Text>
              {cart.map((item) => (
                <View key={item.productId} style={styles.lineItemRow}>
                  <View style={styles.lineItemThumb}>
                    <ProductImage
                      imageUrl={item.image}
                      productId={item.productId}
                      productName={item.title}
                      variant="thumb"
                      size={36}
                      borderRadius={6}
                    />
                  </View>
                  <Text style={styles.lineItemQty}>{item.quantity}x</Text>
                  <Text style={styles.lineItemName} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.lineItemPrice}>
                    {formatPrice(item.unitPrice * item.quantity)}
                  </Text>
                </View>
              ))}

              <View style={styles.divider} />

              <View style={styles.costRow}>
                <Text style={styles.costLabel}>Ara Toplam</Text>
                <Text style={styles.costVal}>{formatPrice(subtotalOriginal)}</Text>
              </View>
              {campaignDiscount > 0 ? (
                <View style={styles.costRow}>
                  <Text style={[styles.costLabel, { color: COLORS.campaign }]}>
                    Kampanya İndirimi
                  </Text>
                  <Text style={[styles.costVal, { color: COLORS.campaign }]}>
                    -{formatPrice(campaignDiscount)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.costRow}>
                <Text style={styles.costLabel}>Teslimat Ücreti</Text>
                <Text style={[styles.costVal, { color: COLORS.accentDark }]}>Ücretsiz</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.costRow}>
                <Text style={styles.grandTotalLabel}>Toplam Tutar</Text>
                <Text style={styles.grandTotalVal}>{formatPrice(totalAmount)}</Text>
              </View>
            </View>

            {/* Legal Agreements Links */}
            <View style={styles.legalLinksRow}>
              <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.distance)}>
                <Text style={styles.legalLinkText}>Mesafeli Satış Sözleşmesi</Text>
              </TouchableOpacity>
              <Text style={{ color: COLORS.textMuted }}>•</Text>
              <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.privacy)}>
                <Text style={styles.legalLinkText}>Gizlilik Politikası</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Sticky Action Footer */}
      <View
        style={[
          styles.bottomFooter,
          SHADOWS.md,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <View style={styles.footerAmountCol}>
          <Text style={styles.footerAmountLabel}>Toplam</Text>
          <Text style={styles.footerAmountVal}>{formatPrice(totalAmount)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Button
            title={step === 4 ? "Siparişi Onayla" : "Devam Et"}
            rightIcon={step === 4 ? "checkmark-circle-outline" : "arrow-forward"}
            loading={submittingOrder}
            onPress={handleNextStep}
            size="lg"
          />
        </View>
      </View>

      {/* Add Address Modal for Authenticated Users */}
      <Modal
        visible={addAddressModalVisible}
        onClose={() => setAddAddressModalVisible(false)}
        title="Yeni Teslimat Adresi"
      >
        <View>
          <View style={styles.tagPresetRow}>
            {["Ev", "İş", "Diğer"].map((preset) => (
              <TouchableOpacity
                key={preset}
                onPress={() => setNewAddrTitle(preset)}
                style={[
                  styles.presetChip,
                  newAddrTitle === preset && styles.presetChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    newAddrTitle === preset && styles.presetChipTextActive,
                  ]}
                >
                  {preset}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Input
            label="Adres Başlığı"
            value={newAddrTitle}
            onChangeText={setNewAddrTitle}
            placeholder="Ev, İş..."
          />
          <Input
            label="Açık Adres *"
            value={newAddrDetail}
            onChangeText={setNewAddrDetail}
            placeholder="Mahalle, sokak, bina ve daire no..."
            multiline
          />
          <Input
            label="Adres Tarifi / Not"
            value={newAddrNote}
            onChangeText={setNewAddrNote}
            placeholder="İsteğe bağlı kurye notu"
          />
          <Button
            title="Adresi Kaydet"
            loading={savingAddress}
            onPress={handleCreateQuickAddress}
          />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  stepperBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  stepNode: {
    alignItems: "center",
  },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  stepCircleCurrent: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  stepCircleDone: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  stepNumber: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textSecondary,
  },
  stepNumberActive: {
    color: COLORS.white,
  },
  stepLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  stepLabelActive: {
    color: COLORS.primary,
    fontWeight: "700",
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: COLORS.border,
    marginHorizontal: 6,
    marginBottom: 14,
  },
  stepLineActive: {
    backgroundColor: COLORS.accent,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 120,
  },
  stepHeading: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 4,
  },
  stepSubheading: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    lineHeight: 19,
    marginBottom: SPACING.md,
  },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
  },
  optionCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  optionRadio: {
    marginRight: 12,
  },
  optionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  optionDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  optionNote: {
    fontSize: 12,
    color: COLORS.primary,
    marginTop: 4,
    fontWeight: "600",
  },
  badgePill: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  badgePillText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: COLORS.primary,
  },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  paymentIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  securityInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.xs,
    gap: 10,
  },
  securityInfoText: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.primary,
    lineHeight: 18,
    fontWeight: "500",
  },
  summaryBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  summaryBoxHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  summaryBoxTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  summaryBoxTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.text,
  },
  editLink: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary,
  },
  summaryPrimaryText: {
    fontSize: 14.5,
    fontWeight: "700",
    color: COLORS.text,
  },
  summarySecondaryText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  summaryDeliveryTag: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary,
    marginTop: 6,
  },
  lineItemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  lineItemThumb: {
    width: 36,
    height: 36,
    borderRadius: 6,
    overflow: "hidden",
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  lineItemQty: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.primary,
    width: 30,
  },
  lineItemName: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.text,
    marginRight: 8,
  },
  lineItemPrice: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.text,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: 10,
  },
  costRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  costLabel: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
  },
  costVal: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.text,
  },
  grandTotalLabel: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
  },
  grandTotalVal: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.primary,
  },
  legalLinksRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    gap: 10,
  },
  legalLinkText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textDecorationLine: "underline",
  },
  bottomFooter: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 14,
  },
  footerAmountCol: {
    minWidth: 92,
  },
  footerAmountLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: "600",
  },
  footerAmountVal: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.primary,
  },
  successWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.xl,
  },
  successIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.accent,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.lg,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 8,
  },
  successSubtitle: {
    fontSize: 14.5,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: SPACING.lg,
  },
  orderIdCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    marginBottom: SPACING.xl,
  },
  orderIdLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.textSecondary,
    letterSpacing: 0.5,
  },
  orderIdValue: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.primary,
    marginTop: 2,
  },
  successActions: {
    width: "100%",
  },
  tagPresetRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presetChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
  },
  presetChipTextActive: {
    color: COLORS.white,
    fontWeight: "700",
  },
});
