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
import { AddressFormModal } from "../components/address/AddressFormModal";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ScreenHeader } from "../components/ui/ScreenHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../navigation/routes";
import { MainStackParamList } from "../navigation/types";
import {
  AddressPayload,
  createAddress,
  deleteAddress,
  getAddresses,
  updateAddress,
} from "../services/api/addresses";
import { normalizeApiError } from "../services/api/client";
import { useCatalog } from "../store/CatalogStore";
import { COLORS, HIT_SLOP, RADIUS, SHADOWS, SPACING } from "../theme";
import { Address } from "../types";
import { isValidCoordinatePair } from "../utils/addressHelpers";

export type AddressListProps = NativeStackScreenProps<
  MainStackParamList,
  typeof ROUTES.ADDRESS_LIST
>;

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
    setModalVisible(true);
  };

  const openEditModal = (addr: Address) => {
    setEditing(addr);
    setModalVisible(true);
  };

  const handleSave = async (payload: AddressPayload) => {
    if (!token) return;
    setIsSubmitting(true);
    try {
      if (editing) {
        const updated = await updateAddress(token, editing.id, payload);
        if (updated.isDefault) {
          setSelectedAddressId(updated.id);
        }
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
      const toPayload = (a: Address, isDefault: boolean): AddressPayload => ({
        title: a.title,
        detail: a.detail,
        note: a.note,
        isDefault,
        city: a.city,
        district: a.district,
        neighborhood: a.neighborhood,
        street: a.street,
        buildingNo: a.buildingNo,
        floor: a.floor,
        apartmentNo: a.apartmentNo,
        latitude: a.latitude,
        longitude: a.longitude,
      });

      const currentDefault = addresses.find((a) => a.isDefault);
      if (currentDefault && currentDefault.id !== address.id) {
        await updateAddress(token, currentDefault.id, toPayload(currentDefault, false));
      }
      await updateAddress(token, address.id, toPayload(address, true));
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
          renderItem={({ item }) => {
            const hasCoords = isValidCoordinatePair(item.latitude, item.longitude);
            const locationTag = [item.district, item.city].filter(Boolean).join(" / ");
            return (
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

                {locationTag || hasCoords ? (
                  <View style={styles.metaBadgesRow}>
                    {locationTag ? (
                      <View style={styles.metaChip}>
                        <Ionicons name="map-outline" size={12} color={COLORS.primary} />
                        <Text style={styles.metaChipText}>{locationTag}</Text>
                      </View>
                    ) : null}
                    {hasCoords ? (
                      <View style={styles.metaChip}>
                        <Ionicons name="pin-outline" size={12} color={COLORS.primary} />
                        <Text style={styles.metaChipText}>Haritada İşaretli</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}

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
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="location-outline"
              title="Kayıtlı Adresiniz Yok"
              description="Haritadan konum seçerek veya il/ilçe/mahalle belirleyerek teslimat adresinizi hemen ekleyin."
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

      <AddressFormModal
        visible={modalVisible}
        editingAddress={editing}
        defaultIsDefault={addresses.length === 0}
        isSubmitting={isSubmitting}
        onClose={() => setModalVisible(false)}
        onSubmit={handleSave}
      />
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
    marginBottom: 8,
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
  metaBadgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.primary,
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
});
