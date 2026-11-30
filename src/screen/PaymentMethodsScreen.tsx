import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { initialPaymentMethods } from "../constants/mockData";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";

export default function PaymentMethodsScreen() {
  return (
    <View style={styles.container}>
      <ScreenHeader title="Ödeme Seçenekleri" showBack variant="primary" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.securityBanner, SHADOWS.xs]}>
          <View style={styles.securityIcon}>
            <Ionicons name="shield-checkmark" size={22} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.securityTitle}>Kart Bilgisi Saklanmaz</Text>
            <Text style={styles.securityBody}>
              Güvenliğiniz için uygulamamızda kredi kartı numarası veya CVV kaydedilmez. Tüm ödemeler kapıda teslimat anında güvenle alınır.
            </Text>
          </View>
        </View>

        <Text style={styles.sectionHeading}>Aktif Ödeme Yöntemleri</Text>

        {initialPaymentMethods.map((method) => (
          <View key={method.id} style={[styles.methodCard, SHADOWS.xs]}>
            <View style={styles.methodIcon}>
              <Ionicons
                name={method.id === "cash" ? "cash-outline" : "card-outline"}
                size={22}
                color={COLORS.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.methodTitle}>{method.label}</Text>
              <Text style={styles.methodDesc}>{method.description}</Text>
            </View>
            <View style={styles.activeBadge}>
              <Text style={styles.activeBadgeText}>Aktif</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.md,
  },
  securityBanner: {
    flexDirection: "row",
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    marginBottom: SPACING.lg,
    gap: 12,
  },
  securityIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  securityTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.primary,
  },
  securityBody: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 19,
    marginTop: 3,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 10,
  },
  methodCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    gap: 12,
  },
  methodIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  methodTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
  },
  methodDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  activeBadge: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.primary,
  },
});
