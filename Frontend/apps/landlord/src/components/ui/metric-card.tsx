import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Skeleton } from "@repo/ui";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export type MetricAccent =
  | "primary"
  | "received"
  | "outstanding"
  | "overdue"
  | "deposit"
  | "neutral";

export interface MetricTrend {
  direction: "up" | "down" | "flat";
  label: string;
  tone?: "positive" | "negative" | "neutral";
}

export interface MetricCardProps {
  label: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  trend?: MetricTrend;
  accent?: MetricAccent;
  loading?: boolean;
  footer?: ReactNode;
  className?: string;
}

const ACCENT_STYLE: Record<MetricAccent, string> = {
  primary: "bg-primary/10 text-primary",
  received: "bg-finance-received/10 text-finance-received",
  outstanding: "bg-finance-outstanding/10 text-finance-outstanding",
  overdue: "bg-finance-overdue/10 text-finance-overdue",
  deposit: "bg-finance-deposit/10 text-finance-deposit",
  neutral: "bg-muted text-finance-neutral",
};

const TREND_STYLE = {
  positive: "text-finance-received",
  negative: "text-finance-overdue",
  neutral: "text-finance-neutral",
} as const;

export function MetricCard({
  label,
  value,
  icon,
  hint,
  trend,
  accent = "primary",
  loading = false,
  footer,
  className,
}: MetricCardProps) {
  if (loading) {
    return (
      <div className={cn("surface-panel p-4 sm:p-5", className)} aria-busy="true">
        <div className="flex items-start justify-between gap-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton rounded="lg" className="size-9" />
        </div>
        <Skeleton className="mt-4 h-8 w-36" />
        <Skeleton className="mt-3 h-3 w-28" />
      </div>
    );
  }

  const TrendIcon =
    trend?.direction === "up"
      ? ArrowUpRight
      : trend?.direction === "down"
        ? ArrowDownRight
        : Minus;
  const trendTone = trend?.tone ?? "neutral";

  return (
    <div className={cn("surface-panel p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {icon !== undefined ? (
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]",
              ACCENT_STYLE[accent],
            )}
            aria-hidden
          >
            {icon}
          </span>
        ) : null}
      </div>

      <div className="metric-value mt-2">{value}</div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {trend !== undefined ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-semibold",
              TREND_STYLE[trendTone],
            )}
          >
            <TrendIcon className="size-3.5" strokeWidth={2} aria-hidden />
            {trend.label}
          </span>
        ) : null}
        {hint !== undefined ? (
          <span className="text-muted-foreground">{hint}</span>
        ) : null}
      </div>

      {footer !== undefined ? (
        <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
