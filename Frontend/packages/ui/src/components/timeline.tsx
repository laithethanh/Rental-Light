import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export type TimelineTone = "default" | "info" | "success" | "warning" | "danger";

export interface TimelineItem {
  title: ReactNode;
  time: ReactNode;
  description?: ReactNode;
  tone?: TimelineTone;
}

export interface TimelineProps {
  items: readonly TimelineItem[];
  className?: string;
}

const TONE_DOT_CLASS: Record<TimelineTone, string> = {
  default: "border-muted-foreground/40 bg-card",
  info: "border-chart-1 bg-chart-1",
  success: "border-finance-received bg-finance-received",
  warning: "border-finance-outstanding bg-finance-outstanding",
  danger: "border-finance-overdue bg-finance-overdue",
};

export function Timeline({ items, className }: TimelineProps) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">Chưa có lịch sử.</p>
    );
  }

  return (
    <ol className={cn("space-y-0", className)}>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        const tone = item.tone ?? "default";

        return (
          <li key={index} className="relative flex gap-3">
            <div className="flex flex-col items-center">
              <span
                aria-hidden
                className={cn(
                  "mt-1 size-2.5 shrink-0 rounded-full border-2",
                  TONE_DOT_CLASS[tone],
                )}
              />
              {!isLast ? (
                <span
                  aria-hidden
                  className="w-px flex-1 bg-border"
                  style={{ minHeight: "1.75rem" }}
                />
              ) : null}
            </div>
            <div className={cn("min-w-0 flex-1", !isLast && "pb-5")}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-sm font-medium text-foreground">
                  {item.title}
                </p>
                <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {item.time}
                </p>
              </div>
              {item.description !== undefined ? (
                <div className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
