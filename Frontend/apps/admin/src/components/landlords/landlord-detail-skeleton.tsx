import { Skeleton } from "@repo/ui";

function SectionSkeleton({
  itemCount,
  media = false,
}: {
  itemCount: number;
  media?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-2 h-3 w-56 max-w-full" />
      {media ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton rounded="lg" className="aspect-[1.586/1] w-full" />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: itemCount }).map((_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32 max-w-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LandlordDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải chi tiết hồ sơ chủ trọ"
      className="space-y-5"
    >
      <div className="space-y-3 pb-2">
        <Skeleton className="h-4 w-48" />
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton rounded="lg" className="h-8 w-64 max-w-full" />
          <Skeleton rounded="full" className="h-6 w-28" />
        </div>
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionSkeleton itemCount={10} />
        <SectionSkeleton itemCount={0} media />
      </div>

      <SectionSkeleton itemCount={6} />

      <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-36" />
        <div className="mt-5 space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex gap-3">
              <Skeleton rounded="full" className="mt-1 size-2.5 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-48 max-w-full" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
