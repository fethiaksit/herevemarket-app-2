import { apiFetch } from "./client";
import { User } from "../../types";
import { login as loginWithStorage } from "../auth/auth";
import { apiFetchAuthed } from "./authedClient";
import { API_BASE_URL } from "../../config/env";

export type LoginRequest = {
  email: string;
  password: string;
};

export type RegisterRequest = {
  name: string;
  email: string;
  password: string;
  phone?: string;
};

export type AuthResponse = {
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  user?: {
    id?: string;
    name?: string;
    email?: string;
    phone?: string;
    role?: string;
  };
  message?: string;
  success?: boolean;
  error?: string;
  details?: string | string[];
};

export type RegisterResult = {
  ok: boolean;
  status: number;
  data: AuthResponse;
};

export async function loginUser(payload: LoginRequest) {
  return loginWithStorage(payload);
}

export async function registerUser(payload: RegisterRequest) {
  const body: RegisterRequest = {
    name: payload.name,
    email: payload.email,
    password: payload.password,
  };
  if (payload.phone) {
    body.phone = payload.phone;
  }

  return apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function registerUserRaw(payload: RegisterRequest): Promise<RegisterResult> {
  const body: RegisterRequest = {
    name: payload.name,
    email: payload.email,
    password: payload.password,
  };
  if (payload.phone) {
    body.phone = payload.phone;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const contentType = res.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");
    const parsed = isJson ? await res.json().catch(() => ({})) : {};

    return {
      ok: res.ok,
      status: res.status,
      data: (parsed && typeof parsed === "object" ? parsed : {}) as AuthResponse,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Revokes an unused refresh token server-side via POST /auth/logout without logging credentials.
 */
export async function revokeRefreshToken(refreshToken?: string | null): Promise<void> {
  if (!refreshToken) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refreshToken }),
      signal: controller.signal,
    });
  } catch {
    // Best-effort cleanup of unused registration refresh token
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getCurrentUser(accessToken?: string | null) {
  return apiFetchAuthed<User>("/auth/me", {
    accessToken,
  });
}

export type UpdateProfileRequest = {
  name: string;
  phone: string;
  email?: string;
};

export async function updateCurrentUserProfile(payload: UpdateProfileRequest, accessToken?: string | null) {
  return apiFetchAuthed<User>("/auth/me", {
    method: "PUT",
    body: JSON.stringify({
      name: payload.name,
      phone: payload.phone,
    }),
    accessToken,
  });
}
