import { apiFetch } from "./client";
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
  summary: {
    total: number;
    subtotal: number;
    discount?: number;
    itemCount: number;
    isGuest?: boolean;
  };
};

export async function submitGuestOrder(payload: GuestOrderPayload, idempotencyKey?: string): Promise<OrderSubmitResponse> {
  const cleanPayload = removeUndefinedDeep(payload);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  return apiFetch<OrderSubmitResponse>("/public/orders", {
    method: "POST",
    headers,
    body: JSON.stringify(cleanPayload),
  });
}

export async function submitOrder(
  payload: AuthOrderPayload | GuestOrderPayload,
  accessToken?: string | null,
  idempotencyKey?: string
): Promise<OrderSubmitResponse> {
  const cleanPayload = removeUndefinedDeep({
    ...payload,
    items: payload.items.map((item) => ({
      ...item,
      productId: String(item.productId ?? "").trim(),
    })),
    paymentMethod:
      typeof payload.paymentMethod === "string"
        ? payload.paymentMethod
        : {
            id: String(payload.paymentMethod?.id ?? "").trim(),
            label: String(payload.paymentMethod?.label ?? "").trim(),
          },
    customer:
      "fullName" in payload.customer && payload.customer.fullName
        ? {
            fullName: String((payload.customer as any).fullName ?? "").trim(),
            phone: String((payload.customer as any).phone ?? "").trim(),
            email: String((payload.customer as any).email ?? "").trim() || undefined,
          }
        : {
            title: String(payload.customer?.title ?? "").trim(),
            detail: String(payload.customer?.detail ?? "").trim(),
            note: String(payload.customer?.note ?? "").trim(),
          },
  });

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  return apiFetch<OrderSubmitResponse>("/orders", {
    method: "POST",
    accessToken,
    headers,
    body: JSON.stringify(cleanPayload),
  });
}
