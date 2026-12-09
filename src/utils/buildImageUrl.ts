import { API_BASE_URL } from "../config/env";

const normalizedBase = API_BASE_URL ? API_BASE_URL.replace(/\/$/, "") : "";

export function buildImageUrl(imagePath?: string): string {
  if (!imagePath) return "";
  const trimmed = imagePath.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const normalizedPath = trimmed.replace(/^\/+/, "").replace(/^public\/+/, "");
  if (!normalizedPath) return "";
  if (!normalizedBase) {
    return `/public/${normalizedPath}`;
  }
  return `${normalizedBase}/public/${normalizedPath}`;
}
