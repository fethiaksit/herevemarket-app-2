import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AddressMapRef, AddressMapRegion, AddressMapView } from "./AddressMapView";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { AddressPayload, getDeliveryZones } from "../../services/api/addresses";
import {
  acquireCurrentGpsPosition,
  forwardGeocodeLocally,
  PlaceSuggestion,
  ResolvedLocationAddress,
  reverseGeocodeLocation,
  searchAddressSuggestions,
} from "../../services/location/mapsService";
import {
  fetchNeighborhoodsForDistrict,
  filterTurkeyItems,
  getAllProvinces,
  getDistrictsForProvince,
  TurkeyDistrict,
  TurkeyNeighborhood,
  TurkeyProvince,
} from "../../services/location/turkeyAddressData";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../../theme";
import { Address } from "../../types";
import {
  buildFormattedAddressLine,
  checkDeliveryZone,
  DeliveryZonePolicy,
  isValidCoordinatePair,
  matchDistrictByName,
  matchProvinceByName,
} from "../../utils/addressHelpers";

const DEFAULT_TURKEY_REGION: AddressMapRegion = {
  latitude: 41.0082,
  longitude: 28.9784,
  latitudeDelta: 0.04,
  longitudeDelta: 0.04,
};

const TAG_PRESETS = [
  { label: "Ev", icon: "home-outline" as const },
  { label: "İş", icon: "briefcase-outline" as const },
  { label: "Diğer", icon: "location-outline" as const },
];

type PickerKind = "province" | "district" | "neighborhood" | null;

type Props = {
  visible: boolean;
  editingAddress?: Address | null;
  defaultIsDefault?: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: AddressPayload) => Promise<void> | void;
};

export const AddressFormModal: React.FC<Props> = ({
  visible,
  editingAddress = null,
  defaultIsDefault = false,
  isSubmitting = false,
  onClose,
  onSubmit,
}) => {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<AddressMapRef | null>(null);
  const reverseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressNextRegionGeocodeRef = useRef(false);
  const detailManuallyEditedRef = useRef(false);

  const provinces = useMemo(() => getAllProvinces(), []);

  // Structured Turkey address fields
  const [selectedProvince, setSelectedProvince] = useState<TurkeyProvince | null>(null);
  const [selectedDistrict, setSelectedDistrict] = useState<TurkeyDistrict | null>(null);
  const [neighborhood, setNeighborhood] = useState("");
  const [street, setStreet] = useState("");
  const [buildingNo, setBuildingNo] = useState("");
  const [floor, setFloor] = useState("");
  const [apartmentNo, setApartmentNo] = useState("");
  const [detail, setDetail] = useState("");
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("Ev");
  const [isDefault, setIsDefault] = useState(defaultIsDefault);

  // Map & GPS coordinates
  const [mapRegion, setMapRegion] = useState<AddressMapRegion>(DEFAULT_TURKEY_REGION);
  const [pinnedCoords, setPinnedCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Autocomplete search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);

  // Cascading picker modal state
  const [activePicker, setActivePicker] = useState<PickerKind>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [neighborhoods, setNeighborhoods] = useState<TurkeyNeighborhood[]>([]);
  const [loadingNeighborhoods, setLoadingNeighborhoods] = useState(false);
  const [neighborhoodError, setNeighborhoodError] = useState<string | null>(null);

  // Delivery zone & validation
  const [deliveryPolicy, setDeliveryPolicy] = useState<DeliveryZonePolicy | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const districts = useMemo(
    () => getDistrictsForProvince(selectedProvince?.id ?? null),
    [selectedProvince?.id]
  );

  const zoneStatus = useMemo(
    () => checkDeliveryZone(selectedProvince?.name, selectedDistrict?.name, deliveryPolicy),
    [selectedProvince?.name, selectedDistrict?.name, deliveryPolicy]
  );

  // Fetch backend delivery-zone policy when modal opens
  useEffect(() => {
    if (!visible) return;
    getDeliveryZones().then(setDeliveryPolicy).catch(() => {});
  }, [visible]);

  // Reset / hydrate form state when modal opens
  useEffect(() => {
    if (!visible) return;

    setFormError(null);
    setLocationError(null);
    setLocationNotice(null);
    setSearchQuery("");
    setSuggestions([]);
    setActivePicker(null);

    if (editingAddress) {
      const matchedProv = matchProvinceByName(provinces, editingAddress.city);
      const provDistricts = matchedProv ? getDistrictsForProvince(matchedProv.id) : [];
      const matchedDist = matchDistrictByName(provDistricts, editingAddress.district);

      setSelectedProvince(matchedProv ?? null);
      setSelectedDistrict(matchedDist ?? null);
      setNeighborhood(editingAddress.neighborhood ?? "");
      setStreet(editingAddress.street ?? "");
      setBuildingNo(editingAddress.buildingNo ?? "");
      setFloor(editingAddress.floor ?? "");
      setApartmentNo(editingAddress.apartmentNo ?? "");
      setDetail(editingAddress.detail ?? "");
      setNote(editingAddress.note ?? "");
      setTitle(editingAddress.title || "Ev");
      setIsDefault(Boolean(editingAddress.isDefault));
      detailManuallyEditedRef.current = Boolean(editingAddress.detail?.trim());

      if (isValidCoordinatePair(editingAddress.latitude, editingAddress.longitude)) {
        const lat = editingAddress.latitude as number;
        const lng = editingAddress.longitude as number;
        setPinnedCoords({ latitude: lat, longitude: lng });
        setMapRegion({
          latitude: lat,
          longitude: lng,
          latitudeDelta: 0.008,
          longitudeDelta: 0.008,
        });
      } else {
        setPinnedCoords(null);
        setMapRegion(DEFAULT_TURKEY_REGION);
      }
    } else {
      setSelectedProvince(null);
      setSelectedDistrict(null);
      setNeighborhood("");
      setStreet("");
      setBuildingNo("");
      setFloor("");
      setApartmentNo("");
      setDetail("");
      setNote("");
      setTitle("Ev");
      setIsDefault(defaultIsDefault);
      setPinnedCoords(null);
      setMapRegion(DEFAULT_TURKEY_REGION);
      detailManuallyEditedRef.current = false;
    }
  }, [visible, editingAddress, defaultIsDefault, provinces]);

  // Load official neighborhoods whenever selectedDistrict changes
  useEffect(() => {
    if (!selectedDistrict?.id) {
      setNeighborhoods([]);
      setNeighborhoodError(null);
      return;
    }

    let cancelled = false;
    setLoadingNeighborhoods(true);
    setNeighborhoodError(null);

    fetchNeighborhoodsForDistrict(selectedDistrict.id).then((res) => {
      if (cancelled) return;
      setNeighborhoods(res.items);
      setNeighborhoodError(res.error ?? null);
      setLoadingNeighborhoods(false);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedDistrict?.id]);

  // Auto-compose `detail` (Açık Adres) from structured fields unless user manually edited it
  useEffect(() => {
    if (detailManuallyEditedRef.current) return;
    const composed = buildFormattedAddressLine({
      city: selectedProvince?.name,
      district: selectedDistrict?.name,
      neighborhood,
      street,
      buildingNo,
      floor,
      apartmentNo,
    });
    if (composed) {
      setDetail(composed);
    }
  }, [
    selectedProvince?.name,
    selectedDistrict?.name,
    neighborhood,
    street,
    buildingNo,
    floor,
    apartmentNo,
  ]);

  // Cleanup debounce timers
  useEffect(() => {
    return () => {
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const applyResolvedAddress = useCallback(
    (resolved: ResolvedLocationAddress) => {
      setPinnedCoords({
        latitude: resolved.latitude,
        longitude: resolved.longitude,
      });

      const matchedProv = matchProvinceByName(provinces, resolved.city);
      if (matchedProv) {
        setSelectedProvince(matchedProv);
        const provDistricts = getDistrictsForProvince(matchedProv.id);
        const matchedDist = matchDistrictByName(provDistricts, resolved.district);
        setSelectedDistrict(matchedDist ?? null);
      }

      if (resolved.neighborhood) {
        setNeighborhood(resolved.neighborhood);
      }
      if (resolved.street) {
        setStreet(resolved.street);
      }
      if (resolved.buildingNo) {
        setBuildingNo(resolved.buildingNo);
      }

      detailManuallyEditedRef.current = false;
      const composed = buildFormattedAddressLine({
        city: matchedProv?.name ?? resolved.city,
        district:
          (matchedProv
            ? matchDistrictByName(getDistrictsForProvince(matchedProv.id), resolved.district)?.name
            : undefined) ?? resolved.district,
        neighborhood: resolved.neighborhood,
        street: resolved.street,
        buildingNo: resolved.buildingNo,
        floor,
        apartmentNo,
      });

      if (composed) {
        setDetail(composed);
      } else if (resolved.formattedAddress) {
        setDetail(resolved.formattedAddress);
      }

      setLocationError(null);
      setLocationNotice("Konum çözümlendi. Adres bilgilerini kontrol edip düzenleyebilirsiniz.");
    },
    [provinces, floor, apartmentNo]
  );

  const runReverseGeocode = useCallback(
    async (latitude: number, longitude: number) => {
      setResolvingAddress(true);
      try {
        const resolved = await reverseGeocodeLocation(latitude, longitude);
        if (resolved) {
          applyResolvedAddress(resolved);
        } else {
          setPinnedCoords({ latitude, longitude });
          setLocationNotice(
            "Koordinat işaretlendi. Adres alanlarını aşağıdan kontrol edip tamamlayabilirsiniz."
          );
        }
      } finally {
        setResolvingAddress(false);
      }
    },
    [applyResolvedAddress]
  );

  const focusMapOn = useCallback((latitude: number, longitude: number, delta = 0.005) => {
    const nextRegion: AddressMapRegion = {
      latitude,
      longitude,
      latitudeDelta: delta,
      longitudeDelta: delta,
    };
    suppressNextRegionGeocodeRef.current = true;
    setMapRegion(nextRegion);
    mapRef.current?.animateToRegion(nextRegion, 450);
  }, []);

  const handleUseCurrentLocation = async () => {
    setLocatingGps(true);
    setLocationError(null);
    setLocationNotice(null);
    setFormError(null);

    try {
      const gps = await acquireCurrentGpsPosition();
      if (!gps.ok) {
        setLocationError(gps.message);
        return;
      }

      focusMapOn(gps.latitude, gps.longitude, 0.0045);

      if (gps.warning) {
        // Low-accuracy or stale GPS: focus map for user verification, do not treat as verified exact pin
        setLocationError(gps.warning);
        return;
      }

      setPinnedCoords({ latitude: gps.latitude, longitude: gps.longitude });
      await runReverseGeocode(gps.latitude, gps.longitude);
    } finally {
      setLocatingGps(false);
    }
  };

  const handlePinCurrentCenter = async () => {
    setLocationError(null);
    setPinnedCoords({
      latitude: mapRegion.latitude,
      longitude: mapRegion.longitude,
    });
    await runReverseGeocode(mapRegion.latitude, mapRegion.longitude);
  };

  const handleRegionChangeComplete = (region: AddressMapRegion) => {
    setMapRegion(region);
    if (suppressNextRegionGeocodeRef.current) {
      suppressNextRegionGeocodeRef.current = false;
      return;
    }

    setPinnedCoords({
      latitude: region.latitude,
      longitude: region.longitude,
    });

    if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
    reverseTimerRef.current = setTimeout(() => {
      runReverseGeocode(region.latitude, region.longitude);
    }, 550);
  };

  const handleZoom = (factor: number) => {
    const nextLatDelta = Math.max(0.001, Math.min(8, mapRegion.latitudeDelta * factor));
    const nextLngDelta = Math.max(0.001, Math.min(8, mapRegion.longitudeDelta * factor));
    const nextRegion: AddressMapRegion = {
      ...mapRegion,
      latitudeDelta: nextLatDelta,
      longitudeDelta: nextLngDelta,
    };
    suppressNextRegionGeocodeRef.current = true;
    setMapRegion(nextRegion);
    mapRef.current?.animateToRegion(nextRegion, 250);
  };

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    if (text.trim().length < 3) {
      setSuggestions([]);
      setSearchingPlaces(false);
      return;
    }

    setSearchingPlaces(true);
    searchTimerRef.current = setTimeout(async () => {
      const results = await searchAddressSuggestions(text);
      setSuggestions(results);
      setSearchingPlaces(false);
    }, 450);
  };

  const handleSelectSuggestion = async (item: PlaceSuggestion) => {
    setSuggestions([]);
    setSearchQuery(item.title);
    setLocationError(null);

    if (isValidCoordinatePair(item.latitude, item.longitude)) {
      const lat = item.latitude as number;
      const lng = item.longitude as number;
      focusMapOn(lat, lng, 0.0045);
      applyResolvedAddress({
        latitude: lat,
        longitude: lng,
        city: item.city,
        district: item.district,
        neighborhood: item.neighborhood,
        street: item.street,
        buildingNo: item.buildingNo,
        formattedAddress: [item.title, item.subtitle].filter(Boolean).join(", "),
        provider: "native",
      });
      return;
    }

    // Local Turkish province/district match: update pickers and optionally center map via native geocoder
    const matchedProv = matchProvinceByName(provinces, item.city);
    if (matchedProv) {
      setSelectedProvince(matchedProv);
      const provDistricts = getDistrictsForProvince(matchedProv.id);
      const matchedDist = matchDistrictByName(provDistricts, item.district);
      setSelectedDistrict(matchedDist ?? null);
      setNeighborhood("");
      detailManuallyEditedRef.current = false;
    }

    const coords = await forwardGeocodeLocally(item.title);
    if (coords) {
      focusMapOn(coords.latitude, coords.longitude, item.district ? 0.025 : 0.12);
      setPinnedCoords(coords);
    }
  };

  const handleSelectProvince = (prov: TurkeyProvince) => {
    if (selectedProvince?.id !== prov.id) {
      setSelectedProvince(prov);
      // Reset district & neighborhood when province changes
      setSelectedDistrict(null);
      setNeighborhood("");
      detailManuallyEditedRef.current = false;
    }
    setActivePicker(null);
    setPickerSearch("");
  };

  const handleSelectDistrict = (dist: TurkeyDistrict) => {
    if (selectedDistrict?.id !== dist.id) {
      setSelectedDistrict(dist);
      // Reset neighborhood when district changes
      setNeighborhood("");
      detailManuallyEditedRef.current = false;
    }
    setActivePicker(null);
    setPickerSearch("");
  };

  const handleSelectNeighborhood = (nb: TurkeyNeighborhood) => {
    setNeighborhood(nb.name);
    detailManuallyEditedRef.current = false;
    setActivePicker(null);
    setPickerSearch("");
  };

  const handleSave = async () => {
    setFormError(null);

    const trimmedTitle = title.trim();
    const composedFallback = buildFormattedAddressLine({
      city: selectedProvince?.name,
      district: selectedDistrict?.name,
      neighborhood,
      street,
      buildingNo,
      floor,
      apartmentNo,
    });
    const finalDetail = (detail.trim() || composedFallback).trim();

    if (!trimmedTitle) {
      setFormError("Lütfen bir adres başlığı girin (Örn: Ev, İş).");
      return;
    }
    if (!editingAddress && (!selectedProvince || !selectedDistrict)) {
      if (finalDetail.length < 8) {
        setFormError("Lütfen İl ve İlçe seçin veya açık adresinizi eksiksiz girin.");
        return;
      }
    }
    if (!finalDetail || finalDetail.length < 5) {
      setFormError("Lütfen açık adres bilgisini girin.");
      return;
    }

    const payload: AddressPayload = {
      title: trimmedTitle,
      detail: finalDetail,
      note: note.trim(),
      isDefault,
      city: selectedProvince?.name,
      district: selectedDistrict?.name,
      neighborhood: neighborhood.trim() || undefined,
      street: street.trim() || undefined,
      buildingNo: buildingNo.trim() || undefined,
      floor: floor.trim() || undefined,
      apartmentNo: apartmentNo.trim() || undefined,
      latitude: pinnedCoords ? Number(pinnedCoords.latitude.toFixed(6)) : undefined,
      longitude: pinnedCoords ? Number(pinnedCoords.longitude.toFixed(6)) : undefined,
    };

    await onSubmit(payload);
  };

  const pickerListData = useMemo(() => {
    if (activePicker === "province") {
      return filterTurkeyItems(provinces, pickerSearch);
    }
    if (activePicker === "district") {
      return filterTurkeyItems(districts, pickerSearch);
    }
    if (activePicker === "neighborhood") {
      return filterTurkeyItems(neighborhoods, pickerSearch);
    }
    return [];
  }, [activePicker, provinces, districts, neighborhoods, pickerSearch]);

  return (
    <RNModal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Top Emerald Header */}
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 6 }]}>
          <TouchableOpacity onPress={onClose} style={styles.headerCloseBtn}>
            <Ionicons name="close" size={22} color={COLORS.white} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>
              {editingAddress ? "Adresi Düzenle" : "Yeni Adres Ekle"}
            </Text>
            <Text style={styles.headerSubtitle}>
              Haritadan konum işaretleyin veya Türkiye il/ilçe/mahalle seçin
            </Text>
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Address Search / Autocomplete */}
          <View style={styles.searchSection}>
            <View style={[styles.searchBox, SHADOWS.xs]}>
              <Ionicons name="search-outline" size={18} color={COLORS.primary} />
              <TextInput
                value={searchQuery}
                onChangeText={handleSearchChange}
                placeholder="Cadde, mahalle, bina veya yer ara..."
                placeholderTextColor={COLORS.textMuted}
                style={styles.searchInput}
                returnKeyType="search"
              />
              {searchingPlaces ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : searchQuery.length > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery("");
                    setSuggestions([]);
                  }}
                >
                  <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>

            {suggestions.length > 0 ? (
              <View style={[styles.suggestionsCard, SHADOWS.sm]}>
                {suggestions.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => handleSelectSuggestion(item)}
                    style={styles.suggestionRow}
                  >
                    <Ionicons name="location-outline" size={17} color={COLORS.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.suggestionTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      {item.subtitle ? (
                        <Text style={styles.suggestionSub} numberOfLines={1}>
                          {item.subtitle}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                ))}
                {suggestions.some((s) => s.provider === "osm") ? (
                  <View style={styles.osmAttrRow}>
                    <Text style={styles.osmAttrText}>
                      Arama sonuçları: © OpenStreetMap contributors
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Interactive Map Card (Apple Maps on iOS, OpenStreetMap on Android) */}
          <View style={[styles.mapCard, SHADOWS.sm]}>
            <AddressMapView
              ref={mapRef}
              style={styles.map}
              initialRegion={mapRegion}
              onRegionChangeComplete={handleRegionChangeComplete}
            />

            {/* Fixed Center Pin */}
            <View pointerEvents="none" style={styles.centerPinOverlay}>
              <View style={styles.pinBubble}>
                <Ionicons name="location" size={30} color={COLORS.primary} />
              </View>
              <View style={styles.pinShadow} />
            </View>

            {/* Right Zoom Controls */}
            <View style={styles.zoomControls}>
              <TouchableOpacity
                onPress={() => handleZoom(0.5)}
                style={styles.zoomBtn}
                accessibilityLabel="Yakınlaştır"
              >
                <Ionicons name="add" size={20} color={COLORS.text} />
              </TouchableOpacity>
              <View style={styles.zoomDivider} />
              <TouchableOpacity
                onPress={() => handleZoom(2)}
                style={styles.zoomBtn}
                accessibilityLabel="Uzaklaştır"
              >
                <Ionicons name="remove" size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {/* Coordinate Pill */}
            <View style={styles.coordBadge}>
              {resolvingAddress ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Ionicons name="navigate" size={13} color={COLORS.primary} />
              )}
              <Text style={styles.coordText}>
                {pinnedCoords
                  ? `${pinnedCoords.latitude.toFixed(5)}, ${pinnedCoords.longitude.toFixed(5)}`
                  : "Haritayı kaydırarak konum belirleyin"}
              </Text>
            </View>
          </View>

          {/* Map Action Buttons */}
          <View style={styles.mapActionRow}>
            <TouchableOpacity
              onPress={handleUseCurrentLocation}
              disabled={locatingGps}
              style={[styles.gpsBtn, SHADOWS.xs]}
            >
              {locatingGps ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Ionicons name="locate" size={17} color={COLORS.white} />
              )}
              <Text style={styles.gpsBtnText}>
                {locatingGps ? "Konum Alınıyor..." : "Konumu İşaretle (GPS)"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handlePinCurrentCenter}
              disabled={resolvingAddress}
              style={[styles.pinBtn, SHADOWS.xs]}
            >
              <Ionicons name="pin" size={16} color={COLORS.primary} />
              <Text style={styles.pinBtnText}>Pini Çözümle</Text>
            </TouchableOpacity>
          </View>

          {locationNotice ? (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={16} color={COLORS.primary} />
              <Text style={styles.successBannerText}>{locationNotice}</Text>
            </View>
          ) : null}

          {locationError ? (
            <View style={styles.warnBanner}>
              <Ionicons name="warning-outline" size={16} color="#B45309" />
              <Text style={styles.warnBannerText}>{locationError}</Text>
            </View>
          ) : null}

          {!zoneStatus.allowed && zoneStatus.warning ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={17} color={COLORS.campaign} />
              <Text style={styles.errorBannerText}>{zoneStatus.warning}</Text>
            </View>
          ) : null}

          {/* Form Section */}
          <View style={[styles.formCard, SHADOWS.xs]}>
            <Text style={styles.sectionTitle}>Adres Konumu (Türkiye)</Text>

            {/* Province Selector */}
            <Text style={styles.fieldLabel}>İl (81 İl) *</Text>
            <TouchableOpacity
              onPress={() => {
                setPickerSearch("");
                setActivePicker("province");
              }}
              style={styles.selectorField}
            >
              <Ionicons name="map-outline" size={18} color={COLORS.primary} />
              <Text
                style={[
                  styles.selectorValue,
                  !selectedProvince && styles.selectorPlaceholder,
                ]}
              >
                {selectedProvince ? selectedProvince.name : "İl seçin..."}
              </Text>
              <Ionicons name="chevron-down" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>

            {/* District Selector */}
            <Text style={styles.fieldLabel}>İlçe *</Text>
            <TouchableOpacity
              disabled={!selectedProvince}
              onPress={() => {
                setPickerSearch("");
                setActivePicker("district");
              }}
              style={[
                styles.selectorField,
                !selectedProvince && styles.selectorDisabled,
              ]}
            >
              <Ionicons
                name="business-outline"
                size={18}
                color={selectedProvince ? COLORS.primary : COLORS.textMuted}
              />
              <Text
                style={[
                  styles.selectorValue,
                  !selectedDistrict && styles.selectorPlaceholder,
                ]}
              >
                {selectedDistrict
                  ? selectedDistrict.name
                  : selectedProvince
                  ? `${selectedProvince.name} ilçelerinden seçin...`
                  : "Önce il seçin"}
              </Text>
              <Ionicons name="chevron-down" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>

            {/* Neighborhood Selector + Manual Input */}
            <View style={styles.neighborhoodHeader}>
              <Text style={styles.fieldLabel}>Mahalle</Text>
              {selectedDistrict && neighborhoods.length > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    setPickerSearch("");
                    setActivePicker("neighborhood");
                  }}
                >
                  <Text style={styles.listPickLink}>
                    Listeden Seç ({neighborhoods.length})
                  </Text>
                </TouchableOpacity>
              ) : loadingNeighborhoods ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : null}
            </View>

            {selectedDistrict && neighborhoods.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setPickerSearch("");
                  setActivePicker("neighborhood");
                }}
                style={[styles.selectorField, { marginBottom: 8 }]}
              >
                <Ionicons name="trail-sign-outline" size={18} color={COLORS.primary} />
                <Text
                  style={[
                    styles.selectorValue,
                    !neighborhood && styles.selectorPlaceholder,
                  ]}
                >
                  {neighborhood || `${selectedDistrict.name} mahallelerinden seçin...`}
                </Text>
                <Ionicons name="chevron-down" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ) : null}

            <Input
              placeholder="Mahalle adı (manuel düzenlenebilir)"
              value={neighborhood}
              onChangeText={(val) => {
                setNeighborhood(val);
                detailManuallyEditedRef.current = false;
              }}
              helperText={neighborhoodError ?? undefined}
            />

            <Input
              label="Cadde / Sokak"
              placeholder="Örn: Moda Caddesi"
              leftIcon="navigate-outline"
              value={street}
              onChangeText={(val) => {
                setStreet(val);
                detailManuallyEditedRef.current = false;
              }}
            />

            {/* Building / Floor / Apartment Row */}
            <View style={styles.tripleRow}>
              <View style={{ flex: 1 }}>
                <Input
                  label="Bina No"
                  placeholder="12A"
                  value={buildingNo}
                  onChangeText={(val) => {
                    setBuildingNo(val);
                    detailManuallyEditedRef.current = false;
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  label="Kat"
                  placeholder="3"
                  value={floor}
                  onChangeText={(val) => {
                    setFloor(val);
                    detailManuallyEditedRef.current = false;
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  label="Daire No"
                  placeholder="5"
                  value={apartmentNo}
                  onChangeText={(val) => {
                    setApartmentNo(val);
                    detailManuallyEditedRef.current = false;
                  }}
                />
              </View>
            </View>

            <Input
              label="Açık Adres *"
              placeholder="Mahalle, cadde, bina no, kat, daire, ilçe / il"
              multiline
              value={detail}
              onChangeText={(val) => {
                detailManuallyEditedRef.current = true;
                setDetail(val);
              }}
            />

            <Input
              label="Adres Tarifi / Kurye Notu"
              placeholder="Örn: Yeşil kapılı apartman, zile basmayın"
              value={note}
              onChangeText={setNote}
            />

            {/* Address Title Presets */}
            <Text style={styles.fieldLabel}>Adres Başlığı *</Text>
            <View style={styles.presetRow}>
              {TAG_PRESETS.map((preset) => {
                const active = title.trim().toLowerCase() === preset.label.toLowerCase();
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
              placeholder="Ev, İş, Yazlık..."
              value={title}
              onChangeText={setTitle}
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
              <Text style={styles.checkboxLabel}>
                Varsayılan teslimat adresi olarak ayarla
              </Text>
            </TouchableOpacity>

            {formError ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={COLORS.campaign} />
                <Text style={styles.errorBannerText}>{formError}</Text>
              </View>
            ) : null}
          </View>
        </ScrollView>

        {/* Sticky Bottom Save Bar */}
        <View
          style={[
            styles.stickyFooter,
            { paddingBottom: Math.max(insets.bottom, 12) + 4 },
          ]}
        >
          <Button
            title={editingAddress ? "Değişiklikleri Kaydet" : "Adresi Kaydet"}
            icon="checkmark-circle-outline"
            loading={isSubmitting}
            onPress={handleSave}
            size="lg"
          />
        </View>

        {/* Searchable Turkey Picker Overlay */}
        <RNModal
          visible={activePicker !== null}
          animationType="slide"
          transparent
          onRequestClose={() => setActivePicker(null)}
        >
          <View style={styles.pickerBackdrop}>
            <View
              style={[
                styles.pickerSheet,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
            >
              <View style={styles.pickerHeader}>
                <Text style={styles.pickerTitle}>
                  {activePicker === "province"
                    ? "İl Seçin (81 İl)"
                    : activePicker === "district"
                    ? `${selectedProvince?.name || ""} — İlçe Seçin`
                    : `${selectedDistrict?.name || ""} — Mahalle Seçin`}
                </Text>
                <TouchableOpacity onPress={() => setActivePicker(null)}>
                  <Ionicons name="close" size={22} color={COLORS.text} />
                </TouchableOpacity>
              </View>

              <View style={styles.pickerSearchWrap}>
                <Ionicons name="search-outline" size={17} color={COLORS.textSecondary} />
                <TextInput
                  value={pickerSearch}
                  onChangeText={setPickerSearch}
                  placeholder="Ara..."
                  placeholderTextColor={COLORS.textMuted}
                  style={styles.pickerSearchInput}
                  autoFocus
                />
              </View>

              <FlatList
                data={pickerListData}
                keyExtractor={(item) => `${item.id}-${item.name}`}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.pickerRow}
                    onPress={() => {
                      if (activePicker === "province") {
                        handleSelectProvince(item as TurkeyProvince);
                      } else if (activePicker === "district") {
                        handleSelectDistrict(item as TurkeyDistrict);
                      } else if (activePicker === "neighborhood") {
                        handleSelectNeighborhood(item as TurkeyNeighborhood);
                      }
                    }}
                  >
                    <Text style={styles.pickerRowText}>{item.name}</Text>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <Text style={styles.pickerEmptyText}>
                    Eşleşen kayıt bulunamadı.
                  </Text>
                }
              />
            </View>
          </View>
        </RNModal>
      </KeyboardAvoidingView>
    </RNModal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.white,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#D1FAE5",
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 32,
  },
  searchSection: {
    marginBottom: 10,
    zIndex: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  suggestionsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    marginTop: 6,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: "hidden",
  },
  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    gap: 10,
  },
  suggestionTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: COLORS.text,
  },
  suggestionSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  osmAttrRow: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLORS.surfaceMuted,
  },
  osmAttrText: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    textAlign: "right",
  },
  mapCard: {
    height: 220,
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    position: "relative",
  },
  map: {
    width: "100%",
    height: "100%",
  },
  centerPinOverlay: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginLeft: -18,
    marginTop: -36,
    alignItems: "center",
  },
  pinBubble: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  pinShadow: {
    width: 10,
    height: 4,
    borderRadius: 5,
    backgroundColor: "rgba(0,0,0,0.28)",
    marginTop: -4,
  },
  zoomControls: {
    position: "absolute",
    right: 10,
    top: 10,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: "hidden",
  },
  zoomBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  zoomDivider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
  },
  coordBadge: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.94)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  coordText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: COLORS.text,
  },
  mapActionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    marginBottom: 10,
  },
  gpsBtn: {
    flex: 1.25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
  },
  gpsBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.white,
  },
  pinBtn: {
    flex: 0.9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  pinBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary,
  },
  infoNoteBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    padding: 10,
    borderRadius: RADIUS.sm,
    marginBottom: 10,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.primary,
    lineHeight: 16,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.primaryLight,
    padding: 10,
    borderRadius: RADIUS.sm,
    marginBottom: 10,
  },
  successBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.primary,
  },
  warnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    padding: 10,
    borderRadius: RADIUS.sm,
    marginBottom: 10,
  },
  warnBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: "#92400E",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.campaignSoft,
    borderWidth: 1,
    borderColor: COLORS.campaignBorder,
    padding: 10,
    borderRadius: RADIUS.sm,
    marginBottom: 10,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: COLORS.campaign,
  },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: "800",
    color: COLORS.text,
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 6,
  },
  selectorField: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
    marginBottom: 12,
  },
  selectorDisabled: {
    backgroundColor: COLORS.surfaceMuted,
    opacity: 0.7,
  },
  selectorValue: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
  },
  selectorPlaceholder: {
    fontWeight: "400",
    color: COLORS.textMuted,
  },
  neighborhoodHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  listPickLink: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary,
  },
  tripleRow: {
    flexDirection: "row",
    gap: 8,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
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
    marginTop: 4,
    marginBottom: 8,
    gap: 8,
  },
  checkboxLabel: {
    fontSize: 13.5,
    fontWeight: "600",
    color: COLORS.text,
  },
  stickyFooter: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: "78%",
    paddingTop: 14,
  },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.text,
  },
  pickerSearchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surfaceMuted,
    margin: SPACING.md,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: RADIUS.sm,
    gap: 8,
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  pickerRowText: {
    fontSize: 14.5,
    fontWeight: "600",
    color: COLORS.text,
  },
  pickerEmptyText: {
    textAlign: "center",
    padding: 24,
    fontSize: 13.5,
    color: COLORS.textSecondary,
  },
});
