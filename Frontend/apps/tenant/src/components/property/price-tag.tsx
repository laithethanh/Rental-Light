import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

type PriceSize = "sm" | "md" | "lg";

const SIZE_CLASS: Record<PriceSize, string> = {
  sm: "text-sm font-semibold",
  md: "text-base font-bold",
  lg: "text-xl font-extrabold",
};

interface PriceTagProps {
  amount: string | number | null | undefined;
  unit?: string;
  size?: PriceSize;
  className?: string;
}

export function PriceTag({
  amount,
  unit = "tháng",
  size = "md",
  className,
}: PriceTagProps) {
  return (
    <p
      className={cn(
        "flex flex-wrap items-baseline gap-1 text-[var(--accent-price)]",
        SIZE_CLASS[size],
        className,
      )}
    >
      <span className="tabular-nums">{formatMoney(amount, { unit })}</span>
    </p>
  );
}
