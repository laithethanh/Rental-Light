import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 text-center",
        compact ? "px-4 py-6" : "px-5 py-10 sm:py-12",
        className,
      )}
    >
      <span
        className={cn(
          "grid place-items-center rounded-2xl bg-muted text-muted-foreground",
          compact ? "size-9" : "size-12",
        )}
        aria-hidden
      >
        {icon ?? (
          <Inbox className={compact ? "size-4" : "size-5"} strokeWidth={1.8} />
        )}
      </span>
      <h3
        className={cn(
          "mt-3 font-semibold text-foreground",
          compact ? "text-sm" : "text-base",
        )}
      >
        {title}
      </h3>
      {description !== undefined ? (
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action !== undefined ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
