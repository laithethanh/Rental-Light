import { ApiError, getApiErrorMessage } from "@repo/api-client";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { cn } from "../lib/cn";
import { Button } from "./button";
import { ForbiddenState } from "./forbidden-state";
import { NotFoundState } from "./not-found-state";

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
  title?: string;
}

export function ErrorState({
  error,
  onRetry,
  className,
  title: titleOverride,
}: ErrorStateProps) {
  const apiError = error instanceof ApiError ? error : null;

  if (apiError?.status === 403) {
    return <ForbiddenState className={className} />;
  }

  if (apiError?.status === 404) {
    return (
      <NotFoundState
        className={className}
        message={getApiErrorMessage(error)}
        action={
          onRetry === undefined ? undefined : (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              leftIcon={<RefreshCw aria-hidden />}
            >
              Thử lại
            </Button>
          )
        }
      />
    );
  }

  const isConflict = apiError?.status === 409;
  const isUnauthorized = apiError?.status === 401;
  const title =
    titleOverride ??
    (isConflict
      ? "Dữ liệu đã thay đổi"
      : isUnauthorized
        ? "Phiên đăng nhập đã hết hạn"
        : "Không thể tải dữ liệu");
  const message = isConflict
    ? getApiErrorMessage(error, undefined, {
        conflictFallback: "Dữ liệu đã thay đổi. Tải lại trang để tiếp tục.",
      })
    : getApiErrorMessage(error);
  const retry = onRetry ?? (() => window.location.reload());

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-5 py-10 text-center shadow-card",
        className,
      )}
    >
      <span
        aria-hidden
        className="grid size-12 place-items-center rounded-2xl bg-status-yellow-bg text-status-yellow-fg"
      >
        <TriangleAlert className="size-5" strokeWidth={1.8} />
      </span>
      <h2 className="mt-3 text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
        {message}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={retry}
        leftIcon={<RefreshCw aria-hidden />}
        className="mt-5"
      >
        {isConflict ? "Tải lại trang" : "Thử lại"}
      </Button>
    </div>
  );
}
