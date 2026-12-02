import { apiFetchAuthed } from "./authedClient";
import { apiFetch } from "./client";
import { Address } from "../../types";
import { DeliveryZonePolicy } from "../../utils/addressHelpers";

export type AddressPayload = {
  title: string;
  detail: string;
  note?: string;
  isDefault?: boolean;
  city?: string;
  district?: string;
  neighborhood?: string;
  street?: string;
  buildingNo?: string;
  floor?: string;
  apartmentNo?: string;
  latitude?: number | null;
  longitude?: number | null;
};

type RawAddressRecord = Partial<Address> & {
  addressLine?: string;
  addressDescription?: string;
};

type GetAddressesResponse =
  | RawAddressRecord[]
  | {
      addresses?: RawAddressRecord[];
      data?: RawAddressRecord[];
    };

type SingleAddressResponse =
  | RawAddressRecord
  | {
      address?: RawAddressRecord;
      data?: RawAddressRecord;
    };

function parseOptionalCoord(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return null;
}

function normalizeAddress(address: RawAddressRecord, index: number): Address {
  const resolvedId = String(
    address?.id ?? address?._id ?? `${address?.title || "addr"}-${index}`
  );
  return {
    id: resolvedId,
    _id: address?._id ? String(address._id) : resolvedId,
    title: String(address?.title ?? ""),
    detail: String(address?.detail ?? address?.addressLine ?? ""),
    note: String(address?.note ?? address?.addressDescription ?? ""),
    isDefault: Boolean(address?.isDefault),
    city: address?.city ? String(address.city) : undefined,
    district: address?.district ? String(address.district) : undefined,
    neighborhood: address?.neighborhood ? String(address.neighborhood) : undefined,
    street: address?.street ? String(address.street) : undefined,
    buildingNo: address?.buildingNo ? String(address.buildingNo) : undefined,
    floor: address?.floor ? String(address.floor) : undefined,
    apartmentNo: address?.apartmentNo ? String(address.apartmentNo) : undefined,
    latitude: parseOptionalCoord(address?.latitude),
    longitude: parseOptionalCoord(address?.longitude),
  };
}

function unwrapSingleAddress(
  res: SingleAddressResponse,
  fallback: AddressPayload
): Address {
  if (res && typeof res === "object") {
    const wrapped = res as { address?: RawAddressRecord; data?: RawAddressRecord };
    if (wrapped.address && typeof wrapped.address === "object") {
      return normalizeAddress(wrapped.address, Date.now());
    }
    if (wrapped.data && typeof wrapped.data === "object") {
      return normalizeAddress(wrapped.data, Date.now());
    }
    return normalizeAddress(res as RawAddressRecord, Date.now());
  }
  return normalizeAddress(fallback, Date.now());
}

function buildRequestBody(payload: AddressPayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    title: payload.title.trim(),
    detail: payload.detail.trim(),
    note: (payload.note ?? "").trim(),
    isDefault: Boolean(payload.isDefault),
  };

  if (payload.city?.trim()) body.city = payload.city.trim();
  if (payload.district?.trim()) body.district = payload.district.trim();
  if (payload.neighborhood?.trim()) body.neighborhood = payload.neighborhood.trim();
  if (payload.street?.trim()) body.street = payload.street.trim();
  if (payload.buildingNo?.trim()) body.buildingNo = payload.buildingNo.trim();
  if (payload.floor?.trim()) body.floor = payload.floor.trim();
  if (payload.apartmentNo?.trim()) body.apartmentNo = payload.apartmentNo.trim();
  if (typeof payload.latitude === "number" && Number.isFinite(payload.latitude)) {
    body.latitude = payload.latitude;
  }
  if (typeof payload.longitude === "number" && Number.isFinite(payload.longitude)) {
    body.longitude = payload.longitude;
  }

  return body;
}

export async function getAddresses(accessToken?: string | null): Promise<Address[]> {
  const res = await apiFetchAuthed<GetAddressesResponse>("/user/addresses", {
    accessToken,
  });

  const list = Array.isArray(res)
    ? res
    : Array.isArray(res?.addresses)
    ? res.addresses
    : Array.isArray(res?.data)
    ? res.data
    : [];

  return list.map((address, index) => normalizeAddress(address, index));
}

export async function createAddress(
  accessToken: string | null | undefined,
  payload: AddressPayload
): Promise<Address> {
  const created = await apiFetchAuthed<SingleAddressResponse>("/user/addresses", {
    method: "POST",
    accessToken,
    body: JSON.stringify(buildRequestBody(payload)),
  });

  return unwrapSingleAddress(created, payload);
}

export async function updateAddress(
  accessToken: string | null | undefined,
  id: string,
  payload: AddressPayload
): Promise<Address> {
  const updated = await apiFetchAuthed<SingleAddressResponse>(`/user/addresses/${id}`, {
    method: "PUT",
    accessToken,
    body: JSON.stringify(buildRequestBody(payload)),
  });

  return unwrapSingleAddress(updated, { ...payload });
}

export async function deleteAddress(
  accessToken: string | null | undefined,
  id: string
) {
  return apiFetchAuthed<void>(`/user/addresses/${id}`, {
    method: "DELETE",
    accessToken,
  });
}

export async function getDeliveryZones(): Promise<DeliveryZonePolicy> {
  try {
    const res = await apiFetch<Partial<DeliveryZonePolicy>>("/delivery-zones");
    if (res && typeof res === "object") {
      return {
        restricted: Boolean(res.restricted),
        allowedCities: Array.isArray(res.allowedCities) ? res.allowedCities : [],
        allowedDistricts: Array.isArray(res.allowedDistricts) ? res.allowedDistricts : [],
        message: typeof res.message === "string" ? res.message : undefined,
      };
    }
  } catch {
    // Endpoint not yet deployed on staging -> treat as unrestricted
  }
  return { restricted: false, allowedCities: [], allowedDistricts: [] };
}
