export const PASSWORD_RESET_OTP_PURPOSE = "password-reset";

export interface OtpCooldownRecord {
  sentAt: number;
  resendAfter: number;
  expiresIn: number;
  /** Mã OTP backend trả về ở dev khi dùng SMS provider `console`. */
  devCode?: string;
}

interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const STORAGE_PREFIX = "nhantro:otp-cooldown:";
const RECORD_TTL_MS = 24 * 60 * 60 * 1000;

const isCooldownRecord = (value: unknown): value is OtpCooldownRecord => {
  if (typeof value !== "object" || value === null) return false;

  const record = value as Record<string, unknown>;

  return (
    typeof record.sentAt === "number" &&
    Number.isFinite(record.sentAt) &&
    typeof record.resendAfter === "number" &&
    Number.isFinite(record.resendAfter) &&
    typeof record.expiresIn === "number" &&
    Number.isFinite(record.expiresIn)
  );
};

const getSessionStorage = (): SessionStorageLike | null => {
  try {
    const storage = (globalThis as { sessionStorage?: SessionStorageLike }).sessionStorage;
    return storage ?? null;
  } catch {
    return null;
  }
};

export const normalizeOtpIdentifier = (identifier: string): string =>
  identifier.trim().toLowerCase().replace(/\s+/g, "");

const storageKeyFor = (purpose: string, identifier: string): string =>
  `${STORAGE_PREFIX}${purpose}:${normalizeOtpIdentifier(identifier)}`;

export const readOtpCooldown = (
  purpose: string,
  identifier: string,
): OtpCooldownRecord | null => {
  const storage = getSessionStorage();
  if (storage === null) return null;

  const key = storageKeyFor(purpose, identifier);

  try {
    const raw = storage.getItem(key);
    if (raw === null) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isCooldownRecord(parsed)) {
      storage.removeItem(key);
      return null;
    }

    if (Date.now() - parsed.sentAt > RECORD_TTL_MS) {
      storage.removeItem(key);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
};

export const writeOtpCooldown = (
  purpose: string,
  identifier: string,
  record: OtpCooldownRecord,
): void => {
  const storage = getSessionStorage();
  if (storage === null) return;

  try {
    storage.setItem(storageKeyFor(purpose, identifier), JSON.stringify(record));
  } catch {
    // Ignore storage failures (private mode, quota, disabled storage, ...).
  }
};

export const readOtpDevCode = (
  purpose: string,
  identifier: string,
): string | undefined => readOtpCooldown(purpose, identifier)?.devCode;

/**
 * Reuses the original send timestamp while the server-side resend cooldown is
 * still active. The backend intentionally answers `forgot password` with success
 * even when a resend is throttled (anti account-enumeration), so the client must
 * not restart its countdown when no new OTP was actually issued.
 */
export const resolveOtpSentAt = (
  purpose: string,
  identifier: string,
  result: { resendAfter: number; expiresIn: number; devCode?: string },
): number => {
  const now = Date.now();
  const previous = readOtpCooldown(purpose, identifier);
  const stillOnCooldown =
    previous !== null && now - previous.sentAt < result.resendAfter * 1000;
  const sentAt = stillOnCooldown ? previous.sentAt : now;
  const devCode = result.devCode ?? (stillOnCooldown ? previous.devCode : undefined);

  writeOtpCooldown(purpose, identifier, {
    sentAt,
    resendAfter: result.resendAfter,
    expiresIn: result.expiresIn,
    ...(devCode !== undefined ? { devCode } : {}),
  });

  return sentAt;
};
