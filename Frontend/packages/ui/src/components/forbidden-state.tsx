import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface ForbiddenStateProps {
  permission?: string;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function ForbiddenState({
  permission,
  title = "Không có quyền truy cập",
  description,
  action,
  className,
}: ForbiddenStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-5 py-12 text-center shadow-card",
        className,
      )}
    >
      <span
        aria-hidden
        className="grid size-12 place-items-center rounded-2xl bg-status-red-bg text-status-red-fg"
      >
        <ShieldAlert className="size-5" strokeWidth={1.8} />
      </span>
      <h2 className="mt-3 text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
        {description ?? (
          <>
            Tài khoản của bạn không được phép truy cập trang này. Vui lòng liên
            hệ quản trị viên nếu bạn cho rằng đây là nhầm lẫn.
          </>
        )}
      </p>
      {permission !== undefined ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Quyền cần thiết:{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
            {permission}
          </code>
        </p>
      ) : null}
      {action !== undefined ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      ) : null}
    </div>
  );
}
