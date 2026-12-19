import { Skeleton } from "@repo/ui";

function CardSkeleton({ rowCount }: { rowCount: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-2 h-3 w-52 max-w-full" />
      <div className="mt-5 space-y-4">
        {Array.from({ length: rowCount }).map((_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-44 max-w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải chi tiết báo cáo"
      className="space-y-5"
    >
      <div className="space-y-3 pb-2">
        <Skeleton className="h-4 w-32" />
        <div className="flex items-center gap-3">
          <Skeleton rounded="lg" className="size-10 shrink-0" />
          <Skeleton rounded="lg" className="h-7 w-56 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton rounded="full" className="h-6 w-24" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <CardSkeleton rowCount={5} />
        <CardSkeleton rowCount={2} />
      </div>
    </div>
  );
}
