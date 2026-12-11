import { AlertCircle, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionShellProps {
  id?: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SectionShell({
  id,
  title,
  action,
  children,
  className,
}: SectionShellProps) {
  const titleId = id === undefined ? undefined : `${id}-title`;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <h2 id={titleId} className="text-h3 font-bold text-foreground">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden className="divide-y divide-border/60">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex animate-pulse items-center gap-3 px-4 py-3.5 sm:px-5"
        >
          <div className="size-9 shrink-0 rounded-xl bg-muted" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-2/3 rounded bg-muted" />
            <div className="h-3 w-1/3 rounded bg-muted" />
          </div>
          <div className="h-4 w-16 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function BlockError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-start gap-3 px-4 py-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-5"
    >
      <p className="flex items-center gap-2">
        <AlertCircle className="size-4 shrink-0 text-status-red-fg" aria-hidden />
        {message}
      </p>
      {onRetry !== undefined && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface-raised px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          Thử lại
        </button>
      )}
    </div>
  );
}

export function QuietMessage({
  icon,
  children,
}: {
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-5 text-sm text-muted-foreground sm:px-5">
      {icon !== undefined && (
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          {icon}
        </span>
      )}
      <p>{children}</p>
    </div>
  );
}
