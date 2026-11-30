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
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { Input } from "../components/ui/Input";
import { Modal } from "../components/ui/Modal";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import {
  createAddress,
  deleteAddress,
  getAddresses,
  updateAddress,
} from "../services/api/addresses";
import { normalizeApiError } from "../services/api/client";
import { useCatalog } from "../store/CatalogStore";
import { COLORS, HIT_SLOP, RADIUS, SHADOWS, SPACING } from "../theme";
import { Address } from "../types";

export type AddressListProps = NativeStackScreenProps<
  MainStackParamList,
  typeof ROUTES.ADDRESS_LIST
>;

const TAG_PRESETS = [
  { label: "Ev", icon: "home-outline" as const },
  { label: "İş", icon: "briefcase-outline" as const },
  { label: "Diğer", icon: "location-outline" as const },
];

export function getAddressIcon(title: string): keyof typeof Ionicons.glyphMap {
  const lower = (title || "").toLowerCase();
  if (lower.includes("ev")) return "home-outline";
  if (lower.includes("iş") || lower.includes("ofis")) return "briefcase-outline";
  return "location-outline";
}

export default function AddressListScreen({ navigation }: AddressListProps) {
  const { token } = useAuth();
  const { refreshAddresses, setSelectedAddressId } = useCatalog();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Address | null>(null);
  const [title, setTitle] = useState("Ev");
  const [detail, setDetail] = useState("");
  const [note, setNote] = useState("");
  const [isDefault, setIsDefault] = useState(false);

  const loadAddresses = useCallback(async () => {
    if (!token) {
      setAddresses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getAddresses(token);
      setAddresses(Array.isArray(data) ? data : []);
      await refreshAddresses();
    } catch (error) {
      const { message } = normalizeApiError(error);
      Alert.alert("Hata", message || "Adresler alınamadı.");
    } finally {
      setLoading(false);
    }
  }, [token, refreshAddresses]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const openAddModal = () => {
    setEditing(null);
    setTitle("Ev");
    setDetail("");
    setNote("");
    setIsDefault(addresses.length === 0);
    setModalVisible(true);
  };

  const openEditModal = (addr: Address) => {
    setEditing(addr);
    setTitle(addr.title || "Ev");
    setDetail(addr.detail || "");
    setNote(addr.note || "");
    setIsDefault(Boolean(addr.isDefault));
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!token) return;
    if (!title.trim() || !detail.trim()) {
      Alert.alert("Eksik Bilgi", "Adres başlığı ve açık adres detayı zorunludur.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        detail: detail.trim(),
        note: note.trim(),
        isDefault,
      };

      if (editing) {
        await updateAddress(token, editing.id, payload);
      } else {
        const created = await createAddress(token, payload);
        setSelectedAddressId(created.id);
      }

      setModalVisible(false);
      await loadAddresses();
    } catch (error) {
      const { message } = normalizeApiError(error);
      Alert.alert("Hata", message || "Adres kaydedilemedi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetDefault = async (address: Address) => {
    if (!token || address.isDefault) return;
    setIsSubmitting(true);
    try {
      const currentDefault = addresses.find((a) => a.isDefault);
      if (currentDefault && currentDefault.id !== address.id) {
        await updateAddress(token, currentDefault.id, {
          title: currentDefault.title,
          detail: currentDefault.detail,
          note: currentDefault.note,
          isDefault: false,
        });
      }
      await updateAddress(token, address.id, {
        title: address.title,
        detail: address.detail,
        note: address.note,
        isDefault: true,
      });
      setSelectedAddressId(address.id);
      await loadAddresses();
    } catch (error) {
      const { message } = normalizeApiError(error);
      Alert.alert("Hata", message || "Varsayılan adres güncellenemedi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (address: Address) => {
    if (!token) return;
    Alert.alert("Adresi Sil", `"${address.title}" adresini silmek istiyor musunuz?`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          setIsSubmitting(true);
          try {
            await deleteAddress(token, address.id);
            await loadAddresses();
          } catch (error) {
            const { message } = normalizeApiError(error);
            Alert.alert("Hata", message || "Adres silinemedi.");
          } finally {
            setIsSubmitting(false);
          }
        },
      },
    ]);
  };

  if (!token) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Adreslerim" showBack variant="primary" />
        <View style={{ flex: 1, justifyContent: "center" }}>
          <EmptyState
            icon="location-outline"
            title="Adresler İçin Giriş Yapın"
            description="Teslimat adreslerinizi kaydetmek ve yönetmek için lütfen giriş yapın."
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
        title="Adreslerim"
        subtitle={`${addresses.length} kayıtlı adres`}
        showBack
        variant="primary"
        rightAction={
          <TouchableOpacity onPress={openAddModal} style={styles.headerAddBtn}>
            <Ionicons name="add" size={22} color={COLORS.white} />
          </TouchableOpacity>
        }
      />

      {loading ? (
        <View style={{ padding: SPACING.md, gap: 12 }}>
          <Skeleton height={116} borderRadius={RADIUS.md} />
          <Skeleton height={116} borderRadius={RADIUS.md} />
        </View>
      ) : (
        <FlatList
          data={addresses}
          keyExtractor={(item) => String(item.id || item._id)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={loadAddresses}
              tintColor={COLORS.primary}
            />
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                SHADOWS.xs,
                item.isDefault && styles.cardDefault,
              ]}
            >
              <View style={styles.cardTopRow}>
                <View style={styles.titleRow}>
                  <View
                    style={[
                      styles.iconCircle,
                      item.isDefault && styles.iconCircleDefault,
                    ]}
                  >
                    <Ionicons
                      name={getAddressIcon(item.title)}
                      size={18}
                      color={item.isDefault ? COLORS.white : COLORS.primary}
                    />
                  </View>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  {item.isDefault ? (
                    <View style={styles.defaultBadge}>
                      <Text style={styles.defaultBadgeText}>Varsayılan</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.actionIconsRow}>
                  <TouchableOpacity
                    onPress={() => openEditModal(item)}
                    hitSlop={HIT_SLOP.sm}
                    style={styles.iconBtn}
                  >
                    <Ionicons name="create-outline" size={18} color={COLORS.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDelete(item)}
                    hitSlop={HIT_SLOP.sm}
                    style={styles.iconBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={COLORS.campaign} />
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.detailText}>{item.detail}</Text>
              {item.note ? (
                <Text style={styles.noteText}>Tarif / Not: {item.note}</Text>
              ) : null}

              {!item.isDefault ? (
                <TouchableOpacity
                  onPress={() => handleSetDefault(item)}
                  disabled={isSubmitting}
                  style={styles.setDefaultBtn}
                >
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={COLORS.primary}
                  />
                  <Text style={styles.setDefaultText}>Varsayılan Adres Yap</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="location-outline"
              title="Kayıtlı Adresiniz Yok"
              description="Hızlı sipariş verebilmek için ev veya iş adresinizi hemen ekleyin."
              actionTitle="Yeni Adres Ekle"
              onAction={openAddModal}
            />
          }
          ListFooterComponent={
            addresses.length > 0 ? (
              <Button
                title="Yeni Adres Ekle"
                icon="add-circle-outline"
                onPress={openAddModal}
                style={{ marginTop: 8 }}
              />
            ) : undefined
          }
        />
      )}

      <Modal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editing ? "Adresi Düzenle" : "Yeni Adres Ekle"}
      >
        <View>
          <Text style={styles.presetLabel}>Adres Etiketi</Text>
          <View style={styles.presetRow}>
            {TAG_PRESETS.map((preset) => {
              const active = title.toLowerCase() === preset.label.toLowerCase();
              return (
                <TouchableOpacity
                  key={preset.label}
                  onPress={() => setTitle(preset.label)}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                >
                  <Ionicons
                    name={preset.icon}
                    size={15}
                    color={active ? COLORS.white : COLORS.text}
                  />
                  <Text
                    style={[
                      styles.presetChipText,
                      active && styles.presetChipTextActive,
                    ]}
                  >
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Input
            label="Adres Başlığı *"
            placeholder="Ev, İş, Yazlık..."
            value={title}
            onChangeText={setTitle}
          />
          <Input
            label="Açık Adres *"
            placeholder="Mahalle, cadde, sokak, bina no, kat ve daire..."
            multiline
            value={detail}
            onChangeText={setDetail}
          />
          <Input
            label="Kurye Notu (İsteğe Bağlı)"
            placeholder="Örn: Zile basmayın / güvenliğe bırakın"
            value={note}
            onChangeText={setNote}
          />

          <TouchableOpacity
            onPress={() => setIsDefault((v) => !v)}
            style={styles.checkboxRow}
          >
            <Ionicons
              name={isDefault ? "checkbox" : "square-outline"}
              size={22}
              color={isDefault ? COLORS.primary : COLORS.textSecondary}
            />
            <Text style={styles.checkboxLabel}>Varsayılan teslimat adresi olarak ayarla</Text>
          </TouchableOpacity>

          <Button
            title={editing ? "Değişiklikleri Kaydet" : "Adresi Kaydet"}
            loading={isSubmitting}
            onPress={handleSave}
            size="lg"
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerAddBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: SPACING.md,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  cardDefault: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleDefault: {
    backgroundColor: COLORS.primary,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
  },
  defaultBadge: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  defaultBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.primary,
  },
  actionIconsRow: {
    flexDirection: "row",
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  detailText: {
    fontSize: 14,
    color: COLORS.text,
    lineHeight: 20,
  },
  noteText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  setDefaultBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 6,
  },
  setDefaultText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary,
  },
  presetLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 8,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: SPACING.md,
  },
  presetChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  presetChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  presetChipTextActive: {
    color: COLORS.white,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.md,
    gap: 8,
  },
  checkboxLabel: {
    fontSize: 13.5,
    fontWeight: "600",
    color: COLORS.text,
  },
});
