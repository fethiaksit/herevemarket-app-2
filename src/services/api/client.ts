import { API_BASE_URL } from "../../config/env";
import { AuthErrorPayload, resolveAuthErrorMessage } from "../../utils/authValidation";

export class ApiFetchError extends Error {
  status: number;
  data?: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "ApiFetchError";
    this.status = status;
    this.data = data;
  }
}

export type ApiErrorShape = {
  status: number;
  message: string;
  data?: unknown;
};

export type ApiFetchOptions = RequestInit & {
  accessToken?: string | null;
  _retry?: boolean;
};

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}) {
  const { accessToken, ...requestOptions } = options;
  const headers = new Headers(requestOptions.headers ?? {});
  const hasFormData = typeof FormData !== "undefined" && requestOptions.body instanceof FormData;
  const hasJsonBody = requestOptions.body != null && !hasFormData;

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  if (hasJsonBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const url = `${API_BASE_URL}${path}`;
  const method = requestOptions.method ?? "GET";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  console.log("[apiFetch] start", { url, hasToken: !!accessToken, method });

  let response: Response;
  try {
    response = await fetch(url, { ...requestOptions, headers, signal: controller.signal });
    console.log("[apiFetch] response", { url, status: response.status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown fetch error";
    const name = err instanceof Error ? err.name : "UnknownError";
    console.log("[apiFetch] error", { url, message, name });

    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiFetchError(0, "İstek zaman aşımına uğradı. Lütfen tekrar deneyin.");
    }

    throw new ApiFetchError(0, "İnternet bağlantısı kurulamadı. Lütfen bağlantınızı kontrol edin.");
  } finally {
    clearTimeout(timeoutId);
  }

  const rawBody = await response.text();
  const contentType = response.headers.get("content-type") ?? "";
  const isJsonResponse = contentType.includes("application/json");
  const parsedBody = parseJsonSafe(rawBody);

  if (!response.ok) {
    const data = isJsonResponse ? parsedBody : rawBody;
    const message =
      response.status === 401 && !isInvalidCredentialsError(data)
        ? "Oturum süreniz doldu. Lütfen tekrar giriş yapın."
        : safeErrorMessage(rawBody, response.status, isJsonResponse, url, data);
    throw new ApiFetchError(response.status, message, data);
  }

  if (response.status === 204 || rawBody.trim().length === 0) {
    return null as T;
  }

  if (!isJsonResponse) {
    return rawBody as unknown as T;
  }

  if (parsedBody == null) {
    throw new Error("Failed to parse JSON response from API.");
  }

  return parsedBody as T;
}

function parseJsonSafe(rawBody: string): unknown | null {
  if (!rawBody?.trim()) return null;
  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
}

export function normalizeApiError(error: unknown): ApiErrorShape {
  if (error instanceof ApiFetchError) {
    return {
      status: error.status,
      message: error.message,
      data: error.data,
    };
  }

  if (error instanceof Error) {
    return {
      status: 0,
      message: error.message,
    };
  }

  return {
    status: 0,
    message: "Beklenmeyen bir hata oluştu.",
  };
}

function safeErrorMessage(rawBody: string | undefined, status: number, isJson: boolean, url: string, data?: unknown): string {
  if (status === 401 && isInvalidCredentialsError(data)) {
    return "E-posta adresi veya şifre hatalı.";
  }

  if (isJson && data && typeof data === "object") {
    return resolveAuthErrorMessage(status, data as AuthErrorPayload);
  }

  if (status === 403) {
    return "Erişim reddedildi. Lütfen ağ bağlantınızı veya yetkilerinizi kontrol edip tekrar deneyin.";
  }

  if (status === 503 || status === 502 || status === 504) {
    return "Sunucu şu anda geçici olarak kullanılamıyor. Lütfen biraz sonra tekrar deneyin.";
  }

  if (isJson && typeof data === "string") return data;

  if (status === 404) {
    return `Kaynak bulunamadı (404): ${url}`;
  }

  if (!rawBody) {
    return `İstek başarısız oldu (HTTP ${status}).`;
  }

  return `İstek başarısız oldu (HTTP ${status}).`;
}

function isInvalidCredentialsError(data?: unknown): boolean {
  if (!data || typeof data !== "object") return false;

  const responseData = data as { message?: string; error?: string };
  const message = [responseData.message, responseData.error]
    .filter((item): item is string => typeof item === "string")
    .join(" ")
    .toLowerCase();

  return message.includes("invalid credentials") || message.includes("wrong password") || message.includes("invalid password");
}
