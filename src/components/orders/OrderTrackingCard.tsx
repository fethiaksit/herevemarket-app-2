import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getOrderTracking, OrderTrackingData } from "../../services/api/orders";
import { COLORS, RADIUS, SPACING } from "../../theme";
import { LiveTrackingMap } from "./LiveTrackingMap";

const TIMELINE_STEPS = [
  { key: "pending", label: "Sipariş Alındı" },
  { key: "confirmed", label: "Onaylandı" },
  { key: "preparing", label: "Hazırlanıyor" },
  { key: "ready", label: "Teslimata Hazır" },
  { key: "assigned", label: "Kurye Atandı" },
  { key: "out_for_delivery", label: "Yola Çıktı" },
  { key: "delivered", label: "Teslim Edildi" },
];

function stepIndexForStatus(status: string): number {
  const s = (status || "pending").toLowerCase();
  if (s === "approved") return 1;
  if (s === "processing") return 2;
  if (s === "shipped") return 5;
  const idx = TIMELINE_STEPS.findIndex((st) => st.key === s);
  return idx >= 0 ? idx : 0;
}

type Props = {
  orderId: string;
  token?: string | null;
};

export function OrderTrackingCard({ orderId, token }: Props) {
  const [tracking, setTracking] = useState<OrderTrackingData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadTracking = useCallback(async () => {
    try {
      const data = await getOrderTracking(orderId, token);
      if (data) setTracking(data);
    } catch {
      // keep existing state on transient poll error
    } finally {
      setLoading(false);
    }
  }, [orderId, token]);

  useEffect(() => {
    setLoading(true);
    loadTracking();
    const interval = setInterval(() => {
      loadTracking();
    }, 8000);
    return () => clearInterval(interval);
  }, [loadTracking]);

  if (loading && !tracking) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator size="small" color={COLORS.primary} />
        <Text style={styles.loadingText}>Teslimat durumu yükleniyor...</Text>
      </View>
    );
  }

  if (!tracking) return null;

  const isTerminal =
    tracking.status === "delivered" ||
    tracking.status === "cancelled" ||
    tracking.status === "delivery_failed";
  const currentIdx = stepIndexForStatus(tracking.status);

  const deliveryPoint =
    typeof tracking.deliveryAddress?.latitude === "number" &&
    typeof tracking.deliveryAddress?.longitude === "number" &&
    (tracking.deliveryAddress.latitude !== 0 || tracking.deliveryAddress.longitude !== 0)
      ? {
          latitude: tracking.deliveryAddress.latitude,
          longitude: tracking.deliveryAddress.longitude,
        }
      : null;

  const courierPoint =
    tracking.liveTrackingActive && tracking.courierLocation
      ? {
          latitude: tracking.courierLocation.latitude,
          longitude: tracking.courierLocation.longitude,
        }
      : null;

  const lastUpdateTime = tracking.courierLocation?.recordedAt
    ? new Date(tracking.courierLocation.recordedAt).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return (
    <View style={styles.wrap}>
      {tracking.deliveryCode && !isTerminal ? (
        <View style={styles.codeCard}>
          <View style={styles.codeHeader}>
            <Ionicons name="shield-checkmark" size={18} color={COLORS.primary} />
            <Text style={styles.codeTitle}>Teslimat Doğrulama Kodunuz</Text>
          </View>
          <Text style={styles.codeDigits}>{tracking.deliveryCode}</Text>
          <Text style={styles.codeHint}>
            Siparişinizi teslim alırken bu tek kullanımlık 6 haneli kodu kuryeye söyleyin.
          </Text>
        </View>
      ) : null}

      <View style={styles.timelineCard}>
        <Text style={styles.sectionTitle}>Teslimat Aşamaları</Text>
        {tracking.status === "cancelled" ? (
          <Text style={styles.errorStatus}>Bu sipariş iptal edildi.</Text>
        ) : tracking.status === "delivery_failed" ? (
          <Text style={styles.errorStatus}>
            Teslimat sırasında sorun bildirildi. Müşteri hizmetleri sizinle iletişime geçecektir.
          </Text>
        ) : (
          <View style={styles.stepsList}>
            {TIMELINE_STEPS.map((st, idx) => {
              const reached = idx <= currentIdx;
              const isCurrent = idx === currentIdx;
              return (
                <View key={st.key} style={styles.stepRow}>
                  <View
                    style={[
                      styles.stepDot,
                      reached && styles.stepDotReached,
                      isCurrent && styles.stepDotCurrent,
                    ]}
                  />
                  <Text
                    style={[
                      styles.stepText,
                      reached && styles.stepTextReached,
                      isCurrent && styles.stepTextCurrent,
                    ]}
                  >
                    {st.label}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {tracking.liveTrackingActive ? (
        <View style={styles.mapCard}>
          <View style={styles.mapHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="bicycle" size={17} color="#0284C7" />
              <Text style={styles.sectionTitle}>
                {tracking.courier?.name
                  ? `Kurye: ${tracking.courier.name}`
                  : "Canlı Kurye Takibi"}
              </Text>
            </View>
            {lastUpdateTime ? (
              <Text style={[styles.lastUpdated, tracking.courierLocation?.isStale && styles.staleText]}>
                Son konum: {lastUpdateTime}
              </Text>
            ) : null}
          </View>

          {courierPoint || deliveryPoint ? (
            <LiveTrackingMap
              courierLocation={courierPoint}
              deliveryLocation={deliveryPoint}
              courierName={tracking.courier?.name}
            />
          ) : (
            <Text style={styles.mapFallback}>
              Kurye konum bilgisi bekleniyor. Konum paylaşıldığında harita otomatik güncellenir.
            </Text>
          )}

          {tracking.courierLocation?.isStale ? (
            <Text style={styles.staleNotice}>
              Son konum güncellemesi 2 dakikadan eski görünüyor; kurye hareket ettikçe yenilenecektir.
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  loadingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
  },
  loadingText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  codeCard: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    padding: 14,
    alignItems: "center",
    gap: 6,
  },
  codeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  codeTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary,
  },
  codeDigits: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: 8,
    color: COLORS.primary,
  },
  codeHint: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    textAlign: "center",
  },
  timelineCard: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    padding: 12,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  errorStatus: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.campaign,
  },
  stepsList: {
    gap: 6,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#CBD5E1",
  },
  stepDotReached: {
    backgroundColor: COLORS.accent,
  },
  stepDotCurrent: {
    backgroundColor: COLORS.primary,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  stepText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  stepTextReached: {
    color: COLORS.text,
    fontWeight: "600",
  },
  stepTextCurrent: {
    color: COLORS.primary,
    fontWeight: "800",
  },
  mapCard: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    padding: 12,
    gap: 8,
  },
  mapHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  lastUpdated: {
    fontSize: 11.5,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  staleText: {
    color: "#D97706",
  },
  staleNotice: {
    fontSize: 11.5,
    color: "#B45309",
  },
  mapFallback: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    paddingVertical: SPACING.xs,
  },
});
