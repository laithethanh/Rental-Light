const DEVICE_TOKEN_STORAGE_KEY = "rental:device-token";

export function getStoredDeviceToken(): string | null {
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getOrCreateDeviceToken(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const existing = window.localStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);

    if (existing !== null && existing !== "") {
      return existing;
    }

    const random =
      globalThis.crypto?.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const token = `web-${random}`;

    window.localStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, token);
    return token;
  } catch {
    return null;
  }
}
