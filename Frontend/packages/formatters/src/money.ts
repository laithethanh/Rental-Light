import Decimal from "decimal.js";

export interface FormatMoneyOptions {
  unit?: string;
  withSymbol?: boolean;
}

const DEFAULT_CURRENCY = "VND";

let currentCurrency = DEFAULT_CURRENCY;

export function setFormatCurrency(currency: string): void {
  const normalized = currency.trim().toUpperCase();
  currentCurrency = normalized === "" ? DEFAULT_CURRENCY : normalized;
}

export function getFormatCurrency(): string {
  return currentCurrency;
}

const groupThousands = (digits: string): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function formatMoney(
  value: string | number | null | undefined,
  options: FormatMoneyOptions = {},
): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  let amount: Decimal;

  try {
    amount = new Decimal(value);
  } catch {
    return "—";
  }

  if (!amount.isFinite()) {
    return "—";
  }

  const negative = amount.isNegative();
  const [integerPart = "0", fractionPart = "00"] = amount
    .abs()
    .toFixed(2)
    .split(".");
  const fraction =
    fractionPart === "00" ? "" : `,${fractionPart}`;
  const digits = groupThousands(integerPart);
  const symbol =
    options.withSymbol === false
      ? ""
      : currentCurrency === "VND"
        ? " ₫"
        : ` ${currentCurrency}`;
  const rawUnit = options.unit?.trim() ?? "";
  const unit =
    rawUnit === ""
      ? ""
      : rawUnit.startsWith("/")
        ? rawUnit
        : `/${rawUnit}`;

  return `${negative ? "-" : ""}${digits}${fraction}${symbol}${unit}`;
}

export function formatArea(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const raw = String(value).trim();
  const normalized = raw.endsWith(".00") ? raw.slice(0, -3) : raw;

  return `${normalized.replace(".", ",")} m²`;
}

export function formatDecimal(
  value: string | number | null | undefined,
  fractionDigits = 2,
): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  let amount: Decimal;

  try {
    amount = new Decimal(value);
  } catch {
    return "—";
  }

  if (!amount.isFinite()) {
    return "—";
  }

  const [integerPart = "0", fractionPart] = amount
    .toFixed(fractionDigits)
    .split(".");

  if (fractionDigits === 0 || fractionPart === undefined) {
    return groupThousands(integerPart);
  }

  return `${groupThousands(integerPart)},${fractionPart}`;
}

export function formatPercent(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return `${String(value).replace(".", ",")}%`;
}
