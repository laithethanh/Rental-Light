import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

interface MoneyProps {
  value: string | number | null | undefined;
  unit?: string;
  withSymbol?: boolean;
  className?: string;
}

export function Money({
  value,
  unit,
  withSymbol = true,
  className,
}: MoneyProps) {
  return (
    <span className={cn("tabular-nums", className)}>
      {formatMoney(value, { unit, withSymbol })}
    </span>
  );
}
