import rawProvinces from "../../data/turkeyProvinces.json";
import { normalizeTurkishText } from "../../utils/addressHelpers";

export type TurkeyDistrict = {
  id: number;
  name: string;
};

export type TurkeyProvince = {
  id: number;
  name: string;
  districts: TurkeyDistrict[];
};

export type TurkeyNeighborhood = {
  id: number;
  name: string;
};

const PROVINCES: TurkeyProvince[] = rawProvinces as TurkeyProvince[];
const neighborhoodsCache = new Map<number, TurkeyNeighborhood[]>();

export function getAllProvinces(): TurkeyProvince[] {
  return PROVINCES;
}

export function getDistrictsForProvince(provinceId: number | null): TurkeyDistrict[] {
  if (!provinceId) return [];
  const found = PROVINCES.find((p) => p.id === provinceId);
  return found ? found.districts : [];
}

export function filterTurkeyItems<T extends { name: string }>(
  items: T[],
  query: string
): T[] {
  const q = normalizeTurkishText(query);
  if (!q) return items;
  return items.filter((item) => normalizeTurkishText(item.name).includes(q));
}

/**
 * Fetches official Turkish neighborhoods for a given district ID from TurkiyeAPI.
 * Results are cached per district in memory; never fabricates placeholder neighborhoods.
 */
export async function fetchNeighborhoodsForDistrict(
  districtId: number
): Promise<{ items: TurkeyNeighborhood[]; error?: string }> {
  if (!districtId) return { items: [] };

  const cached = neighborhoodsCache.get(districtId);
  if (cached) {
    return { items: cached };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(
      `https://api.turkiyeapi.dev/v1/neighborhoods?districtId=${districtId}&limit=1000`,
      { signal: controller.signal }
    );
    if (!res.ok) {
      return {
        items: [],
        error: "Mahalle listesi şu anda alınamadı. Mahalle adını manuel olarak yazabilirsiniz.",
      };
    }
    const json = await res.json();
    const rawList: Array<{ id?: number; name?: string }> = Array.isArray(json?.data)
      ? json.data
      : [];

    const uniqueMap = new Map<string, TurkeyNeighborhood>();
    for (const entry of rawList) {
      const name = String(entry?.name || "").trim();
      if (!name) continue;
      const key = normalizeTurkishText(name);
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, { id: Number(entry?.id || uniqueMap.size + 1), name });
      }
    }

    const sorted = Array.from(uniqueMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "tr")
    );
    if (sorted.length > 0) {
      neighborhoodsCache.set(districtId, sorted);
    }
    return { items: sorted };
  } catch {
    return {
      items: [],
      error: "Mahalle listesine ulaşılamadı. Mahalle adını manuel olarak girebilirsiniz.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
