import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface MetricStripItem {
  label: ReactNode;
  value: ReactNode;
}

export interface MetricStripProps {
  items: readonly MetricStripItem[];
  className?: string;
}

export function MetricStrip({ items, className }: MetricStripProps) {
  return (
    <dl
      className={cn(
        "flex items-stretch divide-x divide-border rounded-xl border border-border bg-muted/30",
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={index}
          className="min-w-[5.5rem] px-3 py-1.5 text-center"
        >
          <dt className="text-[11px] font-medium text-muted-foreground">
            {item.label}
          </dt>
          <dd className="text-base font-semibold text-foreground tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
