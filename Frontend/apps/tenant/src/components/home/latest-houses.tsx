import { House } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/data/empty-state";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { RetryButton } from "@/components/home/retry-button";
import { PropertyCard } from "@/components/property/property-card";
import { Button } from "@/components/ui/button";
import { getLatestHouses } from "@/lib/public-data";
import { cn } from "@/lib/utils";

export function LatestHousesSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
      {[0, 1, 2].map((key) => (
        <SkeletonCard key={key} variant="property" />
      ))}
    </div>
  );
}

export async function LatestHousesGrid() {
  const result = await getLatestHouses(6);

  if (!result.ok) {
    return (
      <Alert variant="warning" title="Chưa tải được danh sách nhà">
        <div className="flex flex-wrap items-center gap-3">
          <span>Kết nối đang gián đoạn. Bạn vẫn có thể tìm phòng theo bộ lọc.</span>
          <RetryButton />
        </div>
      </Alert>
    );
  }

  if (result.data.length === 0) {
    return (
      <EmptyState
        icon={<House className="size-6" aria-hidden />}
        title="Chưa có tin mới"
        description="Các chỗ ở mới sẽ xuất hiện tại đây. Trong lúc chờ, hãy khám phá toàn bộ phòng đang cho thuê."
        action={
          <Button nativeButton={false} render={<Link href="/tim-phong" />}>
            Xem tất cả phòng
          </Button>
        }
      />
    );
  }

  const count = result.data.length;
  const layout =
    count >= 3
      ? "sm:grid-cols-2 lg:grid-cols-3"
      : count === 2
        ? "sm:grid-cols-2"
        : "sm:max-w-md sm:mx-auto";

  return (
    <div
      className={cn(
        "-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 no-scrollbar sm:mx-0 sm:grid sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0",
        layout,
      )}
    >
      {result.data.map((house) => (
        <PropertyCard
          key={house.id}
          house={house}
          className="min-w-[80%] snap-start sm:min-w-0"
        />
      ))}
    </div>
  );
}
