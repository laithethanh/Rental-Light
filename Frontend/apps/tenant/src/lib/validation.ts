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

export function maskTarget(channel: OtpChannel, value: string): string {
  const trimmed = value.trim();

  if (channel === "email") {
    const [local, domain] = trimmed.split("@");
    if (!domain) return trimmed;
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}${"*".repeat(Math.max(2, local.length - visible.length))}@${domain}`;
  }

  const digits = trimmed.replace(/\s/g, "");
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 4)}${"*".repeat(digits.length - 7)}${digits.slice(-3)}`;
}

export function passwordScore(value: string): number {
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  return Math.min(score, 4);
}

export const passwordScoreMeta = [
  { label: "Quá ngắn", color: "bg-destructive" },
  { label: "Yếu", color: "bg-orange-500" },
  { label: "Trung bình", color: "bg-amber-500" },
  { label: "Khá", color: "bg-lime-500" },
  { label: "Mạnh", color: "bg-emerald-500" },
] as const;
