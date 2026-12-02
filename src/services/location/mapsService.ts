import * as Location from "expo-location";
import { isGpsFixReliable, isValidCoordinatePair, normalizeTurkishText } from "../../utils/addressHelpers";
import { getAllProvinces } from "./turkeyAddressData";

export type PlaceSuggestion = {
  id: string;
  title: string;
  subtitle: string;
  latitude?: number;
  longitude?: number;
  city?: string;
  district?: string;
  neighborhood?: string;
  street?: string;
  buildingNo?: string;
  provider: "local" | "osm";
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

// In-memory caches and rate guards to avoid redundant geocoding or OSM requests
const reverseGeocodeCache = new Map<string, ResolvedLocationAddress | null>();
const osmSearchCache = new Map<string, PlaceSuggestion[]>();
let lastOsmRequestAt = 0;
const OSM_MIN_INTERVAL_MS = 1100; // Respect OpenStreetMap Nominatim 1 req/sec policy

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
 * Privacy-preserving native on-device reverse geocoding via Expo Location
 * (Apple CLGeocoder on iOS / Android Geocoder on Android).
 * Does not require any Google API key or send coordinates to unnecessary third parties.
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
    const district = rawDistrict && rawDistrict !== city ? rawDistrict : top.subregion || undefined;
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
 * Local instant search across official 81 Turkish provinces & 973 districts (zero external traffic),
 * combined with rate-limited, cached OpenStreetMap Nominatim lookup for street/neighborhood queries.
 */
export async function searchAddressSuggestions(query: string): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const normQuery = normalizeTurkishText(trimmed);

  // 1) Local matches from bundled official Turkey 81 provinces & 973 districts (instant, offline)
  const localMatches: PlaceSuggestion[] = [];
  for (const prov of getAllProvinces()) {
    if (normalizeTurkishText(prov.name).includes(normQuery)) {
      localMatches.push({
        id: `local-prov-${prov.id}`,
        title: prov.name,
        subtitle: "İl (Türkiye)",
        city: prov.name,
        provider: "local",
      });
    }
    for (const dist of prov.districts) {
      if (normalizeTurkishText(dist.name).includes(normQuery)) {
        localMatches.push({
          id: `local-dist-${dist.id}`,
          title: `${dist.name}, ${prov.name}`,
          subtitle: `${prov.name} İlçesi`,
          city: prov.name,
          district: dist.name,
          provider: "local",
        });
      }
      if (localMatches.length >= 4) break;
    }
    if (localMatches.length >= 4) break;
  }

  // Return cached OSM results if already queried
  if (osmSearchCache.has(normQuery)) {
    const cachedOsm = osmSearchCache.get(normQuery) ?? [];
    return [...cachedOsm, ...localMatches].slice(0, 6);
  }

  // Only query OSM Nominatim for sufficiently specific queries (>= 4 chars) and respect 1 req/sec rate limit
  if (trimmed.length < 4) {
    return localMatches;
  }

  const now = Date.now();
  if (now - lastOsmRequestAt < OSM_MIN_INTERVAL_MS) {
    return localMatches;
  }
  lastOsmRequestAt = now;

  const osmCtrl = new AbortController();
  const osmTimer = setTimeout(() => osmCtrl.abort(), 6500);
  try {
    const params = new URLSearchParams({
      q: trimmed,
      format: "jsonv2",
      addressdetails: "1",
      countrycodes: "tr",
      limit: "5",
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
    if (!res.ok) return localMatches;
    const data = await res.json();
    if (!Array.isArray(data)) return localMatches;

    const osmResults: PlaceSuggestion[] = data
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

        const parts = String(item.display_name || "")
          .split(",")
          .map((s: string) => s.trim());
        const title = item.name || parts[0] || trimmed;
        const subtitle = parts.slice(1, 4).join(", ");

        return {
          id: `osm-${item.place_id || idx}`,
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

    osmSearchCache.set(normQuery, osmResults);
    return [...osmResults, ...localMatches].slice(0, 6);
  } catch {
    return localMatches;
  } finally {
    clearTimeout(osmTimer);
  }
}

/**
 * Forward-geocodes a province/district/address text using native on-device Expo Location
 * so selecting a local Turkish province/district can center the map cleanly without Google APIs.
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
