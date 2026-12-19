import { formatDecimal } from "@repo/formatters";
import { cn } from "../../lib/cn";

export interface CompositionSegment {
  value: number;
  className: string;
}

export interface CompositionBarProps {
  segments: readonly CompositionSegment[];
  total?: number;
  label: string;
  className?: string;
}

export function CompositionBar({
  segments,
  total,
  label,
  className,
}: CompositionBarProps) {
  const segmentTotal = segments.reduce(
    (sum, segment) => sum + Math.max(0, segment.value),
    0,
  );
  const parsedTotal = total === undefined ? 0 : Math.max(0, total);
  const denominator = Math.max(segmentTotal, parsedTotal);

  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "flex h-2 w-full overflow-hidden rounded-full bg-muted",
        className,
      )}
    >
      {denominator > 0
        ? segments.map((segment, index) => {
            const value = Math.max(0, segment.value);

            if (value === 0) return null;

            return (
              <span
                key={index}
                aria-hidden="true"
                className={cn("h-full shrink-0", segment.className)}
                style={{ width: `${(value / denominator) * 100}%` }}
              />
            );
          })
        : null}
    </div>
  );
}

export interface CompositionLegendItem {
  label: string;
  value: number;
  dotClassName: string;
}

export interface CompositionLegendProps {
  items: readonly CompositionLegendItem[];
}

export function CompositionLegend({ items }: CompositionLegendProps) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1">
          <span
            className={cn("size-1.5 shrink-0 rounded-full", item.dotClassName)}
            aria-hidden="true"
          />
          {item.label}
          <span className="font-semibold text-foreground tabular-nums">
            {formatDecimal(item.value, 0)}
          </span>
        </span>
      ))}
    </div>
  );
}
