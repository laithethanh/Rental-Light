import { Skeleton } from "@repo/ui";

function InfoCardSkeleton({ itemCount }: { itemCount: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-2 h-3 w-52 max-w-full" />
      <div className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {Array.from({ length: itemCount }).map((_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-28 max-w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function HouseDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải chi tiết nhà"
      className="space-y-5"
    >
      <div className="space-y-3 pb-2">
        <Skeleton className="h-4 w-44" />
        <div className="flex items-center gap-3">
          <Skeleton rounded="lg" className="size-10 shrink-0" />
          <Skeleton rounded="lg" className="h-7 w-64 max-w-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton rounded="full" className="h-6 w-24" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <Skeleton rounded="lg" className="h-8 w-28" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton
            rounded="lg"
            className="aspect-[16/10] sm:col-span-2 lg:col-span-2 lg:row-span-2 lg:aspect-auto lg:min-h-[280px]"
          />
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton
              key={index}
              rounded="lg"
              className="aspect-[4/3]"
            />
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <InfoCardSkeleton itemCount={6} />
        <InfoCardSkeleton itemCount={6} />
      </div>

      <InfoCardSkeleton itemCount={6} />
    </div>
  );
}
