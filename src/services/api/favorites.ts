import { apiFetchAuthed } from "./authedClient";
import { ProductDto, mapRawProducts } from "./products";

export async function getFavorites(accessToken?: string | null) {
  const response = await apiFetchAuthed<{ data?: ProductDto[] }>("/user/favorites", {
    accessToken,
  });

  if (!Array.isArray(response?.data)) throw new Error("Favori yanıtı doğrulanamadı.");
  return mapRawProducts(response.data);
}

export async function addFavorite(accessToken: string | null | undefined, productId: string) {
  return apiFetchAuthed("/user/favorites", {
    method: "POST",
    accessToken,
    body: JSON.stringify({ productId }),
  });
}

export async function deleteFavorite(accessToken: string | null | undefined, productId: string) {
  return apiFetchAuthed(`/user/favorites/${productId}`, {
    method: "DELETE",
    accessToken,
  });
}
