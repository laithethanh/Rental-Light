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
