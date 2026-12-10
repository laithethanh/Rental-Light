"use client";

import { House } from "lucide-react";
import { useMemo } from "react";
import type { HouseCard } from "@repo/types";
import { EmptyState } from "@/components/data/empty-state";
import { LoadMore } from "@/components/data/load-more";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { PropertyCard } from "@/components/property/property-card";
import { Button } from "@/components/ui/button";
import { useHouseSearch } from "@/hooks/use-house-search";
import { hasActiveFilters, type SearchFilters } from "@/lib/search-filters";
import { cn } from "@/lib/utils";

interface SearchResultsProps {
  filters: SearchFilters;
  onClearFilters: () => void;
  className?: string;
}

const SKELETON_KEYS = [0, 1, 2, 3, 4, 5];

export function SearchResults({
  filters,
  onClearFilters,
  className,
}: SearchResultsProps) {
  const query = useHouseSearch(filters);

  const houses = useMemo(() => {
    const byId = new Map<number, HouseCard>();

    for (const page of query.data?.pages ?? []) {
      for (const house of page.items) {
        byId.set(house.id, house);
      }
    }

    return Array.from(byId.values());
  }, [query.data]);

  if (query.isPending) {
    return (
      <div className={cn("space-y-4", className)} aria-busy="true">
        <p
          role="status"
          aria-live="polite"
          className="text-sm text-muted-foreground"
        >
          Đang tìm nhà phù hợp…
        </p>
        <div className="space-y-4">
          {SKELETON_KEYS.map((key) => (
            <SkeletonCard key={key} variant="search" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError && houses.length === 0) {
    return (
      <div className={cn("space-y-4", className)}>
        <Alert variant="destructive" title="Không tải được kết quả">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {query.error instanceof Error
                ? query.error.message
                : "Kết nối đang gián đoạn. Vui lòng thử lại."}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9"
              onClick={() => {
                void query.refetch();
              }}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const countLabel = houses.length.toLocaleString("vi-VN");
  const resultLabel = query.hasNextPage
    ? `Đã hiển thị ${countLabel} nhà`
    : `Tìm thấy ${countLabel} nhà`;
  const statusLabel =
    query.isFetching && !query.isFetchingNextPage
      ? "Đang cập nhật kết quả…"
      : resultLabel;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p
          role="status"
          aria-live="polite"
          className="text-sm text-muted-foreground"
        >
          {statusLabel}
        </p>
        <p className="text-xs text-muted-foreground">Mới cập nhật trước</p>
      </div>

      {houses.length === 0 ? (
        <EmptyState
          icon={<House className="size-6" aria-hidden />}
          title="Chưa có nhà phù hợp"
          description={
            hasActiveFilters(filters)
              ? "Thử nới lỏng hoặc xoá bớt bộ lọc để xem thêm nhà."
              : "Hiện chưa có nhà nào được đăng. Hãy quay lại sau nhé."
          }
          action={
            hasActiveFilters(filters) ? (
              <Button type="button" onClick={onClearFilters}>
                Xoá lọc
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-4">
          {houses.map((house, index) => (
            <li key={house.id}>
              <PropertyCard
                house={house}
                orientation="responsive"
                showPaymentBadge
                priority={index === 0}
              />
            </li>
          ))}
        </ul>
      )}

      {houses.length > 0 && (
        <LoadMore
          hasMore={query.hasNextPage}
          loading={query.isFetchingNextPage}
          onLoadMore={() => {
            void query.fetchNextPage();
          }}
          endLabel="Bạn đã xem hết nhà phù hợp."
        />
      )}

      {query.isFetchNextPageError && (
        <Alert variant="destructive" title="Không tải thêm được">
          <div className="flex flex-wrap items-center gap-3">
            <span>Trang kế tiếp đang gặp sự cố. Thử lại nhé.</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9"
              onClick={() => {
                void query.fetchNextPage();
              }}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}
    </div>
  );
}
