import { formatDecimal } from "@repo/formatters";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";

export type QueueCardTone = "accent" | "warning" | "info" | "danger";

const TONE_ICON_CLASS: Record<QueueCardTone, string> = {
  accent: "bg-admin-accent-soft text-admin-accent-strong",
  warning: "bg-status-yellow-bg text-status-yellow-fg",
  info: "bg-status-indigo-bg text-status-indigo-fg",
  danger: "bg-status-red-bg text-status-red-fg",
};

export interface QueueCardProps {
  title: string;
  count: number;
  description: string;
  to: string;
  icon: ReactNode;
  tone?: QueueCardTone;
}

export function QueueCard({
  title,
  count,
  description,
  to,
  icon,
  tone = "accent",
}: QueueCardProps) {
  const isIdle = count === 0;

  return (
    <Link
      to={to}
      className={cn(
        "group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-card transition-colors outline-none hover:border-primary/40 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        isIdle && "opacity-60 focus-visible:opacity-100",
      )}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]",
          isIdle
            ? "bg-muted text-muted-foreground"
            : TONE_ICON_CLASS[tone],
        )}
        aria-hidden="true"
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {description}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-1.5">
        <span
          className={cn(
            "text-2xl leading-none font-semibold tracking-tight tabular-nums",
            isIdle ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {formatDecimal(count, 0)}
          <span className="sr-only"> mục cần xử lý</span>
        </span>
        <ArrowRight
          className={cn(
            "size-4 transition-colors",
            isIdle
              ? "text-muted-foreground"
              : "text-muted-foreground group-hover:text-primary",
          )}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}
