export type AddressStructuredParts = {
  city?: string;
  district?: string;
  neighborhood?: string;
  street?: string;
  buildingNo?: string;
  floor?: string;
  apartmentNo?: string;
};

export type DeliveryZonePolicy = {
  restricted: boolean;
  allowedCities: string[];
  allowedDistricts: string[];
  message?: string;
};

export function normalizeTurkishText(input: string): string {
  return (input || "")
    .trim()
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/\s+/g, " ");
}

export function isValidCoordinatePair(
  latitude?: number | null,
  longitude?: number | null
): boolean {
  if (typeof latitude !== "number" || typeof longitude !== "number") return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude === 0 && longitude === 0) return false;
  return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

export function isTurkeyCoordinate(latitude: number, longitude: number): boolean {
  return latitude >= 35.5 && latitude <= 42.5 && longitude >= 25.5 && longitude <= 45.0;
}

/**
 * Rejects stale (>120s) or low-accuracy (>150m) GPS readings so unreliable coordinates
 * are not silently saved as a precise delivery location.
 */
export function isGpsFixReliable(
  fix: { accuracy?: number | null; timestamp?: number | null },
  nowMs: number = Date.now()
): { reliable: boolean; reason?: string } {
  if (typeof fix.timestamp === "number" && fix.timestamp > 0) {
    const ageMs = nowMs - fix.timestamp;
    if (ageMs > 120_000) {
      return {
        reliable: false,
        reason: "Alınan GPS konumu güncel değil. Lütfen açık bir alanda tekrar deneyin veya haritadan seçin.",
      };
    }
  }
  if (typeof fix.accuracy === "number" && fix.accuracy > 150) {
    return {
      reliable: false,
      reason: `GPS konum doğruluğu düşük (±${Math.round(fix.accuracy)} m). Lütfen harita pinini manuel olarak doğrulayın.`,
    };
  }
  return { reliable: true };
}

export function buildFormattedAddressLine(parts: AddressStructuredParts): string {
  const segments: string[] = [];

  const neighborhood = parts.neighborhood?.trim();
  if (neighborhood) {
    segments.push(
      /mah(\.|allesi)?$/i.test(neighborhood) ? neighborhood : `${neighborhood} Mah.`
    );
  }

  const street = parts.street?.trim();
  if (street) {
    segments.push(street);
  }

  const buildingParts: string[] = [];
  if (parts.buildingNo?.trim()) buildingParts.push(`No: ${parts.buildingNo.trim()}`);
  if (parts.floor?.trim()) buildingParts.push(`Kat: ${parts.floor.trim()}`);
  if (parts.apartmentNo?.trim()) buildingParts.push(`Daire: ${parts.apartmentNo.trim()}`);
  if (buildingParts.length > 0) {
    segments.push(buildingParts.join(", "));
  }

  const district = parts.district?.trim();
  const city = parts.city?.trim();
  if (district && city) {
    segments.push(`${district} / ${city}`);
  } else if (city) {
    segments.push(city);
  } else if (district) {
    segments.push(district);
  }

  return segments.join(", ");
}

export function matchProvinceByName<T extends { id: number; name: string }>(
  provinces: T[],
  candidate?: string | null
): T | undefined {
  if (!candidate?.trim()) return undefined;
  const cleaned = normalizeTurkishText(
    candidate.replace(/\b(ili|province|vilayeti)\b/gi, "")
  );
  if (!cleaned) return undefined;

  return (
    provinces.find((p) => normalizeTurkishText(p.name) === cleaned) ||
    provinces.find((p) => {
      const n = normalizeTurkishText(p.name);
      return cleaned.includes(n) || n.includes(cleaned);
    })
  );
}

export function matchDistrictByName<T extends { id: number; name: string }>(
  districts: T[],
  candidate?: string | null
): T | undefined {
  if (!candidate?.trim()) return undefined;
  const cleaned = normalizeTurkishText(
    candidate.replace(/\b(ilcesi|ilçesi|district|belediyesi)\b/gi, "")
  );
  if (!cleaned) return undefined;

  return (
    districts.find((d) => normalizeTurkishText(d.name) === cleaned) ||
    districts.find((d) => {
      const n = normalizeTurkishText(d.name);
      return cleaned.includes(n) || n.includes(cleaned);
    })
  );
}

export function checkDeliveryZone(
  city?: string,
  district?: string,
  policy?: DeliveryZonePolicy | null
): { allowed: boolean; warning?: string } {
  if (!policy || !policy.restricted) {
    return { allowed: true };
  }

  const normCity = normalizeTurkishText(city || "");
  const normDistrict = normalizeTurkishText(district || "");

  if (policy.allowedCities.length > 0) {
    if (!normCity) return { allowed: true };
    const cityAllowed = policy.allowedCities.some(
      (c) => normalizeTurkishText(c) === normCity
    );
    if (!cityAllowed) {
      return {
        allowed: false,
        warning:
          policy.message ||
          `Seçtiğiniz il (${city}) şu an teslimat bölgemiz dışındadır. Aktif hizmet illeri: ${policy.allowedCities.join(", ")}.`,
      };
    }
  }

  if (policy.allowedDistricts.length > 0 && normDistrict) {
    const districtAllowed = policy.allowedDistricts.some(
      (d) => normalizeTurkishText(d) === normDistrict
    );
    if (!districtAllowed) {
      return {
        allowed: false,
        warning:
          policy.message ||
          `Seçtiğiniz ilçe (${district}) şu an teslimat bölgemiz dışındadır.`,
      };
    }
  }

  return { allowed: true };
}
