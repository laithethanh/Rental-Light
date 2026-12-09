export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const OTP_CODE_LENGTH = 6;

export type OtpChannel = "sms" | "email";

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isValidPhone(value: string): boolean {
  const normalized = value.replace(/[\s.\-()]/g, "");
  return /^(?:\+?84|0)\d{9,10}$/.test(normalized);
}

export function isValidIdentifier(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  return trimmed.includes("@") ? isValidEmail(trimmed) : isValidPhone(trimmed);
}

export function detectIdentifierType(identifier: string): "phone" | "email" {
  return identifier.includes("@") ? "email" : "phone";
}

export function maskTarget(channel: OtpChannel, value: string): string {
  const trimmed = value.trim();

  if (channel === "email") {
    const [local = "", domain = ""] = trimmed.split("@");
    if (!domain) return trimmed;
    const visible = local.slice(0, Math.min(2, local.length));
    const hidden = "*".repeat(Math.max(2, local.length - visible.length));
    return `${visible}${hidden}@${domain}`;
  }

  const digits = trimmed.replace(/\s/g, "");
  if (digits.length <= 5) return digits;
  const hidden = "*".repeat(Math.max(0, digits.length - 7));
  return `${digits.slice(0, 4)}${hidden}${digits.slice(-3)}`;
}

export function passwordScore(value: string): number {
  let score = 0;
  if (value.length >= PASSWORD_MIN_LENGTH) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(score, 4);
}
