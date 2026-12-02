import * as Location from "expo-location";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { API_BASE_URL } from "../../config/env";
import { isGpsFixReliable, isValidCoordinatePair } from "../../utils/addressHelpers";

export type PlaceSuggestion = {
  id: string;
  title: string;
  subtitle: string;
  latitude?: number;
  longitude?: number;
  placeId?: string;
  city?: string;
  district?: string;
  neighborhood?: string;
  street?: string;
  buildingNo?: string;
  provider: "google" | "osm";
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
  provider: "google" | "native" | "osm";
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

export function isNativeGoogleMapsConfigured(): boolean {
  const extra = Constants.expoConfig?.extra as
    | {
        googleMapsIosConfigured?: boolean;
        googleMapsAndroidConfigured?: boolean;
      }
    | undefined;
  if (Platform.OS === "ios") {
    return Boolean(extra?.googleMapsIosConfigured);
  }
  return Boolean(extra?.googleMapsAndroidConfigured);
}

/**
 * Foreground-only GPS acquisition for address selection (never tracks in background).
 * Handles permission checks, disabled GPS services, stale/low-accuracy fixes gracefully.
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
        message: "Geçerli GPS koordinatı alınamadı. Lütfen tekrar deneyin veya haritadan seçin.",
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
 * Reverse geocoding:
 * 1) Tries Go backend Google Geocoding proxy (`/maps/reverse-geocode`) so API keys stay server-side.
 * 2) Falls back to native iOS/Android geocoder (`Location.reverseGeocodeAsync`).
 */
export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number
): Promise<ResolvedLocationAddress | null> {
  if (!isValidCoordinatePair(latitude, longitude)) return null;

  // 1) Backend Google Geocoding API proxy (server-side GOOGLE_MAPS_API_KEY)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `${API_BASE_URL}/maps/reverse-geocode?lat=${encodeURIComponent(
        String(latitude)
      )}&lng=${encodeURIComponent(String(longitude))}`,
      { signal: controller.signal }
    );
    if (res.ok) {
      const data = await res.json();
      if (data && (data.city || data.district || data.formattedAddress)) {
        return {
          latitude,
          longitude,
          city: data.city || undefined,
          district: data.district || undefined,
          neighborhood: data.neighborhood || undefined,
          street: data.street || undefined,
          buildingNo: data.buildingNo || undefined,
          formattedAddress: data.formattedAddress || undefined,
          provider: "google",
        };
      }
    }
  } catch {
    // Fallback to native on-device reverse geocoder
  } finally {
    clearTimeout(timeoutId);
  }

  // 2) Native on-device reverse geocoder (Apple CLGeocoder on iOS / Android Geocoder)
  try {
    const places = await Location.reverseGeocodeAsync({ latitude, longitude });
    const top = places?.[0];
    if (top) {
      const city = top.region || top.city || undefined;
      const district = top.subregion || top.city || undefined;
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

      return {
        latitude,
        longitude,
        city,
        district: district !== city ? district : top.subregion || undefined,
        neighborhood,
        street,
        buildingNo,
        formattedAddress: top.formattedAddress || formattedParts.join(", ") || undefined,
        provider: "native",
      };
    }
  } catch {
    // Ignore native geocoder errors
  }

  return null;
}

/**
 * Address search / Places Autocomplete:
 * 1) Tries Go backend Google Places Autocomplete proxy (`/maps/autocomplete`).
 * 2) Falls back to OpenStreetMap Nominatim Turkey search when Google Places API key is not configured.
 */
export async function searchAddressSuggestions(
  query: string,
  biasCoords?: { latitude: number; longitude: number } | null
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  // 1) Backend Google Places proxy
  const proxyCtrl = new AbortController();
  const proxyTimer = setTimeout(() => proxyCtrl.abort(), 5000);
  try {
    const params = new URLSearchParams({ q: trimmed });
    if (biasCoords && isValidCoordinatePair(biasCoords.latitude, biasCoords.longitude)) {
      params.set("lat", String(biasCoords.latitude));
      params.set("lng", String(biasCoords.longitude));
    }
    const res = await fetch(`${API_BASE_URL}/maps/autocomplete?${params.toString()}`, {
      signal: proxyCtrl.signal,
    });
    if (res.ok) {
      const json = await res.json();
      const items = Array.isArray(json?.predictions) ? json.predictions : [];
      if (items.length > 0) {
        return items.map((p: any, idx: number) => ({
          id: String(p.placeId || p.id || idx),
          placeId: p.placeId,
          title: String(p.mainText || p.description || ""),
          subtitle: String(p.secondaryText || p.description || ""),
          latitude: typeof p.latitude === "number" ? p.latitude : undefined,
          longitude: typeof p.longitude === "number" ? p.longitude : undefined,
          city: p.city || undefined,
          district: p.district || undefined,
          neighborhood: p.neighborhood || undefined,
          street: p.street || undefined,
          buildingNo: p.buildingNo || undefined,
          provider: "google" as const,
        }));
      }
    }
  } catch {
    // Fall through to Nominatim Turkey search
  } finally {
    clearTimeout(proxyTimer);
  }

  // 2) OpenStreetMap Nominatim Turkey structured address search
  const osmCtrl = new AbortController();
  const osmTimer = setTimeout(() => osmCtrl.abort(), 6500);
  try {
    const params = new URLSearchParams({
      q: trimmed,
      format: "jsonv2",
      addressdetails: "1",
      countrycodes: "tr",
      limit: "6",
      "accept-language": "tr",
    });
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        headers: {
          "User-Agent": "HerEveMarketMobile/1.0 (https://herevemarket.com)",
        },
        signal: osmCtrl.signal,
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return data
      .map((item: any, idx: number) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        const addr = item.address || {};
        const city = addr.province || addr.state || addr.city || undefined;
        const district =
          addr.town || addr.county || addr.city_district || addr.municipality || undefined;
        const neighborhood =
          addr.suburb || addr.neighbourhood || addr.quarter || addr.village || undefined;
        const street = addr.road || addr.pedestrian || addr.residential || undefined;
        const buildingNo = addr.house_number || undefined;

        const parts = String(item.display_name || "").split(",").map((s: string) => s.trim());
        const title = item.name || parts[0] || trimmed;
        const subtitle = parts.slice(1, 4).join(", ");

        return {
          id: String(item.place_id || idx),
          title,
          subtitle,
          latitude: Number.isFinite(lat) ? lat : undefined,
          longitude: Number.isFinite(lng) ? lng : undefined,
          city,
          district,
          neighborhood,
          street,
          buildingNo,
          provider: "osm" as const,
        };
      })
      .filter((item) => isValidCoordinatePair(item.latitude, item.longitude));
  } catch {
    return [];
  } finally {
    clearTimeout(osmTimer);
  }
}

/**
 * Resolves place details (coordinates + address components) for a Google Place ID via backend proxy.
 */
export async function resolvePlaceDetails(
  placeId: string
): Promise<ResolvedLocationAddress | null> {
  if (!placeId) return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `${API_BASE_URL}/maps/place-details?placeId=${encodeURIComponent(placeId)}`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!isValidCoordinatePair(data?.latitude, data?.longitude)) return null;
    return {
      latitude: data.latitude,
      longitude: data.longitude,
      city: data.city || undefined,
      district: data.district || undefined,
      neighborhood: data.neighborhood || undefined,
      street: data.street || undefined,
      buildingNo: data.buildingNo || undefined,
      formattedAddress: data.formattedAddress || undefined,
      provider: "google",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
