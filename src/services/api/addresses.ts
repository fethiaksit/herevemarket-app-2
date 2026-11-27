import { apiFetchAuthed } from "./authedClient";
import { Address } from "../../types";

export type AddressPayload = Pick<Address, "title" | "detail" | "note" | "isDefault">;

type GetAddressesResponse =
  | Address[]
  | {
      addresses?: Address[];
      data?: Address[];
    };

type SingleAddressResponse =
  | Address
  | {
      address?: Address;
      data?: Address;
      id?: string;
      _id?: string;
      title?: string;
      detail?: string;
      note?: string;
      isDefault?: boolean;
    };

function normalizeAddress(address: Partial<Address>, index: number): Address {
  const resolvedId = String(address?.id ?? address?._id ?? `${address?.title || "addr"}-${index}`);
  return {
    id: resolvedId,
    _id: address?._id ? String(address._id) : resolvedId,
    title: String(address?.title ?? ""),
    detail: String(address?.detail ?? ""),
    note: address?.note ? String(address.note) : "",
    isDefault: Boolean(address?.isDefault),
  };
}

function unwrapSingleAddress(res: SingleAddressResponse, fallback: AddressPayload): Address {
  if (res && typeof res === "object") {
    const wrapped = res as { address?: Address; data?: Address };
    if (wrapped.address && typeof wrapped.address === "object") {
      return normalizeAddress(wrapped.address, Date.now());
    }
    if (wrapped.data && typeof wrapped.data === "object") {
      return normalizeAddress(wrapped.data, Date.now());
    }
    return normalizeAddress(res as Address, Date.now());
  }
  return normalizeAddress(fallback, Date.now());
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

export async function createAddress(accessToken: string | null | undefined, payload: AddressPayload): Promise<Address> {
  const created = await apiFetchAuthed<SingleAddressResponse>("/user/addresses", {
    method: "POST",
    accessToken,
    body: JSON.stringify(payload),
  });

  return unwrapSingleAddress(created, payload);
}

export async function updateAddress(accessToken: string | null | undefined, id: string, payload: AddressPayload): Promise<Address> {
  const updated = await apiFetchAuthed<SingleAddressResponse>(`/user/addresses/${id}`, {
    method: "PUT",
    accessToken,
    body: JSON.stringify(payload),
  });

  return unwrapSingleAddress(updated, { ...payload });
}

export async function deleteAddress(accessToken: string | null | undefined, id: string) {
  return apiFetchAuthed<void>(`/user/addresses/${id}`, {
    method: "DELETE",
    accessToken,
  });
}
