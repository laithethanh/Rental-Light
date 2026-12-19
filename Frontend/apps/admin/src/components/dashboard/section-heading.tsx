import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface SectionHeadingProps {
  id: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function SectionHeading({
  id,
  title,
  meta,
  action,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className="h-3.5 w-0.5 shrink-0 rounded-full bg-admin-accent"
          aria-hidden="true"
        />
        <h2
          id={id}
          className="text-sm font-semibold tracking-tight text-foreground"
        >
          {title}
        </h2>
        {meta !== undefined ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            {meta}
          </span>
        ) : null}
      </div>
      {action !== undefined ? (
        <div className="shrink-0">{action}</div>
      ) : null}
    </div>
  );
}
