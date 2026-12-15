import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Button, Skeleton } from "@repo/ui";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { getErrorMessage, getErrorTitle } from "../../lib/errors";

export interface LoadingBlockProps {
  label?: string;
  rows?: number;
  variant?: "inline" | "panel" | "list";
  className?: string;
}

export function LoadingBlock({
  label = "Đang tải dữ liệu...",
  rows = 4,
  variant = "panel",
  className,
}: LoadingBlockProps) {
  if (variant === "inline") {
    return (
      <div
        role="status"
        className={cn(
          "inline-flex items-center gap-2 text-sm text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="size-4 animate-spin" strokeWidth={1.9} aria-hidden />
        <span>{label}</span>
      </div>
    );
  }

  const count = Math.max(1, rows);

  if (variant === "list") {
    return (
      <div role="status" aria-busy="true" className={cn("space-y-2", className)}>
        <span className="sr-only">{label}</span>
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
          >
            <Skeleton rounded="lg" className="size-10 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      className={cn("surface-panel p-4 sm:p-5", className)}
    >
      <span className="sr-only">{label}</span>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" strokeWidth={1.9} aria-hidden />
        <span>{label}</span>
      </div>
      <div className="mt-4 space-y-3">
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ErrorBlockProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  retrying?: boolean;
  compact?: boolean;
  className?: string;
  action?: ReactNode;
}

export function ErrorBlock({
  error,
  title,
  onRetry,
  retrying = false,
  compact = false,
  className,
  action,
}: ErrorBlockProps) {
  const resolvedTitle = title ?? getErrorTitle(error);
  const message = getErrorMessage(error);

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center rounded-2xl border border-destructive/25 bg-destructive/[0.04] text-center",
        compact ? "gap-2 px-4 py-6" : "gap-3 px-5 py-9",
        className,
      )}
    >
      <span
        className={cn(
          "grid place-items-center rounded-full bg-destructive/10 text-destructive",
          compact ? "size-9" : "size-12",
        )}
        aria-hidden
      >
        <AlertTriangle className={compact ? "size-4" : "size-5"} strokeWidth={1.9} />
      </span>
      <div>
        <h3
          className={cn(
            "font-semibold text-foreground",
            compact ? "text-sm" : "text-base",
          )}
        >
          {resolvedTitle}
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          {message}
        </p>
      </div>
      {onRetry !== undefined || action !== undefined ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {onRetry !== undefined ? (
            <Button
              variant="outline"
              size="sm"
              loading={retrying}
              onClick={onRetry}
              leftIcon={
                retrying ? undefined : (
                  <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Thử lại
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

export interface PageSkeletonProps {
  className?: string;
  showMetrics?: boolean;
}

export function PageSkeleton({
  className,
  showMetrics = true,
}: PageSkeletonProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn("space-y-5", className)}
    >
      <span className="sr-only">Đang tải trang...</span>
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-56 max-w-full" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>

      {showMetrics ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="surface-panel p-4 sm:p-5">
              <div className="flex items-start justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton rounded="lg" className="size-9" />
              </div>
              <Skeleton className="mt-4 h-8 w-32" />
              <Skeleton className="mt-3 h-3 w-24" />
            </div>
          ))}
        </div>
      ) : null}

      <div className="surface-panel overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-8 w-24" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
              <Skeleton rounded="lg" className="size-9 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
              <Skeleton className="hidden h-4 w-20 sm:block" />
              <Skeleton rounded="full" className="h-5 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
