import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export type StatCardTone =
  | "default"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info";

const TONE_ICON_CLASS: Record<StatCardTone, string> = {
  default: "bg-muted text-muted-foreground",
  accent:
    "bg-[var(--admin-accent-soft,var(--secondary))] text-[var(--admin-accent-strong,var(--secondary-foreground))]",
  success: "bg-status-green-bg text-status-green-fg",
  warning: "bg-status-yellow-bg text-status-yellow-fg",
  danger: "bg-status-red-bg text-status-red-fg",
  info: "bg-status-indigo-bg text-status-indigo-fg",
};

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: StatCardTone;
  trend?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  trend,
  footer,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card p-4 shadow-card",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <p className="mt-2 text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
        </div>
        {icon !== undefined ? (
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4",
              TONE_ICON_CLASS[tone],
            )}
            aria-hidden
          >
            {icon}
          </span>
        ) : null}
      </div>
      {hint !== undefined || trend !== undefined ? (
        <div
          className={cn(
            "mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground",
            footer !== undefined && "mb-3",
          )}
        >
          {trend !== undefined ? (
            <span className="font-medium text-foreground">{trend}</span>
          ) : null}
          {hint !== undefined ? <span>{hint}</span> : null}
        </div>
      ) : null}
      {footer !== undefined ? (
        <div className="mt-auto border-t border-border pt-3 text-xs text-muted-foreground">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
