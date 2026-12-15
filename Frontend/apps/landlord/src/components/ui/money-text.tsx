import { formatMoney } from "@repo/formatters";
import { cn } from "../../lib/cn";

export type MoneyTone =
  | "default"
  | "received"
  | "outstanding"
  | "overdue"
  | "deposit"
  | "neutral";

export interface MoneyTextProps {
  value: string | null | undefined;
  tone?: MoneyTone;
  unit?: string;
  withSymbol?: boolean;
  className?: string;
}

const TONE_CLASS: Record<MoneyTone, string> = {
  default: "text-foreground",
  received: "text-finance-received",
  outstanding: "text-finance-outstanding",
  overdue: "text-finance-overdue",
  deposit: "text-finance-deposit",
  neutral: "text-finance-neutral",
};

export function MoneyText({
  value,
  tone = "default",
  unit,
  withSymbol = true,
  className,
}: MoneyTextProps) {
  return (
    <span className={cn("money", TONE_CLASS[tone], className)}>
      {formatMoney(value, { unit, withSymbol })}
    </span>
  );
}
