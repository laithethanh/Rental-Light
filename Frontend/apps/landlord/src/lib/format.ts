import {
  formatDate,
  formatDateTime,
  formatDecimal,
  formatMoney,
  formatRelativeTime,
} from "@repo/formatters";

export const formatVnd = (
  value: string | number | null | undefined,
): string => formatMoney(value);

export const formatVndWithUnit = (
  value: string | number | null | undefined,
  unit?: string,
): string => formatMoney(value, { unit });

export const formatDateValue = (
  value: string | Date | null | undefined,
): string => formatDate(value);

export const formatDateTimeValue = (
  value: string | Date | null | undefined,
): string => formatDateTime(value);

export const formatContractEndDate = (
  value: string | Date | null | undefined,
): string =>
  value === null || value === undefined || value === ""
    ? "Không thời hạn"
    : formatDate(value);

export const formatRelative = (
  value: string | Date | null | undefined,
): string => formatRelativeTime(value);

export const formatCount = (
  value: string | number | null | undefined,
): string =>
  value === null || value === undefined || value === ""
    ? "-"
    : formatDecimal(value, 0);

export const formatDecimalValue = (
  value: string | number | null | undefined,
  fractionDigits = 2,
): string => formatDecimal(value, fractionDigits);

export const displayOrDash = (value: string | null | undefined): string => {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? "-" : trimmed;
};

const startOfDay = (value: Date): Date =>
  new Date(value.getFullYear(), value.getMonth(), value.getDate());

export const daysUntilDate = (
  value: string | Date | null | undefined,
  now: Date = new Date(),
): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const diff = startOfDay(date).getTime() - startOfDay(now).getTime();
  return Math.round(diff / 86_400_000);
};

export const remainingDaysLabel = (
  value: string | Date | null | undefined,
): string | null => {
  const days = daysUntilDate(value);
  if (days === null) return null;
  if (days === 0) return "Hết hạn hôm nay";
  if (days < 0) return `Quá hạn ${Math.abs(days)} ngày`;
  if (days === 1) return "Còn 1 ngày";
  return `Còn ${days} ngày`;
};

export const formatHouseLocation = (house: {
  address: string;
  wardName: string | null;
  districtName: string | null;
  provinceName: string;
}): string =>
  [house.address, house.wardName, house.districtName, house.provinceName]
    .filter((part): part is string => Boolean(part && part.trim() !== ""))
    .join(", ");

export const getInitials = (name: string | null | undefined): string => {
  const words = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return "?";
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  if (first === undefined) return "?";
  const chars = last === undefined ? first.slice(0, 2) : `${first[0] ?? ""}${last[0] ?? ""}`;
  return chars.toUpperCase();
};
