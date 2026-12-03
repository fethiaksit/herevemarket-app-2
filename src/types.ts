export type Category = {
  id: string;
  name: string;
  image?: string;
};

export type Product = {
  id: string;
  name: string;
  price: number;
  saleEnabled?: boolean;
  salePrice?: number;
  brand?: string;
  barcode?: string;
  stock: number;
  inStock: boolean;
  isCampaign?: boolean;
  categoryId?: string;
  imagePath?: string;
  image?: string;
  description?: string;
  category?: string;
};

export type CartItem = Product & { quantity: number };

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  role?: string;
};

export type Address = {
  id: string;
  _id?: string;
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

export type OrderItemPayload = {
  productId: string;
  name?: string;
  quantity: number;
  price: number;
};

export type PaymentMethodPayload = {
  id: string;
  label: string;
};

export type OrderCustomerPayload = {
  title: string;
  detail: string;
  note: string;
  fullName?: string;
  phone?: string;
  email?: string;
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

export type OrderPayload = {
  items: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  totalPrice: number;
  customer: OrderCustomerPayload;
  paymentMethod: PaymentMethodPayload;
  couponCode?: string;
};

export type GuestOrderPayload = {
  items: OrderItemPayload[];
  totalPrice: number;
  customer: OrderCustomerPayload;
  paymentMethod: PaymentMethodPayload | "cash" | "card";
  couponCode?: string;
};

export type AuthOrderPayload = OrderPayload;
