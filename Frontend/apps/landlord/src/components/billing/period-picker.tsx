import { IconButton } from "@repo/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/cn";

export interface PeriodPickerProps {
  month: number;
  year: number;
  onChange: (month: number, year: number) => void;
  disabled?: boolean;
  className?: string;
}

const shiftPeriod = (
  month: number,
  year: number,
  delta: number,
): { month: number; year: number } => {
  const zeroBased = month - 1 + delta;
  const nextYear = year + Math.floor(zeroBased / 12);
  const nextMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { month: nextMonth, year: nextYear };
};

export function PeriodPicker({
  month,
  year,
  onChange,
  disabled = false,
  className,
}: PeriodPickerProps) {
  const go = (delta: number) => {
    const next = shiftPeriod(month, year, delta);
    onChange(next.month, next.year);
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1",
        className,
      )}
    >
      <IconButton
        label="Kỳ trước"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => go(-1)}
        icon={<ChevronLeft className="size-4" strokeWidth={2} aria-hidden />}
      />
      <span className="min-w-[7.5rem] text-center text-sm font-semibold text-foreground tabular-nums">
        Tháng {month}/{year}
      </span>
      <IconButton
        label="Kỳ sau"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => go(1)}
        icon={<ChevronRight className="size-4" strokeWidth={2} aria-hidden />}
      />
    </div>
  );
}
