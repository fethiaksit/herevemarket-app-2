import { apiFetch } from "./client";
import { apiFetchAuthed } from "./authedClient";
import { AuthOrderPayload, GuestOrderPayload } from "../../types";

function removeUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .map((item) => removeUndefinedDeep(item))
      .filter((item) => item !== undefined) as T;
  }

  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).reduce((acc, [key, item]) => {
      if (item === undefined) return acc;
      acc[key] = removeUndefinedDeep(item);
      return acc;
    }, {} as Record<string, unknown>) as T;
  }

  return value;
}

export type OrderSubmitResponse = {
  id: string;
  orderId?: string;
  status?: string;
  totalPrice?: number;
  idempotentReplay?: boolean;
  summary?: {
    total: number;
    subtotal: number;
    discount?: number;
    campaignDiscount?: number;
    couponCode?: string;
    couponDiscount?: number;
    freeDelivery?: boolean;
    itemCount: number;
    isGuest?: boolean;
  };
};

export type UserOrderRecord = {
  id: string;
  status: string;
  totalPrice: number;
  subtotal?: number;
  discount?: number;
  total?: number;
  paymentMethod: string;
  items: Array<{
    productId: string;
    name: string;
    price: number;
    unitPrice?: number;
    totalLinePrice?: number;
    quantity: number;
  }>;
  customer: {
    title: string;
    detail: string;
    note?: string;
    phone?: string;
  };
  createdAt: string;
};

export async function getUserOrders(
  accessToken?: string | null,
  page = 1,
  limit = 20
): Promise<{ data: UserOrderRecord[]; pagination?: { page: number; limit: number; total: number; totalPages: number } }> {
  const res = await apiFetchAuthed<{
    data?: UserOrderRecord[];
    pagination?: { page: number; limit: number; total: number; totalPages: number };
  }>(`/user/orders?page=${page}&limit=${limit}`, {
    accessToken,
  });

  return {
    data: Array.isArray(res?.data) ? res.data : [],
    pagination: res?.pagination,
  };
}

export type OrderStatusHistoryItem = {
  fromStatus?: string;
  toStatus: string;
  actorRole?: string;
  actorName?: string;
  timestamp: string;
  note?: string;
};

export type OrderTrackingData = {
  orderId: string;
  orderCode: string;
  status: string;
  statusLabel: string;
  liveTrackingActive: boolean;
  deliveryCode?: string;
  deliveryCodeExpiresAt?: string | null;
  courier?: {
    name: string;
    vehicleType?: string;
  } | null;
  courierLocation?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    heading?: number;
    speed?: number;
    recordedAt: string;
    receivedAt: string;
    ageSeconds: number;
    isStale: boolean;
  } | null;
  deliveryAddress?: {
    title?: string;
    city?: string;
    district?: string;
    neighborhood?: string;
    detail?: string;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  statusHistory: OrderStatusHistoryItem[];
  assignedAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
};

export async function getOrderTracking(
  orderId: string,
  accessToken?: string | null
): Promise<OrderTrackingData | null> {
  const res = await apiFetchAuthed<{ data?: OrderTrackingData }>(
    `/user/orders/${encodeURIComponent(orderId)}/tracking`,
    { accessToken }
  );
  return res?.data ?? null;
}

export async function cancelOrder(orderId: string, accessToken?: string | null) {
  return apiFetchAuthed<{ message: string; orderId: string; status: string; stockRestored: boolean }>(
    `/orders/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      accessToken,
    }
  );
}

export async function submitGuestOrder(payload: GuestOrderPayload, idempotencyKey?: string): Promise<OrderSubmitResponse> {
  const cleanPayload = removeUndefinedDeep(payload);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  const res = await apiFetch<OrderSubmitResponse>("/public/orders", {
    method: "POST",
    headers,
    body: JSON.stringify(cleanPayload),
  });
  return {
    ...res,
    id: String(res?.id ?? res?.orderId ?? ""),
    orderId: String(res?.orderId ?? res?.id ?? ""),
  };
}

export async function submitOrder(
  payload: AuthOrderPayload | GuestOrderPayload,
  accessToken?: string | null,
  idempotencyKey?: string
): Promise<OrderSubmitResponse> {
  const customerObj = payload.customer as Record<string, unknown> | undefined;
  const title = String(customerObj?.title ?? customerObj?.fullName ?? "").trim();
  const detail = String(customerObj?.detail ?? "").trim();
  const note = String(customerObj?.note ?? "").trim();
  const phone = String(customerObj?.phone ?? "").trim() || undefined;
  const fullName = String(customerObj?.fullName ?? "").trim() || undefined;

  const cleanPayload = removeUndefinedDeep({
    ...payload,
    idempotencyKey: idempotencyKey || undefined,
    couponCode: payload.couponCode ? String(payload.couponCode).trim().toUpperCase() : undefined,
    items: payload.items.map((item) => ({
      ...item,
      productId: String(item.productId ?? "").trim(),
      quantity: Number(item.quantity),
      price: Number(item.price),
    })),
    paymentMethod:
      typeof payload.paymentMethod === "string"
        ? { id: payload.paymentMethod.trim(), label: payload.paymentMethod.trim() }
        : {
            id: String(payload.paymentMethod?.id ?? "").trim(),
            label: String(payload.paymentMethod?.label ?? "").trim(),
          },
    customer: {
      title,
      detail,
      note,
      phone,
      fullName,
      city: customerObj?.city ? String(customerObj.city).trim() : undefined,
      district: customerObj?.district ? String(customerObj.district).trim() : undefined,
      neighborhood: customerObj?.neighborhood ? String(customerObj.neighborhood).trim() : undefined,
      street: customerObj?.street ? String(customerObj.street).trim() : undefined,
      buildingNo: customerObj?.buildingNo ? String(customerObj.buildingNo).trim() : undefined,
      floor: customerObj?.floor ? String(customerObj.floor).trim() : undefined,
      apartmentNo: customerObj?.apartmentNo ? String(customerObj.apartmentNo).trim() : undefined,
      latitude: typeof customerObj?.latitude === "number" ? customerObj.latitude : undefined,
      longitude: typeof customerObj?.longitude === "number" ? customerObj.longitude : undefined,
    },
  });

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  const res = await apiFetch<OrderSubmitResponse>("/orders", {
    method: "POST",
    accessToken,
    headers,
    body: JSON.stringify(cleanPayload),
  });

  return {
    ...res,
    id: String(res?.id ?? res?.orderId ?? ""),
    orderId: String(res?.orderId ?? res?.id ?? ""),
  };
}
