import { formatDate } from "@repo/formatters";
import { cn } from "@repo/ui";
import { ArrowRight } from "lucide-react";

export interface PeriodRangeProps {
  start: string;
  end: string;
  className?: string;
}

export function PeriodRange({ start, end, className }: PeriodRangeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums",
        className,
      )}
    >
      <time dateTime={start}>{formatDate(start)}</time>
      <ArrowRight
        className="size-3 shrink-0 opacity-70"
        strokeWidth={2}
        aria-hidden
      />
      <span className="sr-only">đến</span>
      <time dateTime={end}>{formatDate(end)}</time>
    </span>
  );
}
