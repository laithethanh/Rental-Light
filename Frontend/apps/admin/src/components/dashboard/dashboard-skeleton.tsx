import { Skeleton } from "@repo/ui";
import { ActivitySkeletonRows } from "./activity-list";

export function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải dữ liệu tổng quan"
      className="space-y-5 sm:space-y-6"
    >
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        {Array.from({ length: 9 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-card p-4 shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-7 w-28" />
              </div>
              <Skeleton rounded="lg" className="size-9 shrink-0" />
            </div>
            <Skeleton className="mt-3 h-3 w-36" />
            <div className="mt-3 space-y-2 border-t border-border pt-3">
              <Skeleton rounded="full" className="h-2 w-full" />
              <Skeleton className="h-3 w-44 max-w-full" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <Skeleton className="h-4 w-40" />
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-card"
            >
              <Skeleton rounded="lg" className="size-10 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-36 max-w-full" />
                <Skeleton className="h-3 w-52 max-w-full" />
              </div>
              <Skeleton className="h-7 w-10 shrink-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Skeleton className="h-4 w-48" />
        <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border shadow-card sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="bg-card px-4 py-4 sm:px-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-3 h-7 w-32 max-w-full" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-20" />
        </div>
        <ActivitySkeletonRows count={3} />
      </div>
    </div>
  );
}
