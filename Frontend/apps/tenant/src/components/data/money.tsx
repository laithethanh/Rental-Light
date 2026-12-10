import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

interface MoneyProps {
  value: string | number | null | undefined;
  suffix?: string;
  withSymbol?: boolean;
  className?: string;
}

export function Money({
  value,
  suffix,
  withSymbol = true,
  className,
}: MoneyProps) {
  return (
    <span className={cn("tabular-nums", className)}>
      {formatMoney(value, { unit: suffix, withSymbol })}
    </span>
  );
}
