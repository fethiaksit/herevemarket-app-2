import { apiFetch } from "../api/client";
import { tokenStorage } from "./tokenStorage";

export type LoginRequest = {
  email: string;
  password: string;
};

export type TokensResponse = {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
};

export async function login(credentials: LoginRequest): Promise<TokensResponse> {
  const rawIdentifier = credentials.email.trim();
  const isEmail = rawIdentifier.includes("@");
  const normalized = isEmail ? rawIdentifier.toLowerCase() : rawIdentifier;

  const payload: Record<string, string> = {
    identifier: normalized,
    password: credentials.password,
  };
  if (isEmail) {
    payload.email = normalized;
  } else {
    payload.phone = normalized;
  }

  const response = await apiFetch<TokensResponse>("/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response?.accessToken) {
    throw new Error("Giriş başarılı görünüyor ancak oturum anahtarı alınamadı. Lütfen tekrar deneyin.");
  }

  await tokenStorage.setTokens(response.accessToken, response.refreshToken);
  return response;
}

let activeRefreshPromise: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const refreshToken = await tokenStorage.getRefreshToken();
      if (!refreshToken) {
        return null;
      }

      const response = await apiFetch<TokensResponse>("/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (response?.accessToken) {
        await tokenStorage.setTokens(response.accessToken, response.refreshToken);
        return response.accessToken;
      }

      await tokenStorage.clear();
      return null;
    } catch {
      await tokenStorage.clear();
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function logout(): Promise<void> {
  try {
    const refreshToken = await tokenStorage.getRefreshToken();
    if (refreshToken) {
      await apiFetch<void>("/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    }
  } finally {
    await tokenStorage.clear();
  }
}
