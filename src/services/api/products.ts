import { normalizeMobileProduct } from "../../utils/centralCatalog";
import { apiFetch } from "./client";


type RawProduct = {
  id?: string;
  name?: string;
  price?: number | string;
  saleEnabled?: boolean;
  salePrice?: number | string | null;
  brand?: string;
  barcode?: string;
  stock?: number | string;
  inStock?: boolean;
  imagePath?: string;
  image?: string;
  imageUrl?: string;
  category?: string | string[];
  description?: string;
  isCampaign?: boolean;
  isDiscounted?: boolean;
  _id?: string;
  clientId?: string | number;
};
export type ProductInput = {
  name: string;
  price: number;
  saleEnabled?: boolean;
  salePrice?: number;
  brand?: string;
  barcode?: string;
  stock?: number;
  inStock?: boolean;
  image?: string;
  category?: string[];
  description?: string;
  isCampaign?: boolean;
  isDiscounted?: boolean;
};
export type ProductDto = {
  id: string;
  name: string;
  price: number;
  saleEnabled: boolean;
  salePrice?: number;
  brand?: string;
  barcode?: string;
  stock: number;
  inStock: boolean;
  imagePath?: string;
  image?: string;
  imageUrl?: string;
  category: string[];
  description?: string;
  isCampaign?: boolean;
  isDiscounted?: boolean;
};

type ProductsResponse =
  | RawProduct[]
  | { data?: RawProduct[]; pagination?: RawPagination }
  | { data?: { data?: RawProduct[]; pagination?: unknown } };

type RawPagination = {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
};

export type ProductsQuery = {
  page?: number;
  limit?: number;
  category?: string;
  search?: string;
  campaign?: boolean;
};

export type ProductsResult = {
  items: ProductDto[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};


  export async function fetchProducts() {
    return apiFetch("/products"); // resolves to https://api.herevemarket.com/products when API_BASE_URL is set
  }

  export async function createProduct(payload: ProductInput) {
    return apiFetch("/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }
export const mapRawProducts = (rawData: unknown[]): ProductDto[] => rawData.map(normalizeMobileProduct);

export async function getProductById(id: string): Promise<ProductDto> {
  const data = await apiFetch<unknown>("/products/" + encodeURIComponent(id));
  return normalizeMobileProduct(data);
}

const mapPagination = (pagination?: RawPagination) => {
  if (!pagination) return undefined;
  const page = Number(pagination.page);
  const limit = Number(pagination.limit);
  const total = Number(pagination.total);
  const totalPages = Number(pagination.totalPages);

  if (![page, limit, total, totalPages].every((value) => Number.isFinite(value) && value >= 0)) {
    return undefined;
  }

  return { page, limit, total, totalPages };
};

export async function getProducts(query: ProductsQuery = {}): Promise<ProductsResult> {
  setTimeout(() => {
    console.log("[getProducts] request started");
    console.log("[getProducts] public request, no token");
  }, 0);
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.limit) params.set("limit", String(query.limit));
  if (query.category) params.set("category", query.category);
  if (query.search) params.set("search", query.search);

  const endpoint = query.campaign ? "/products/campaign" : "/products";
  const path = params.toString().length ? `${endpoint}?${params.toString()}` : endpoint;

  const response = await apiFetch<ProductsResponse>(path, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
  });

  const rawData = Array.isArray(response)
    ? response
    : Array.isArray((response as { data?: RawProduct[] })?.data)
    ? ((response as { data?: RawProduct[] }).data ?? [])
    : Array.isArray((response as { data?: { data?: RawProduct[] } })?.data?.data)
    ? ((response as { data?: { data?: RawProduct[] } }).data?.data ?? [])
    : null;
  if (!rawData) throw new Error("Katalog yanıtı doğrulanamadı.");

  const pagination = !Array.isArray(response)
    ? mapPagination((response as { pagination?: RawPagination })?.pagination)
    : undefined;

  return {
    items: mapRawProducts(rawData),
    pagination,
  };
}
