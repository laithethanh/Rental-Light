export function formatPhone(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return "—";
  }

  const raw = value.trim();
  if (raw === "") {
    return "—";
  }

  const digits = raw.replace(/\D/g, "");

  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }

  if (digits.length === 11) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }

  return raw;
}
