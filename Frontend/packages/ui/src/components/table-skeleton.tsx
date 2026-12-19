import { Skeleton } from "./skeleton";

export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
  className,
}: TableSkeletonProps) {
  const safeColumns = Math.max(1, columns);

  return (
    <div
      role="status"
      aria-label="Đang tải dữ liệu"
      className={
        className ??
        "overflow-hidden rounded-xl border border-border bg-card shadow-card"
      }
    >
      <div className="flex items-center gap-4 border-b border-border bg-muted/50 px-4 py-3.5">
        {Array.from({ length: safeColumns }).map((_, index) => (
          <Skeleton
            key={index}
            className="h-3 flex-1"
            style={{ maxWidth: index === 0 ? "28%" : undefined }}
          />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="flex h-12 items-center gap-4 border-b border-border/70 px-4 last:border-b-0"
        >
          {Array.from({ length: safeColumns }).map((_, colIndex) => (
            <Skeleton
              key={colIndex}
              className="h-3 flex-1"
              style={{ maxWidth: colIndex === 0 ? "28%" : undefined }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
