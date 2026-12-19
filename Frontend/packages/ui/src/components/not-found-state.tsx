import { FileQuestion } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface NotFoundStateProps {
  message?: ReactNode;
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function NotFoundState({
  message = "Trang hoặc dữ liệu bạn tìm kiếm không tồn tại hoặc đã bị xoá.",
  title = "Không tìm thấy nội dung",
  action,
  className,
}: NotFoundStateProps) {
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
        className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground"
      >
        <FileQuestion className="size-5" strokeWidth={1.8} />
      </span>
      <h2 className="mt-3 text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
        {message}
      </p>
      {action !== undefined ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      ) : null}
    </div>
  );
}
