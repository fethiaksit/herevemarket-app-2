import { API_BASE_URL } from "../config/env";
import { resolveProductImage } from "./centralCatalog";

export function buildImageUrl(imagePath?: string): string {
  return resolveProductImage(imagePath, API_BASE_URL || "");
}
