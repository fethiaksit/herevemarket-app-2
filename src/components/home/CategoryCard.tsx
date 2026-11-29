import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";

type Props = {
  id: string;
  name: string;
  count?: number;
  isSelected?: boolean;
  onPress: () => void;
  variant?: "pill" | "grid";
};

export function getCategoryVisual(name: string): {
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  bg: string;
} {
  const lower = (name || "").toLowerCase();
  if (lower.includes("süt") || lower.includes("kahvaltı") || lower.includes("peynir")) {
    return { icon: "nutrition-outline", tint: "#0284C7", bg: "#E0F2FE" };
  }
  if (lower.includes("içecek") || lower.includes("su")) {
    return { icon: "water-outline", tint: "#0369A1", bg: "#E0F2FE" };
  }
  if (lower.includes("temel") || lower.includes("gıda") || lower.includes("yağ") || lower.includes("ekmek")) {
    return { icon: "basket-outline", tint: "#14532D", bg: "#DCFCE7" };
  }
  if (lower.includes("atıştırmalık") || lower.includes("çikolata") || lower.includes("bisküvi")) {
    return { icon: "ice-cream-outline", tint: "#B45309", bg: "#FEF3C7" };
  }
  if (lower.includes("et") || lower.includes("tavuk") || lower.includes("balık")) {
    return { icon: "restaurant-outline", tint: "#DC2626", bg: "#FEE2E2" };
  }
  if (lower.includes("temizlik") || lower.includes("deterjan") || lower.includes("ev")) {
    return { icon: "sparkles-outline", tint: "#7C3AED", bg: "#EDE9FE" };
  }
  if (lower.includes("kişisel") || lower.includes("bakım")) {
    return { icon: "heart-circle-outline", tint: "#DB2777", bg: "#FCE7F3" };
  }
  if (lower.includes("fırsat") || lower.includes("kampanya")) {
    return { icon: "pricetag-outline", tint: "#DC2626", bg: "#FEF2F2" };
  }
  return { icon: "cube-outline", tint: COLORS.primary, bg: COLORS.primaryLight };
}

export const CategoryCard: React.FC<Props> = ({
  name,
  count,
  isSelected = false,
  onPress,
  variant = "grid",
}) => {
  const visual = getCategoryVisual(name);

  if (variant === "pill") {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        style={[styles.pill, isSelected && styles.pillActive]}
      >
        <View style={[styles.pillIconWrap, { backgroundColor: isSelected ? "rgba(255,255,255,0.2)" : visual.bg }]}>
          <Ionicons name={visual.icon} size={15} color={isSelected ? COLORS.white : visual.tint} />
        </View>
        <Text style={[styles.pillText, isSelected && styles.pillTextActive]} numberOfLines={1}>
          {name}
        </Text>
        {count != null && count > 0 ? (
          <View style={[styles.countBadge, isSelected && styles.countBadgeActive]}>
            <Text style={[styles.countText, isSelected && styles.countTextActive]}>{count}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.gridCard, SHADOWS.xs, isSelected && styles.gridCardSelected]}
    >
      <View style={[styles.iconBox, { backgroundColor: visual.bg }]}>
        <Ionicons name={visual.icon} size={22} color={visual.tint} />
      </View>
      <Text style={[styles.gridName, isSelected && styles.gridNameSelected]} numberOfLines={2}>
        {name}
      </Text>
      {count != null ? (
        <Text style={styles.gridCount}>{count} ürün</Text>
      ) : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginRight: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  pillIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 7,
  },
  pillText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
  },
  pillTextActive: {
    color: COLORS.white,
    fontWeight: "700",
  },
  countBadge: {
    marginLeft: 6,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  countBadgeActive: {
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  countText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.textSecondary,
  },
  countTextActive: {
    color: COLORS.white,
  },
  gridCard: {
    width: 96,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.xs,
    alignItems: "center",
    marginRight: 10,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  gridCardSelected: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
    backgroundColor: COLORS.primarySoft,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  gridName: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
    minHeight: 32,
  },
  gridNameSelected: {
    color: COLORS.primary,
  },
  gridCount: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
    fontWeight: "500",
  },
});
