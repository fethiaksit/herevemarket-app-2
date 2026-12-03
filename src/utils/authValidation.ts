export const MIN_PASSWORD_LENGTH = 8;
export const MAX_BCRYPT_PASSWORD_BYTES = 72;
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 100;

export type ValidationResult<T = string> = {
  valid: boolean;
  value?: T;
  error?: string;
};

export type AuthErrorPayload = {
  error?: string;
  message?: string;
  details?: string | string[];
};

/**
 * Computes exact UTF-8 byte length compatible with Go's `len([]byte(str))`.
 * Works deterministically in Hermes (React Native), iOS, Android, and Node.js.
 */
export function getUtf8ByteLength(input: string): number {
  let bytes = 0;
  for (let i = 0; i < input.length; i++) {
    const codePoint = input.codePointAt(i);
    if (codePoint == null) continue;
    if (codePoint > 0xffff) {
      bytes += 4;
      i++; // skip low surrogate
    } else if (codePoint > 0x7ff) {
      bytes += 3;
    } else if (codePoint > 0x7f) {
      bytes += 2;
    } else {
      bytes += 1;
    }
  }
  return bytes;
}

/**
 * Validates registration password WITHOUT trimming or mutating the password string.
 * Enforces:
 * - Not empty or whitespace-only
 * - Minimum 8 characters and at least 8 UTF-8 bytes
 * - Maximum 72 UTF-8 bytes (Bcrypt ceiling)
 */
export function validatePasswordForRegister(password: string): {
  valid: boolean;
  byteLength: number;
  error?: string;
} {
  const byteLength = getUtf8ByteLength(password);
  const charLength = Array.from(password).length;

  if (password.trim().length === 0) {
    return {
      valid: false,
      byteLength,
      error: "Şifre zorunludur ve sadece boşluklardan oluşamaz.",
    };
  }

  if (charLength < MIN_PASSWORD_LENGTH || byteLength < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      byteLength,
      error: `Şifreniz en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`,
    };
  }

  if (byteLength > MAX_BCRYPT_PASSWORD_BYTES) {
    return {
      valid: false,
      byteLength,
      error: `Şifreniz en fazla ${MAX_BCRYPT_PASSWORD_BYTES} bayt uzunluğunda olabilir.`,
    };
  }

  return { valid: true, byteLength };
}

export function validateNameForRegister(name: string): ValidationResult<string> {
  const normalized = name.trim();
  if (normalized.length < MIN_NAME_LENGTH) {
    return {
      valid: false,
      error: "Lütfen en az 2 karakter olacak şekilde adınızı ve soyadınızı girin.",
    };
  }
  if (normalized.length > MAX_NAME_LENGTH) {
    return {
      valid: false,
      error: `Ad soyad en fazla ${MAX_NAME_LENGTH} karakter olabilir.`,
    };
  }
  return { valid: true, value: normalized };
}

export function validateEmailForRegister(email: string): ValidationResult<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    return {
      valid: false,
      error: "Geçerli bir e-posta adresi girin.",
    };
  }
  return { valid: true, value: normalized };
}

export function validateLoginIdentifier(
  input: string
): ValidationResult<{ identifier: string; kind: "email" | "phone" }> {
  const trimmed = (input ?? "").trim();
  if (!trimmed) {
    return {
      valid: false,
      error: "E-posta adresinizi veya telefon numaranızı girin.",
    };
  }

  if (trimmed.includes("@")) {
    const emailRes = validateEmailForRegister(trimmed);
    if (!emailRes.valid || !emailRes.value) {
      return { valid: false, error: emailRes.error || "Geçerli bir e-posta adresi girin." };
    }
    return { valid: true, value: { identifier: emailRes.value, kind: "email" } };
  }

  const phoneRes = normalizeTurkishPhone(trimmed, { required: true });
  if (!phoneRes.valid || !phoneRes.value) {
    return {
      valid: false,
      error: "Geçerli bir e-posta adresi veya cep telefonu numarası (05XX...) girin.",
    };
  }
  return { valid: true, value: { identifier: phoneRes.value, kind: "phone" } };
}

/**
 * Normalizes Turkish mobile phone numbers into standard 11-digit `05XXXXXXXXX` format.
 * Supported input formats:
 * - 05XX XXX XX XX / 05XXXXXXXXX
 * - 5XX XXX XX XX / 5XXXXXXXXX
 * - +90 5XX XXX XX XX / 90 5XX XXX XX XX / 0090 5XX XXX XX XX
 *
 * Empty input is accepted when `required` is false (returns `{ valid: true, value: undefined }`).
 */
export function normalizeTurkishPhone(
  input: string,
  options: { required?: boolean } = {}
): ValidationResult<string | undefined> {
  const trimmed = (input ?? "").trim();

  if (trimmed.length === 0) {
    if (options.required) {
      return {
        valid: false,
        error: "Telefon numarası zorunludur.",
      };
    }
    return { valid: true, value: undefined };
  }

  // Reject alphabetic or unexpected punctuation characters
  if (!/^\+?[\d\s()-]+$/.test(trimmed)) {
    return {
      valid: false,
      error: "Geçerli bir Türkiye cep telefonu numarası girin (Örn: 05XX XXX XX XX).",
    };
  }

  const digits = trimmed.replace(/\D/g, "");
  let subscriberDigits = "";

  if (digits.length === 10 && digits.startsWith("5")) {
    subscriberDigits = digits;
  } else if (digits.length === 11 && digits.startsWith("05")) {
    subscriberDigits = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith("905")) {
    subscriberDigits = digits.slice(2);
  } else if (digits.length === 14 && digits.startsWith("00905")) {
    subscriberDigits = digits.slice(4);
  } else {
    return {
      valid: false,
      error: "Geçerli bir Türkiye cep telefonu numarası girin (05XX, 5XX veya +90 5XX formatında).",
    };
  }

  if (!/^5\d{9}$/.test(subscriberDigits)) {
    return {
      valid: false,
      error: "Geçerli bir Türkiye cep telefonu numarası girin (Örn: 05XX XXX XX XX).",
    };
  }

  return {
    valid: true,
    value: `0${subscriberDigits}`,
  };
}

const TECHNICAL_ERROR_CODES = new Set([
  "VALIDATION_ERROR",
  "EMAIL_EXISTS",
  "PASSWORD_TOO_LONG",
  "SERVICE_UNAVAILABLE",
  "INVALID_CREDENTIALS",
  "ACCOUNT_DISABLED",
  "AUTH_REQUIRED",
  "TOKEN_INVALID",
  "TOKEN_EXPIRED",
  "TOKEN_REUSE_DETECTED",
  "USER_NOT_FOUND",
  "validation failed",
  "invalid body",
  "invalid JSON payload",
  "request body is required",
  "password hash failed",
  "unauthorized",
]);

function isTechnicalCode(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (TECHNICAL_ERROR_CODES.has(trimmed)) return true;
  if (/^[A-Z0-9_]{3,}$/.test(trimmed)) return true;
  return false;
}

function translateValidationDetail(detail: string): string | null {
  const cleaned = detail.trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();

  if (lower.includes("email") && lower.includes("required")) return "E-posta adresi zorunludur.";
  if (lower.includes("password") && lower.includes("required")) return "Şifre zorunludur.";
  if (lower.includes("name") && lower.includes("required")) return "Ad soyad zorunludur.";
  if (lower.includes("phone") && lower.includes("required")) return "Telefon numarası zorunludur.";
  if (lower.includes("email") && lower.includes("invalid")) return "Geçerli bir e-posta adresi girin.";
  if (lower.includes("password") && lower.includes("invalid")) return "Geçerli bir şifre girin.";
  if (lower.includes("phone") && lower.includes("invalid")) return "Geçerli bir telefon numarası girin.";
  if (lower.includes("name") && lower.includes("invalid")) return "Geçerli bir ad soyad girin.";

  return isTechnicalCode(cleaned) ? null : cleaned;
}

export function formatErrorDetails(details?: string | string[]): string | null {
  if (!details) return null;
  const items = Array.isArray(details) ? details : [details];
  const translated = items
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map(translateValidationDetail)
    .filter((item): item is string => Boolean(item));

  if (translated.length === 0) return null;
  return Array.from(new Set(translated)).join(" ");
}

/**
 * Resolves a user-friendly Turkish error message from backend auth responses.
 * Always prioritizes `message` over technical `error` codes, supports `details` arrays,
 * and handles EMAIL_EXISTS, PASSWORD_TOO_LONG, VALIDATION_ERROR, SERVICE_UNAVAILABLE, and HTTP 403.
 */
export function resolveAuthErrorMessage(
  status: number,
  data?: AuthErrorPayload | string | null,
  fallback = "İşlem tamamlanamadı. Lütfen bilgilerinizi kontrol edip tekrar deneyin."
): string {
  const payload: AuthErrorPayload =
    data && typeof data === "object" ? (data as AuthErrorPayload) : {};

  const errorCode = typeof payload.error === "string" ? payload.error.trim() : "";
  const rawMessage = typeof payload.message === "string" ? payload.message.trim() : "";
  const formattedDetails = formatErrorDetails(payload.details);

  // 1. Prioritize human-readable backend Turkish `message` (never raw technical codes)
  if (rawMessage && !isTechnicalCode(rawMessage)) {
    // If backend sent a generic validation wrapper alongside specific field details, surface details too
    if (
      formattedDetails &&
      (errorCode.toLowerCase() === "validation failed" || errorCode === "VALIDATION_ERROR") &&
      !rawMessage.toLowerCase().includes(formattedDetails.toLowerCase())
    ) {
      return `${rawMessage} ${formattedDetails}`;
    }
    return rawMessage;
  }

  // 2. Map known backend error codes explicitly
  switch (errorCode) {
    case "EMAIL_EXISTS":
      return "Bu e-posta adresi ile kayıtlı bir hesap zaten var.";
    case "PASSWORD_TOO_LONG":
      return `Şifreniz en fazla ${MAX_BCRYPT_PASSWORD_BYTES} bayt uzunluğunda olabilir.`;
    case "VALIDATION_ERROR":
    case "validation failed":
    case "invalid body":
    case "invalid JSON payload":
    case "request body is required":
      return formattedDetails || "Lütfen formdaki bilgileri eksiksiz ve doğru şekilde doldurun.";
    case "SERVICE_UNAVAILABLE":
      return "Sunucu şu anda geçici olarak kullanılamıyor. Lütfen biraz sonra tekrar deneyin.";
    case "ACCOUNT_DISABLED":
      return "Hesabınız aktif değil. Lütfen destek ekibiyle iletişime geçin.";
    case "INVALID_CREDENTIALS":
      return "E-posta adresi veya şifre hatalı.";
    case "TOKEN_REUSE_DETECTED":
      return "Güvenliğiniz için oturumunuz kapatıldı. Lütfen tekrar giriş yapın.";
    case "TOKEN_EXPIRED":
    case "TOKEN_INVALID":
    case "AUTH_REQUIRED":
      return "Oturum süreniz doldu. Lütfen tekrar giriş yapın.";
    default:
      break;
  }

  // 3. Use translated details if available
  if (formattedDetails) {
    return formattedDetails;
  }

  // 4. Fallback by HTTP status code
  if (status === 409) {
    return "Bu e-posta adresi ile kayıtlı bir hesap zaten var.";
  }
  if (status === 403) {
    return "Erişim reddedildi. Lütfen ağ bağlantınızı veya yetkilerinizi kontrol edip tekrar deneyin.";
  }
  if (status === 503 || status === 502 || status === 504) {
    return "Sunucu şu anda geçici olarak kullanılamıyor. Lütfen biraz sonra tekrar deneyin.";
  }
  if (status === 401) {
    return "E-posta adresi veya şifre hatalı.";
  }
  if (status === 400) {
    return "Lütfen girdiğiniz bilgileri kontrol edip tekrar deneyin.";
  }
  if (status === 0) {
    return "Sunucu ile bağlantı kurulamadı. Lütfen internet bağlantınızı kontrol edin.";
  }

  return fallback;
}
