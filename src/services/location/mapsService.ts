import * as Location from "expo-location";
import {
  isGpsFixReliable,
  isValidCoordinatePair,
  normalizeTurkishText,
} from "../../utils/addressHelpers";
import {
  getAllProvinces,
  TurkeyNeighborhood,
} from "./turkeyAddressData";

export type PlaceSuggestion = {
  id: string;
  title: string;
  subtitle: string;
  city?: string;
  district?: string;
  neighborhood?: string;
  provider: "local";
};

export type ResolvedLocationAddress = {
  latitude: number;
  longitude: number;
  city?: string;
  district?: string;
  neighborhood?: string;
  street?: string;
  buildingNo?: string;
  formattedAddress?: string;
  provider: "native";
};

export type GpsLocationResult =
  | {
      ok: true;
      latitude: number;
      longitude: number;
      accuracy?: number | null;
      warning?: string;
    }
  | {
      ok: false;
      code: "PERMISSION_DENIED" | "SERVICES_DISABLED" | "UNRELIABLE" | "FAILED";
      message: string;
    };

// In-memory cache to avoid redundant native reverse-geocoding calls (~11m grid precision)
const reverseGeocodeCache = new Map<string, ResolvedLocationAddress | null>();

/**
 * Foreground-only GPS acquisition for address selection (never tracks in background).
 * Handles permission checks, disabled GPS services, and stale/low-accuracy fixes gracefully.
 */
export async function acquireCurrentGpsPosition(): Promise<GpsLocationResult> {
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return {
        ok: false,
        code: "SERVICES_DISABLED",
        message:
          "Konum servisleri (GPS) kapalı görünüyor. Lütfen cihaz ayarlarından konum servislerini açın veya adresinizi manuel olarak girin.",
      };
    }

    const currentPerm = await Location.getForegroundPermissionsAsync();
    let finalStatus = currentPerm.status;

    if (finalStatus !== Location.PermissionStatus.GRANTED) {
      const requested = await Location.requestForegroundPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== Location.PermissionStatus.GRANTED) {
      return {
        ok: false,
        code: "PERMISSION_DENIED",
        message:
          "Konum izni verilmedi. Haritadan manuel olarak konum seçebilir veya adres alanlarını kendiniz doldurabilirsiniz.",
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    const { latitude, longitude, accuracy } = position.coords;
    if (!isValidCoordinatePair(latitude, longitude)) {
      return {
        ok: false,
        code: "FAILED",
        message:
          "Geçerli GPS koordinatı alınamadı. Lütfen tekrar deneyin veya haritadan seçin.",
      };
    }

    const reliability = isGpsFixReliable({
      accuracy,
      timestamp: position.timestamp,
    });

    if (!reliability.reliable) {
      return {
        ok: true,
        latitude,
        longitude,
        accuracy,
        warning: reliability.reason,
      };
    }

    return {
      ok: true,
      latitude,
      longitude,
      accuracy,
    };
  } catch {
    return {
      ok: false,
      code: "FAILED",
      message:
        "Mevcut konum alınamadı. Harita üzerinden konum işaretleyebilir veya adresinizi manuel girebilirsiniz.",
    };
  }
}

/**
 * Privacy-preserving native on-device reverse geocoding via Expo Location
 * (Apple CLGeocoder on iOS / Android Geocoder on Android).
 * Sends zero requests to external third-party geocoding APIs.
 */
export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number
): Promise<ResolvedLocationAddress | null> {
  if (!isValidCoordinatePair(latitude, longitude)) return null;

  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  if (reverseGeocodeCache.has(cacheKey)) {
    return reverseGeocodeCache.get(cacheKey) ?? null;
  }

  try {
    const places = await Location.reverseGeocodeAsync({ latitude, longitude });
    const top = places?.[0];
    if (!top) {
      reverseGeocodeCache.set(cacheKey, null);
      return null;
    }

    const city = top.region || top.city || undefined;
    const rawDistrict = top.subregion || top.city || undefined;
    const district =
      rawDistrict && rawDistrict !== city ? rawDistrict : top.subregion || undefined;
    const neighborhood = top.district || undefined;
    const street = top.street || undefined;
    const buildingNo =
      top.streetNumber && /^\d+[a-zA-Z0-9/-]*$/.test(top.streetNumber.trim())
        ? top.streetNumber.trim()
        : undefined;

    const formattedParts = [
      neighborhood,
      street ? `${street}${buildingNo ? ` No: ${buildingNo}` : ""}` : undefined,
      district,
      city,
    ].filter(Boolean);

    const resolved: ResolvedLocationAddress = {
      latitude,
      longitude,
      city,
      district,
      neighborhood,
      street,
      buildingNo,
      formattedAddress: top.formattedAddress || formattedParts.join(", ") || undefined,
      provider: "native",
    };

    reverseGeocodeCache.set(cacheKey, resolved);
    return resolved;
  } catch {
    return null;
  }
}

/**
 * 100% local address search across bundled official 81 Turkish provinces, 973 districts,
 * and currently loaded neighborhoods for the active district.
 * Never sends user address queries to public Nominatim or third-party autocomplete services.
 */
export function searchLocalTurkishAddresses(
  query: string,
  context?: {
    selectedProvinceName?: string;
    selectedDistrictName?: string;
    activeNeighborhoods?: TurkeyNeighborhood[];
  }
): PlaceSuggestion[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const normQuery = normalizeTurkishText(trimmed);
  const results: PlaceSuggestion[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: PlaceSuggestion) => {
    if (seen.has(item.id) || results.length >= 12) return;
    seen.add(item.id);
    results.push(item);
  };

  // 1) Active district's official neighborhoods first (most specific)
  if (
    context?.activeNeighborhoods &&
    context.activeNeighborhoods.length > 0 &&
    context.selectedProvinceName &&
    context.selectedDistrictName
  ) {
    for (const nb of context.activeNeighborhoods) {
      if (normalizeTurkishText(nb.name).includes(normQuery)) {
        pushUnique({
          id: `local-nb-${nb.id}-${nb.name}`,
          title: nb.name,
          subtitle: `${context.selectedDistrictName} / ${context.selectedProvinceName} (Mahalle)`,
          city: context.selectedProvinceName,
          district: context.selectedDistrictName,
          neighborhood: nb.name,
          provider: "local",
        });
      }
      if (results.length >= 6) break;
    }
  }

  // 2) Official 81 Turkish provinces & 973 districts
  const provinces = getAllProvinces();
  for (const prov of provinces) {
    const provNorm = normalizeTurkishText(prov.name);
    if (provNorm.includes(normQuery)) {
      pushUnique({
        id: `local-prov-${prov.id}`,
        title: prov.name,
        subtitle: "İl (Türkiye)",
        city: prov.name,
        provider: "local",
      });
    }
    for (const dist of prov.districts) {
      const distNorm = normalizeTurkishText(dist.name);
      const combined = `${distNorm} ${provNorm}`;
      if (distNorm.includes(normQuery) || combined.includes(normQuery)) {
        pushUnique({
          id: `local-dist-${dist.id}`,
          title: `${dist.name}, ${prov.name}`,
          subtitle: `${prov.name} İlçesi`,
          city: prov.name,
          district: dist.name,
          provider: "local",
        });
      }
      if (results.length >= 12) break;
    }
    if (results.length >= 12) break;
  }

  return results;
}

/**
 * Forward-geocodes a selected Turkish province/district/neighborhood on-device via Expo Location
 * so the map can smoothly focus onto the chosen administrative area without external third-party APIs.
 */
export async function forwardGeocodeLocally(
  query: string
): Promise<{ latitude: number; longitude: number } | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  try {
    const results = await Location.geocodeAsync(`${trimmed}, Türkiye`);
    const top = results?.[0];
    if (top && isValidCoordinatePair(top.latitude, top.longitude)) {
      return { latitude: top.latitude, longitude: top.longitude };
    }
  } catch {
    // Ignore native geocode errors
  }
  return null;
}
