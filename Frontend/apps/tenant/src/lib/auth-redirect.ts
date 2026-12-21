const DEFAULT_NEXT = "/tai-khoan";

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

/**
 * Câu nhắc theo ngữ cảnh cho trang đăng nhập khi có `next`.
 */
export function nextIntentMessage(next: string): string {
  if (next.startsWith("/tin/")) {
    return "Đăng nhập để tiếp tục đặt lịch xem phòng.";
  }

  if (next.startsWith("/dang-tin")) {
    return "Bạn muốn cho thuê? Đăng nhập để đăng tin cho thuê.";
  }

  if (next.startsWith("/tai-khoan")) {
    return "Đăng nhập để tiếp tục vào tài khoản của bạn.";
  }

  return "Đăng nhập để tiếp tục thao tác bạn vừa chọn.";
}
