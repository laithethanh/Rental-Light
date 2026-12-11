import Decimal from "decimal.js";

export function remainingOf(total: string, paid: string): Decimal {
  return new Decimal(total || 0).minus(new Decimal(paid || 0));
}

export function groupDigits(digits: string): string {
  if (digits === "") {
    return "";
  }

  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function sanitizeAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.,]/g, "").replace(/,/g, ".");
  const separatorIndex = cleaned.indexOf(".");
  const integerPart = (
    separatorIndex === -1 ? cleaned : cleaned.slice(0, separatorIndex)
  )
    .replace(/\./g, "")
    .slice(0, 15);
  const hasSeparator = separatorIndex !== -1;
  const fractionPart = hasSeparator
    ? cleaned.slice(separatorIndex + 1).replace(/\./g, "").slice(0, 2)
    : "";

  if (!hasSeparator) {
    return integerPart;
  }

  return `${integerPart}.${fractionPart}`;
}

export function formatAmountInput(raw: string): string {
  if (raw === "") {
    return "";
  }

  const [integerPart, fractionPart] = raw.split(".");
  const grouped = groupDigits(integerPart);

  if (fractionPart === undefined) {
    return grouped;
  }

  return `${grouped},${fractionPart}`;
}

export function amountInputToAmount(raw: string): string {
  return new Decimal(raw === "" || raw === "." ? 0 : raw).toFixed(2);
}

export function isValidAmountInput(raw: string): boolean {
  if (!/^\d{1,15}(\.\d{1,2})?$/.test(raw)) {
    return false;
  }

  return new Decimal(raw).greaterThan(0);
}

export function initialAmountInput(amount: Decimal): string {
  if (!amount.isFinite() || !amount.greaterThan(0)) {
    return "";
  }

  return amount.isInteger()
    ? amount.toFixed(0)
    : amount.toDecimalPlaces(2, Decimal.ROUND_DOWN).toFixed(2);
}
