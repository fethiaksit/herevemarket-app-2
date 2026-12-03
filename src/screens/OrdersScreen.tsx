import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ProductImage } from "../components/product/ProductImage";
import { OrderTrackingCard } from "../components/orders/OrderTrackingCard";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Modal } from "../components/ui/Modal";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import { normalizeApiError } from "../services/api/client";
import { cancelOrder, getUserOrders, UserOrderRecord } from "../services/api/orders";
import { useCatalog } from "../store/CatalogStore";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";
import { formatPrice } from "../utils/cartPrice";

type Props = NativeStackScreenProps<MainStackParamList, typeof ROUTES.ORDERS>;
type OrderTab = "active" | "past";

export function getOrderStatusMeta(status: string): {
  label: string;
  color: string;
  bg: string;
  icon: keyof typeof Ionicons.glyphMap;
  isActive: boolean;
  canCancel: boolean;
} {
  const s = (status || "pending").toLowerCase();
  if (s === "pending") {
    return {
      label: "Sipariş Alındı",
      color: "#D97706",
      bg: "#FEF3C7",
      icon: "time-outline",
      isActive: true,
      canCancel: true,
    };
  }
  if (s === "confirmed" || s === "approved") {
    return {
      label: "Onaylandı",
      color: COLORS.primary,
      bg: COLORS.primaryLight,
      icon: "checkmark-outline",
      isActive: true,
      canCancel: true,
    };
  }
  if (s === "processing" || s === "preparing") {
    return {
      label: "Hazırlanıyor",
      color: COLORS.primary,
      bg: COLORS.primaryLight,
      icon: "cube-outline",
      isActive: true,
      canCancel: false,
    };
  }
  if (s === "ready") {
    return {
      label: "Teslimata Hazır",
      color: "#0F766E",
      bg: "#CCFBF1",
      icon: "bag-check-outline",
      isActive: true,
      canCancel: false,
    };
  }
  if (s === "assigned") {
    return {
      label: "Kurye Atandı",
      color: "#0284C7",
      bg: "#E0F2FE",
      icon: "person-outline",
      isActive: true,
      canCancel: false,
    };
  }
  if (s === "shipped" || s === "on_the_way" || s === "out_for_delivery") {
    return {
      label: "Yola Çıktı",
      color: "#0284C7",
      bg: "#E0F2FE",
      icon: "bicycle-outline",
      isActive: true,
      canCancel: false,
    };
  }
  if (s === "delivery_failed") {
    return {
      label: "Teslim Edilemedi",
      color: COLORS.campaign,
      bg: COLORS.campaignSoft,
      icon: "alert-circle-outline",
      isActive: false,
      canCancel: false,
    };
  }
  if (s === "delivered" || s === "completed") {
    return {
      label: "Teslim Edildi",
      color: COLORS.accentDark,
      bg: COLORS.primarySoft,
      icon: "checkmark-circle-outline",
      isActive: false,
      canCancel: false,
    };
  }
  if (s === "cancelled" || s === "canceled") {
    return {
      label: "İptal Edildi",
      color: COLORS.campaign,
      bg: COLORS.campaignSoft,
      icon: "close-circle-outline",
      isActive: false,
      canCancel: false,
    };
  }
  return {
    label: status || "Alındı",
    color: COLORS.primary,
    bg: COLORS.primaryLight,
    icon: "receipt-outline",
    isActive: true,
    canCancel: false,
  };
}

export default function OrdersScreen({ navigation }: Props) {
  const { token } = useAuth();
  const { setActiveTab, getProductById } = useCatalog();
  const [orders, setOrders] = useState<UserOrderRecord[]>([]);
  const [tab, setTab] = useState<OrderTab>("active");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<UserOrderRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(
    async (isRefresh = false) => {
      if (!token) {
        setOrders([]);
        setLoading(false);
        return;
      }
      isRefresh ? setRefreshing(true) : setLoading(true);
      setError(null);
      try {
        const res = await getUserOrders(token, 1, 50);
        setOrders(res.data || []);
      } catch (err) {
        const normalized = normalizeApiError(err);
        setError(normalized.message || "Siparişler alınamadı.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadOrders(false);
  }, [loadOrders]);

  const handleCancelOrder = (order: UserOrderRecord) => {
    Alert.alert(
      "Siparişi İptal Et",
      `#${order.id.slice(-8).toUpperCase()} numaralı siparişinizi iptal etmek istediğinize emin misiniz?`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Siparişi İptal Et",
          style: "destructive",
          onPress: async () => {
            setCancellingId(order.id);
            try {
              await cancelOrder(order.id, token);
              await loadOrders(true);
              setSelectedOrder(null);
              Alert.alert("İptal Edildi", "Siparişiniz başarıyla iptal edildi.");
            } catch (err) {
              const normalized = normalizeApiError(err);
              Alert.alert("Hata", normalized.message || "Sipariş iptal edilemedi.");
            } finally {
              setCancellingId(null);
            }
          },
        },
      ]
    );
  };

  const filteredOrders = orders.filter((o) => {
    const meta = getOrderStatusMeta(o.status);
    return tab === "active" ? meta.isActive : !meta.isActive;
  });

  if (!token) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Siparişlerim" showBack variant="primary" />
        <View style={{ flex: 1, justifyContent: "center" }}>
          <EmptyState
            icon="receipt-outline"
            title="Giriş Yapmanız Gerekiyor"
            description="Sipariş geçmişinizi görüntülemek ve aktif siparişlerinizi takip etmek için lütfen giriş yapın."
            actionTitle="Giriş Yap"
            onAction={() => navigation.navigate(ROUTES.LOGIN)}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Siparişlerim"
        subtitle={`${orders.length} toplam sipariş`}
        showBack
        variant="primary"
      />

      <View style={styles.segmentBar}>
        <TouchableOpacity
          onPress={() => setTab("active")}
          style={[styles.segmentBtn, tab === "active" && styles.segmentBtnActive]}
        >
          <Text style={[styles.segmentText, tab === "active" && styles.segmentTextActive]}>
            Aktif Siparişler ({orders.filter((o) => getOrderStatusMeta(o.status).isActive).length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setTab("past")}
          style={[styles.segmentBtn, tab === "past" && styles.segmentBtnActive]}
        >
          <Text style={[styles.segmentText, tab === "past" && styles.segmentTextActive]}>
            Geçmiş Siparişler ({orders.filter((o) => !getOrderStatusMeta(o.status).isActive).length})
          </Text>
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: SPACING.md }}>
          <ErrorState message={error} onRetry={() => loadOrders(false)} />
        </View>
      ) : null}

      {loading ? (
        <View style={{ padding: SPACING.md, gap: 12 }}>
          <Skeleton height={130} borderRadius={RADIUS.md} />
          <Skeleton height={130} borderRadius={RADIUS.md} />
        </View>
      ) : (
        <FlatList
          data={filteredOrders}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadOrders(true)}
              tintColor={COLORS.primary}
            />
          }
          renderItem={({ item }) => {
            const meta = getOrderStatusMeta(item.status);
            const dateStr = item.createdAt
              ? new Date(item.createdAt).toLocaleString("tr-TR", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";
            const total = Number(item.total ?? item.totalPrice ?? 0);

            return (
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => setSelectedOrder(item)}
                style={[styles.orderCard, SHADOWS.xs]}
              >
                <View style={styles.cardTopRow}>
                  <View>
                    <Text style={styles.orderCode}>
                      Sipariş #{item.id.slice(-8).toUpperCase()}
                    </Text>
                    <Text style={styles.orderDate}>{dateStr}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
                    <Ionicons name={meta.icon} size={14} color={meta.color} />
                    <Text style={[styles.statusText, { color: meta.color }]}>
                      {meta.label}
                    </Text>
                  </View>
                </View>

                <View style={styles.divider} />

                <View style={styles.orderThumbsRow}>
                  {(item.items || []).slice(0, 4).map((line, idx) => {
                    const matched = getProductById(line.productId);
                    return (
                      <View key={`${line.productId}-${idx}`} style={styles.orderThumbBox}>
                        <ProductImage
                          imagePath={matched?.imagePath}
                          imageUrl={matched?.image}
                          productId={line.productId}
                          barcode={matched?.barcode}
                          productName={line.name}
                          variant="thumb"
                          size={40}
                          borderRadius={8}
                        />
                      </View>
                    );
                  })}
                </View>

                <Text style={styles.itemsPreview} numberOfLines={2}>
                  {(item.items || [])
                    .map((i) => `${i.quantity}x ${i.name}`)
                    .join(", ")}
                </Text>

                {item.customer?.detail ? (
                  <View style={styles.addressRow}>
                    <Ionicons
                      name="location-outline"
                      size={14}
                      color={COLORS.textSecondary}
                    />
                    <Text style={styles.addressText} numberOfLines={1}>
                      {item.customer.title ? `${item.customer.title}: ` : ""}
                      {item.customer.detail}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.cardBottomRow}>
                  <View>
                    <Text style={styles.totalCaption}>Toplam Tutar</Text>
                    <Text style={styles.totalAmount}>{formatPrice(total)}</Text>
                  </View>

                  <View style={styles.cardActionsRow}>
                    {meta.canCancel ? (
                      <Button
                        title="İptal Et"
                        variant="danger"
                        size="sm"
                        fullWidth={false}
                        loading={cancellingId === item.id}
                        onPress={() => handleCancelOrder(item)}
                      />
                    ) : null}
                    <Button
                      title="Detay"
                      variant="secondary"
                      size="sm"
                      fullWidth={false}
                      onPress={() => setSelectedOrder(item)}
                    />
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title={
                tab === "active"
                  ? "Aktif Siparişiniz Yok"
                  : "Geçmiş Siparişiniz Bulunmuyor"
              }
              description="İhtiyacınız olan ürünleri sepetinize ekleyerek hemen sipariş oluşturabilirsiniz."
              actionTitle="Alışverişe Başla"
              onAction={() => {
                setActiveTab("home");
                navigation.navigate(ROUTES.HOME);
              }}
            />
          }
        />
      )}

      <Modal
        visible={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={
          selectedOrder
            ? `Sipariş #${selectedOrder.id.slice(-8).toUpperCase()}`
            : "Sipariş Detayı"
        }
      >
        {selectedOrder ? (
          <View style={{ gap: 10 }}>
            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Durum</Text>
              <Text style={styles.modalVal}>
                {getOrderStatusMeta(selectedOrder.status).label}
              </Text>
            </View>
            <OrderTrackingCard orderId={selectedOrder.id} token={token} />

            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Ödeme Yöntemi</Text>
              <Text style={styles.modalVal}>
                {selectedOrder.paymentMethod === "cash"
                  ? "Kapıda Nakit"
                  : selectedOrder.paymentMethod === "card"
                  ? "Kapıda Kart"
                  : selectedOrder.paymentMethod}
              </Text>
            </View>
            {selectedOrder.customer?.detail ? (
              <View style={styles.modalAddressBox}>
                <Text style={styles.modalSectionTitle}>Teslimat Adresi</Text>
                <Text style={styles.modalAddressText}>
                  {selectedOrder.customer.title} — {selectedOrder.customer.detail}
                </Text>
                {selectedOrder.customer.note ? (
                  <Text style={styles.modalNoteText}>
                    Not: {selectedOrder.customer.note}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Text style={styles.modalSectionTitle}>Ürünler</Text>
            {(selectedOrder.items || []).map((line, idx) => {
              const matched = getProductById(line.productId);
              return (
                <View key={`${line.productId}-${idx}`} style={styles.modalLineItem}>
                  <View style={styles.modalLineThumb}>
                    <ProductImage
                      imagePath={matched?.imagePath}
                      imageUrl={matched?.image}
                      productId={line.productId}
                      barcode={matched?.barcode}
                      productName={line.name}
                      variant="thumb"
                      size={36}
                      borderRadius={6}
                    />
                  </View>
                  <Text style={styles.modalLineQty}>{line.quantity}x</Text>
                  <Text style={styles.modalLineName}>{line.name}</Text>
                  <Text style={styles.modalLinePrice}>
                    {formatPrice(
                      Number(line.totalLinePrice ?? (line.unitPrice ?? line.price) * line.quantity)
                    )}
                  </Text>
                </View>
              );
            })}

            <View style={styles.divider} />
            <View style={styles.modalRow}>
              <Text style={styles.modalGrandLabel}>Toplam Tutar</Text>
              <Text style={styles.modalGrandVal}>
                {formatPrice(
                  Number(selectedOrder.total ?? selectedOrder.totalPrice ?? 0)
                )}
              </Text>
            </View>

            {getOrderStatusMeta(selectedOrder.status).canCancel ? (
              <Button
                title="Siparişi İptal Et"
                variant="danger"
                loading={cancellingId === selectedOrder.id}
                onPress={() => handleCancelOrder(selectedOrder)}
                style={{ marginTop: 8 }}
              />
            ) : null}
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  segmentBar: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    padding: 8,
    marginHorizontal: SPACING.md,
    marginTop: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: "center",
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.white,
  },
  listContent: {
    padding: SPACING.md,
    paddingBottom: 40,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  orderCode: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.text,
  },
  orderDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    gap: 5,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "800",
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: 10,
  },
  orderThumbsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  orderThumbBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  modalLineThumb: {
    width: 36,
    height: 36,
    borderRadius: 6,
    overflow: "hidden",
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  itemsPreview: {
    fontSize: 13.5,
    color: COLORS.text,
    fontWeight: "500",
    lineHeight: 19,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 5,
  },
  addressText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  cardBottomRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: 12,
  },
  totalCaption: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  totalAmount: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.primary,
  },
  cardActionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  modalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalLabel: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
  },
  modalVal: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
  },
  modalAddressBox: {
    backgroundColor: COLORS.surfaceMuted,
    padding: 12,
    borderRadius: RADIUS.sm,
  },
  modalSectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 4,
  },
  modalAddressText: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 18,
  },
  modalNoteText: {
    fontSize: 12,
    color: COLORS.primary,
    marginTop: 4,
  },
  modalLineItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
  },
  modalLineQty: {
    width: 28,
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.primary,
  },
  modalLineName: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.text,
  },
  modalLinePrice: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.text,
  },
  modalGrandLabel: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
  },
  modalGrandVal: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.primary,
  },
});
