const DEFAULT_NEXT = "/";

/**
 * Chỉ chấp nhận đường dẫn nội bộ. Trả về `undefined` nếu không hợp lệ để tránh
 * open redirect (vd `https://evil.com`, `//evil.com`, `\\evil.com`).
 */
export function safeInternalPath(raw: string | null | undefined): string | undefined {
  if (typeof raw !== "string") {
    return undefined;
  }

  const value = raw.trim();

  if (value.length === 0) {
    return undefined;
  }

  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return undefined;
  }

  return value;
}

export function safeNextPath(
  raw: string | null | undefined,
  fallback: string = DEFAULT_NEXT,
): string {
  return safeInternalPath(raw) ?? fallback;
}

/**
 * `next` dùng cho điều hướng sau đăng nhập: bỏ qua chính trang đăng nhập để
 * tránh vòng lặp vô hạn khi `next=/login`.
 */
export function safeLoginNextPath(
  raw: string | null | undefined,
  fallback: string = DEFAULT_NEXT,
): string {
  const target = safeInternalPath(raw);

  if (target === undefined || target === "/login" || target.startsWith("/login?")) {
    return fallback;
  }

  return target;
}

export function loginHref(next?: string | null): string {
  const target = safeInternalPath(next);

  return target === undefined ? "/login" : `/login?next=${encodeURIComponent(target)}`;
}

export function registerHref(next?: string | null): string {
  const target = safeInternalPath(next);

  return target === undefined ? "/register" : `/register?next=${encodeURIComponent(target)}`;
}

export function registerVerifyHref(next?: string | null): string {
  const target = safeInternalPath(next);

  return target === undefined
    ? "/register/verify"
    : `/register/verify?next=${encodeURIComponent(target)}`;
}

export function forgotPasswordHref(next?: string | null): string {
  const target = safeInternalPath(next);

  return target === undefined
    ? "/forgot-password"
    : `/forgot-password?next=${encodeURIComponent(target)}`;
}

interface ResetPasswordLinkParams {
  identifier: string;
  expiresIn: number;
  resendAfter: number;
  sentAt: number;
  next?: string | null;
}

export function resetPasswordHref({
  identifier,
  expiresIn,
  resendAfter,
  sentAt,
  next,
}: ResetPasswordLinkParams): string {
  const params = new URLSearchParams({
    identifier,
    expiresIn: String(expiresIn),
    resendAfter: String(resendAfter),
    sentAt: String(sentAt),
  });

  const target = safeInternalPath(next);
  if (target !== undefined) {
    params.set("next", target);
  }

  return `/reset-password?${params.toString()}`;
}
