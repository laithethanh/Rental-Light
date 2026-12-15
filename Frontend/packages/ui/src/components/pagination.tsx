import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildPaginationRange } from "../lib/pagination";
import { cn } from "../lib/cn";

export interface PaginationProps {
  page: number;
  limit?: number;
  total: number;
  totalPages?: number;
  onPageChange: (page: number) => void;
  className?: string;
  showSummary?: boolean;
  itemLabel?: string;
}

export function Pagination({
  page,
  limit = 10,
  total,
  totalPages,
  onPageChange,
  className,
  showSummary = true,
  itemLabel = "mục",
}: PaginationProps) {
  const safeLimit = Math.max(1, limit);
  const computedPages =
    totalPages ?? Math.max(1, Math.ceil(Math.max(0, total) / safeLimit));
  const current = Math.min(Math.max(1, page), computedPages);
  const items = buildPaginationRange(current, computedPages);

  const from = total === 0 ? 0 : (current - 1) * safeLimit + 1;
  const to = Math.min(total, current * safeLimit);

  return (
    <nav
      aria-label="Phân trang"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3",
        className,
      )}
    >
      {showSummary ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          {total === 0
            ? `Không có ${itemLabel} nào`
            : `Hiển thị ${from}–${to} / ${total} ${itemLabel}`}
        </p>
      ) : (
        <span />
      )}

      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Trang trước"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
        >
          <ChevronLeft className="size-4" strokeWidth={1.9} aria-hidden />
        </button>

        {items.map((item, index) =>
          item === "ellipsis" ? (
            <span
              key={`ellipsis-${index}`}
              aria-hidden="true"
              className="px-1 text-xs text-muted-foreground"
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-label={`Trang ${item}`}
              aria-current={item === current ? "page" : undefined}
              onClick={() => {
                if (item !== current) onPageChange(item);
              }}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-lg border text-xs font-medium tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                item === current
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted",
              )}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          aria-label="Trang sau"
          disabled={current >= computedPages}
          onClick={() => onPageChange(current + 1)}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45"
        >
          <ChevronRight className="size-4" strokeWidth={1.9} aria-hidden />
        </button>
      </div>
    </nav>
  );
}
