import { formatMoney } from "@repo/formatters";
import { cn } from "../lib/cn";

export interface MoneyTextProps {
  value: string | number | null | undefined;
  currency?: string;
  className?: string;
}

export function MoneyText({ value, currency, className }: MoneyTextProps) {
  const text =
    currency === undefined
      ? formatMoney(value)
      : `${formatMoney(value, { withSymbol: false })} ${currency}`;

  return (
    <span className={cn("font-medium tabular-nums whitespace-nowrap", className)}>
      {text}
    </span>
  );
}
