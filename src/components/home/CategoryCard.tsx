import React from "react";
import { Image, ImageSourcePropType, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";
import { ProductImage } from "../product/ProductImage";

type Props = {
  id: string;
  name: string;
  imagePath?: string;
  imageUrl?: string;
  count?: number;
  isSelected?: boolean;
  onPress: () => void;
  variant?: "pill" | "grid";
};

const CATEGORY_AI_IMAGES: Record<string, ImageSourcePropType> = {
  icecek: require("../../../assets/categories/cat_icecek.webp"),
  atistirmalik: require("../../../assets/categories/cat_atistirmalik.webp"),
  sut_urunleri: require("../../../assets/categories/cat_sut_urunleri.webp"),
  kahvaltilik: require("../../../assets/categories/cat_kahvaltilik.webp"),
  temel_gida: require("../../../assets/categories/cat_temel_gida.webp"),
  bakliyat: require("../../../assets/categories/cat_bakliyat.webp"),
  unlu_mamuller: require("../../../assets/categories/cat_unlu_mamuller.webp"),
  sarkuteri: require("../../../assets/categories/cat_sarkuteri.webp"),
  dondurma: require("../../../assets/categories/cat_dondurma.webp"),
  dondurulmus_gida: require("../../../assets/categories/cat_dondurulmus_gida.webp"),
  temizlik: require("../../../assets/categories/cat_temizlik.webp"),
  kisisel_bakim: require("../../../assets/categories/cat_kisisel_bakim.webp"),
  kagit_urunleri: require("../../../assets/categories/cat_kagit_urunleri.webp"),
  ev_mutfak: require("../../../assets/categories/cat_ev_mutfak.webp"),
  tup: require("../../../assets/categories/cat_tup.webp"),
  bebek: require("../../../assets/categories/cat_bebek.webp"),
  kasa_onu: require("../../../assets/categories/cat_kasa_onu.webp"),
  hirdavat_zuccaciye: require("../../../assets/categories/cat_hirdavat_zuccaciye.webp"),
  caylar_kahveler: require("../../../assets/categories/cat_caylar_kahveler.webp"),
  teknoloji: require("../../../assets/categories/cat_teknoloji.webp"),
  et_tavuk_balik: require("../../../assets/categories/cat_et_tavuk_balik.webp"),
};

export function getCategoryVisual(name: string): {
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  bg: string;
  aiImage?: ImageSourcePropType;
} {
  const lower = (name || "").toLowerCase();
  if (lower.includes("kağıt") || lower.includes("peçete") || lower.includes("tuvalet")) {
    return { icon: "layers-outline", tint: "#0F766E", bg: "#CCFBF1", aiImage: CATEGORY_AI_IMAGES.kagit_urunleri };
  }
  if (lower.includes("tüp") || lower.includes("lpg")) {
    return { icon: "flame-outline", tint: "#0369A1", bg: "#E0F2FE", aiImage: CATEGORY_AI_IMAGES.tup };
  }
  if (lower.includes("bebek") || lower.includes("bez")) {
    return { icon: "happy-outline", tint: "#DB2777", bg: "#FCE7F3", aiImage: CATEGORY_AI_IMAGES.bebek };
  }
  if (lower.includes("kasa önü") || lower.includes("sakız")) {
    return { icon: "cart-outline", tint: "#B45309", bg: "#FEF3C7", aiImage: CATEGORY_AI_IMAGES.kasa_onu };
  }
  if (lower.includes("hırdavat") || lower.includes("züccaciye")) {
    return { icon: "hammer-outline", tint: "#475569", bg: "#F1F5F9", aiImage: CATEGORY_AI_IMAGES.hirdavat_zuccaciye };
  }
  if (lower.includes("ev") || lower.includes("mutfak")) {
    return { icon: "home-outline", tint: "#0F766E", bg: "#CCFBF1", aiImage: CATEGORY_AI_IMAGES.ev_mutfak };
  }
  if (lower.includes("çay") || lower.includes("kahve")) {
    return { icon: "cafe-outline", tint: "#92400E", bg: "#FEF3C7", aiImage: CATEGORY_AI_IMAGES.caylar_kahveler };
  }
  if (lower.includes("teknoloji") || lower.includes("elektronik") || lower.includes("aksesuar")) {
    return { icon: "headset-outline", tint: "#1D4ED8", bg: "#DBEAFE", aiImage: CATEGORY_AI_IMAGES.teknoloji };
  }
  if (lower.includes("et") || lower.includes("tavuk") || lower.includes("balık")) {
    return { icon: "restaurant-outline", tint: "#DC2626", bg: "#FEE2E2", aiImage: CATEGORY_AI_IMAGES.et_tavuk_balik };
  }
  if (lower.includes("süt") || lower.includes("peynir") || lower.includes("yoğurt")) {
    return { icon: "nutrition-outline", tint: "#0284C7", bg: "#E0F2FE", aiImage: CATEGORY_AI_IMAGES.sut_urunleri };
  }
  if (lower.includes("kahvaltı") || lower.includes("zeytin") || lower.includes("bal")) {
    return { icon: "sunny-outline", tint: "#D97706", bg: "#FEF3C7", aiImage: CATEGORY_AI_IMAGES.kahvaltilik };
  }
  if (lower.includes("içecek") || lower.includes("su")) {
    return { icon: "water-outline", tint: "#0369A1", bg: "#E0F2FE", aiImage: CATEGORY_AI_IMAGES.icecek };
  }
  if (lower.includes("bakliyat") || lower.includes("mercimek") || lower.includes("bulgur")) {
    return { icon: "leaf-outline", tint: "#15803D", bg: "#DCFCE7", aiImage: CATEGORY_AI_IMAGES.bakliyat };
  }
  if (lower.includes("unlu") || lower.includes("ekmek") || lower.includes("fırın")) {
    return { icon: "pizza-outline", tint: "#B45309", bg: "#FEF3C7", aiImage: CATEGORY_AI_IMAGES.unlu_mamuller };
  }
  if (lower.includes("şarküteri") || lower.includes("sucuk") || lower.includes("salam")) {
    return { icon: "restaurant-outline", tint: "#B91C1C", bg: "#FEE2E2", aiImage: CATEGORY_AI_IMAGES.sarkuteri };
  }
  if (lower.includes("dondurma")) {
    return { icon: "ice-cream-outline", tint: "#DB2777", bg: "#FCE7F3", aiImage: CATEGORY_AI_IMAGES.dondurma };
  }
  if (lower.includes("dondurulmuş")) {
    return { icon: "snow-outline", tint: "#0284C7", bg: "#E0F2FE", aiImage: CATEGORY_AI_IMAGES.dondurulmus_gida };
  }
  if (lower.includes("temel") || lower.includes("gıda") || lower.includes("yağ")) {
    return { icon: "basket-outline", tint: "#14532D", bg: "#DCFCE7", aiImage: CATEGORY_AI_IMAGES.temel_gida };
  }
  if (lower.includes("atıştırmalık") || lower.includes("çikolata") || lower.includes("bisküvi")) {
    return { icon: "ice-cream-outline", tint: "#B45309", bg: "#FEF3C7", aiImage: CATEGORY_AI_IMAGES.atistirmalik };
  }
  if (lower.includes("temizlik") || lower.includes("deterjan")) {
    return { icon: "sparkles-outline", tint: "#7C3AED", bg: "#EDE9FE", aiImage: CATEGORY_AI_IMAGES.temizlik };
  }
  if (lower.includes("kişisel") || lower.includes("bakım")) {
    return { icon: "heart-circle-outline", tint: "#DB2777", bg: "#FCE7F3", aiImage: CATEGORY_AI_IMAGES.kisisel_bakim };
  }
  if (lower.includes("fırsat") || lower.includes("kampanya")) {
    return { icon: "pricetag-outline", tint: "#DC2626", bg: "#FEF2F2" };
  }
  return { icon: "cube-outline", tint: COLORS.primary, bg: COLORS.primaryLight };
}

export const CategoryCard: React.FC<Props> = ({
  name,
  imagePath,
  imageUrl,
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
          {visual.aiImage ? (
            <Image source={visual.aiImage} style={styles.pillAiImg} resizeMode="contain" />
          ) : (
            <Ionicons name={visual.icon} size={15} color={isSelected ? COLORS.white : visual.tint} />
          )}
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
      <View style={[styles.iconBox, { backgroundColor: visual.aiImage || imagePath || imageUrl ? "#FFFFFF" : visual.bg }]}>
        {imagePath || imageUrl || visual.aiImage ? (
          <ProductImage
            imagePath={imagePath}
            imageUrl={imageUrl}
            fallbackSource={visual.aiImage}
            variant="category"
            borderRadius={RADIUS.sm}
          />
        ) : (
          <Ionicons name={visual.icon} size={22} color={visual.tint} />
        )}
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
    overflow: "hidden",
  },
  pillAiImg: {
    width: 22,
    height: 22,
    borderRadius: 11,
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
    width: 54,
    height: 54,
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.borderLight,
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
