import { CheckCircle2, Circle, Clock3, TriangleAlert, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { formatDateTimeValue } from "../../lib/format";

export type TimelineTone = "default" | "success" | "warning" | "danger" | "info";

export interface ActivityTimelineItem {
  id: string | number;
  title: ReactNode;
  description?: ReactNode;
  timestamp?: string | Date | null;
  icon?: ReactNode;
  tone?: TimelineTone;
}

export interface ActivityTimelineProps {
  items: readonly ActivityTimelineItem[];
  emptyText?: string;
  className?: string;
}

const DEFAULT_ICON = {
  default: Circle,
  success: CheckCircle2,
  warning: TriangleAlert,
  danger: XCircle,
  info: Clock3,
} as const;

const TONE_STYLE: Record<TimelineTone, string> = {
  default: "bg-muted text-muted-foreground",
  success: "bg-status-green-bg text-status-green-fg",
  warning: "bg-status-yellow-bg text-status-yellow-fg",
  danger: "bg-status-red-bg text-status-red-fg",
  info: "bg-status-indigo-bg text-status-indigo-fg",
};

export function ActivityTimeline({
  items,
  emptyText = "Chưa có hoạt động nào.",
  className,
}: ActivityTimelineProps) {
  if (items.length === 0) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>{emptyText}</p>
    );
  }

  return (
    <ol className={cn("relative space-y-0", className)}>
      {items.map((item, index) => {
        const tone = item.tone ?? "default";
        const FallbackIcon = DEFAULT_ICON[tone];
        const isLast = index === items.length - 1;
        const Icon = item.icon;

        return (
          <li key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
            {!isLast ? (
              <span
                aria-hidden
                className="absolute top-8 bottom-0 left-[15px] w-px bg-border"
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4",
                TONE_STYLE[tone],
              )}
              aria-hidden
            >
              {Icon ?? <FallbackIcon strokeWidth={1.9} />}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-medium text-foreground">{item.title}</p>
                {item.timestamp !== undefined && item.timestamp !== null ? (
                  <time className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatDateTimeValue(item.timestamp)}
                  </time>
                ) : null}
              </div>
              {item.description !== undefined ? (
                <div className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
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
