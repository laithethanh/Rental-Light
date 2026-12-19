import { Skeleton } from "@repo/ui";

export function UserDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải chi tiết người dùng"
      className="space-y-5"
    >
      <div className="space-y-3 pb-2">
        <Skeleton className="h-4 w-48" />
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton rounded="full" className="size-10 shrink-0" />
          <Skeleton rounded="lg" className="h-8 w-64 max-w-full" />
          <Skeleton rounded="full" className="h-6 w-28" />
        </div>
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, cardIndex) => (
          <div
            key={cardIndex}
            className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5"
          >
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-2 h-3 w-56 max-w-full" />
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, itemIndex) => (
                <div key={itemIndex} className="space-y-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-32 max-w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-44" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 3 }).map((_, rowIndex) => (
            <div key={rowIndex} className="flex items-center gap-4">
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-28 shrink-0" />
              <Skeleton className="hidden h-4 w-24 shrink-0 sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
