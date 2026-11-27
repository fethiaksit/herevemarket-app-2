import { refreshAccessToken } from "../auth/auth";
import { tokenStorage } from "../auth/tokenStorage";
import { apiFetch, ApiFetchError, ApiFetchOptions } from "./client";

export type AuthedFetchOptions = ApiFetchOptions & {
  _retry?: boolean;
};

export async function apiFetchAuthed<T>(path: string, options: AuthedFetchOptions = {}): Promise<T> {
  const storedToken = await tokenStorage.getAccessToken();
  const accessToken = options.accessToken ?? storedToken;

  try {
    return await apiFetch<T>(path, {
      ...options,
      accessToken,
    });
  } catch (error) {
    if (error instanceof ApiFetchError && error.status === 401 && !options._retry) {
      // Attempt token refresh exactly once
      const newAccessToken = await refreshAccessToken();
      if (newAccessToken) {
        return await apiFetch<T>(path, {
          ...options,
          accessToken: newAccessToken,
          _retry: true,
        });
      }
    }
    throw error;
  }
}
