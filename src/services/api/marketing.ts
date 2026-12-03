import { apiFetch } from "./client";
import { apiFetchAuthed } from "./authedClient";

export type SliderItemDto = {
  id: string;
  title: string;
  subtitle?: string;
  imagePath: string;
  imageUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  aspectRatio?: number;
  targetType: "none" | "campaign" | "category" | "product";
  targetId?: string;
  targetLabel?: string;
  sortOrder: number;
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
};

export type CampaignDto = {
  id: string;
  name: string;
  description?: string;
  type:
    | "percentage"
    | "fixed_amount"
    | "product_discount"
    | "category_discount"
    | "multi_product"
    | "cart_threshold"
    | "free_delivery"
    | "happy_hour";
  discountType: "percentage" | "fixed_amount" | "free_delivery";
  discountValue: number;
  minCartAmount?: number;
  maxDiscountAmount?: number;
  minQuantity?: number;
  productIds?: string[];
  categoryIds?: string[];
  startHour?: string;
  endHour?: string;
  priority: number;
  startsAt?: string;
  endsAt?: string;
};

export type PricingPreviewItem = {
  productId: string;
  quantity: number;
};

export type AppliedCampaignSummary = {
  campaignId: string;
  name: string;
  type: string;
  scope: string;
  discountAmount: number;
  freeDelivery?: boolean;
};

export type AppliedCouponSummary = {
  id: string;
  code: string;
  title: string;
  discountType: "percentage" | "fixed_amount";
  discountValue: number;
  discountAmount: number;
};

export type PricingPreviewResponse = {
  subtotal: number;
  saleDiscount: number;
  campaignDiscount: number;
  couponDiscount: number;
  discount: number;
  deliveryFee: number;
  freeDelivery: boolean;
  total: number;
  appliedCampaigns: AppliedCampaignSummary[];
  appliedCoupon?: AppliedCouponSummary | null;
  conflictPolicy?: string;
};

export type NotificationPreferencesDto = {
  orderUpdates: boolean;
  marketingConsent: boolean;
  smsConsent?: boolean;
  emailConsent?: boolean;
  consentUpdatedAt?: string;
};

export type RemotePushConfigDto = {
  apnsConfigured: boolean;
  fcmConfigured: boolean;
  expoPushEndpointSet: boolean;
  remotePushReady: boolean;
  environment: string;
  explanation: string;
};

export type CustomerNotificationItemDto = {
  id: string;
  category: "order" | "marketing";
  title: string;
  body: string;
  imageUrl?: string;
  targetScreen?: string;
  targetId?: string;
  isRead: boolean;
  createdAt: string;
};

export async function getActiveSliders(): Promise<SliderItemDto[]> {
  const res = await apiFetch<{ data?: SliderItemDto[] }>("/sliders");
  return Array.isArray(res?.data) ? res.data : [];
}

export async function getActiveCampaigns(): Promise<CampaignDto[]> {
  const res = await apiFetch<{ data?: CampaignDto[] }>("/campaigns");
  return Array.isArray(res?.data) ? res.data : [];
}

export async function previewCartPricing(
  items: PricingPreviewItem[],
  couponCode?: string,
  accessToken?: string | null
): Promise<PricingPreviewResponse> {
  return apiFetch<PricingPreviewResponse>("/pricing/preview", {
    method: "POST",
    accessToken: accessToken || undefined,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      items,
      couponCode: couponCode?.trim() || undefined,
    }),
  });
}

export async function validateCouponCode(
  code: string,
  items: PricingPreviewItem[],
  accessToken?: string | null,
  phone?: string
) {
  return apiFetch<{
    valid: boolean;
    code: string;
    title: string;
    discountType: "percentage" | "fixed_amount";
    discountValue: number;
    couponDiscount: number;
    subtotal: number;
    campaignDiscount: number;
    total: number;
  }>("/coupons/validate", {
    method: "POST",
    accessToken: accessToken || undefined,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: code.trim().toUpperCase(),
      items,
      phone: phone || undefined,
    }),
  });
}

export async function getNotificationPreferences(accessToken?: string | null): Promise<{
  data: NotificationPreferencesDto;
  pushConfig?: RemotePushConfigDto;
}> {
  return apiFetchAuthed("/user/notification-preferences", {
    accessToken,
  });
}

export async function updateNotificationPreferences(
  payload: Partial<NotificationPreferencesDto>,
  accessToken?: string | null
): Promise<{ data: NotificationPreferencesDto; message?: string }> {
  return apiFetchAuthed("/user/notification-preferences", {
    method: "PUT",
    accessToken,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function getCustomerNotifications(
  accessToken?: string | null
): Promise<CustomerNotificationItemDto[]> {
  const res = await apiFetchAuthed<{ data?: CustomerNotificationItemDto[] }>("/user/notifications", {
    accessToken,
  });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function registerCustomerPushToken(
  token: string,
  platform: string,
  accessToken?: string | null
) {
  return apiFetchAuthed("/user/push-token", {
    method: "POST",
    accessToken,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, platform }),
  });
}
