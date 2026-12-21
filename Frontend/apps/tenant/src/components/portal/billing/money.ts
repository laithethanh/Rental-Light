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
  return raw
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 15);
}

export function formatAmountInput(raw: string): string {
  if (raw === "") {
    return "";
  }

  return groupDigits(raw);
}

export function amountInputToAmount(raw: string): string {
  const digits = sanitizeAmountInput(raw);

  return `${digits === "" ? "0" : digits}.00`;
}

export function isValidAmountInput(raw: string): boolean {
  if (!/^\d{1,15}$/.test(raw)) {
    return false;
  }

  return new Decimal(raw).greaterThanOrEqualTo(1);
}

export function initialAmountInput(amount: Decimal): string {
  if (!amount.isFinite() || !amount.greaterThan(0)) {
    return "";
  }

  return amount.toDecimalPlaces(0, Decimal.ROUND_DOWN).toFixed(0);
}

const DIGIT_WORDS = [
  "không",
  "một",
  "hai",
  "ba",
  "bốn",
  "năm",
  "sáu",
  "bảy",
  "tám",
  "chín",
];

const SCALE_WORDS = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ"];

function readTriple(value: number, full: boolean): string {
  const hundreds = Math.floor(value / 100);
  const tens = Math.floor((value % 100) / 10);
  const units = value % 10;
  const parts: string[] = [];

  if (full || hundreds > 0) {
    parts.push(`${DIGIT_WORDS[hundreds]} trăm`);
  }

  if (tens > 1) {
    parts.push(`${DIGIT_WORDS[tens]} mươi`);
    if (units === 1) {
      parts.push("mốt");
    } else if (units === 5) {
      parts.push("lăm");
    } else if (units > 0) {
      parts.push(DIGIT_WORDS[units]);
    }
  } else if (tens === 1) {
    parts.push("mười");
    if (units === 5) {
      parts.push("lăm");
    } else if (units > 0) {
      parts.push(DIGIT_WORDS[units]);
    }
  } else if (units > 0) {
    if (full || hundreds > 0) {
      parts.push("linh");
    }
    parts.push(DIGIT_WORDS[units]);
  }

  return parts.join(" ");
}

function capitalizeFirst(text: string): string {
  if (text === "") {
    return text;
  }

  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function amountInWords(raw: string): string {
  const digits = sanitizeAmountInput(raw);

  if (digits === "") {
    return "";
  }

  if (digits === "0") {
    return "Không đồng";
  }

  const groups: number[] = [];

  for (let end = digits.length; end > 0; end -= 3) {
    groups.push(Number(digits.slice(Math.max(0, end - 3), end)));
  }

  const parts: string[] = [];

  for (let index = groups.length - 1; index >= 0; index -= 1) {
    const group = groups[index] ?? 0;

    if (group === 0) {
      continue;
    }

    const read = readTriple(group, index < groups.length - 1 && parts.length > 0);
    parts.push(`${read} ${SCALE_WORDS[index] ?? ""}`.trim());
  }

  return `${capitalizeFirst(parts.join(" "))} đồng`;
}
