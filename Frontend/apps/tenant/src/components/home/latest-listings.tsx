import { ChevronLeft, ChevronRight, Megaphone } from "lucide-react";
import Link from "next/link";
import { buildPaginationRange } from "@repo/ui/pagination";
import { EmptyState } from "@/components/data/empty-state";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Alert } from "@/components/feedback/alert";
import { RetryButton } from "@/components/home/retry-button";
import { ListingCard } from "@/components/marketplace/listing-card";
import { Button } from "@/components/ui/button";
import { getFeaturedVipListings } from "@/lib/listing-data";
import { cn } from "@/lib/utils";

const FEATURED_PAGE_SIZE = 9;

const featuredHref = (page: number): string =>
  page <= 1
    ? "/#home-listings-title"
    : `/?vipPage=${page}#home-listings-title`;

export function LatestListingsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((key) => (
        <SkeletonCard key={key} variant="property" />
      ))}
    </div>
  );
}

export async function LatestListingsGrid({ page = 1 }: { page?: number }) {
  const result = await getFeaturedVipListings(page, FEATURED_PAGE_SIZE);

  if (!result.ok) {
    return (
      <Alert variant="warning" title="Chưa tải được danh sách tin đăng">
        <div className="flex flex-wrap items-center gap-3">
          <span>Kết nối đang gián đoạn. Bạn vẫn có thể xem toàn bộ tin đăng.</span>
          <RetryButton />
        </div>
      </Alert>
    );
  }

  const { items, pagination } = result.data;

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Megaphone className="size-6" aria-hidden />}
        title="Chưa có tin VIP"
        description="Các tin VIP nổi bật sẽ xuất hiện tại đây. Bạn có phòng trống? Hãy đăng tin để tiếp cận người thuê."
        action={
          <Button nativeButton={false} render={<Link href="/dang-tin" />}>
            Đăng tin cho thuê
          </Button>
        }
      />
    );
  }

  const currentPage = pagination.page;
  const totalPages = pagination.totalPages;

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
        {items.map((listing, index) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            priority={index < 3}
          />
        ))}
      </div>

      {totalPages > 1 && (
        <nav
          aria-label="Phân trang tin VIP"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          <Link
            aria-disabled={currentPage <= 1}
            href={featuredHref(Math.max(1, currentPage - 1))}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm",
              currentPage <= 1
                ? "pointer-events-none opacity-40"
                : "hover:border-primary/40",
            )}
          >
            <ChevronLeft className="size-4" aria-hidden />
            Trước
          </Link>

          {buildPaginationRange(currentPage, totalPages).map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                aria-hidden
                className="px-2 text-sm text-muted-foreground"
              >
                …
              </span>
            ) : (
              <Link
                key={item}
                href={featuredHref(item)}
                aria-current={item === currentPage ? "page" : undefined}
                className={cn(
                  "min-w-9 rounded-lg border px-3 py-2 text-center text-sm",
                  item === currentPage
                    ? "border-primary bg-primary font-semibold text-primary-foreground"
                    : "border-border hover:border-primary/40",
                )}
              >
                {item}
              </Link>
            ),
          )}

          <Link
            aria-disabled={currentPage >= totalPages}
            href={featuredHref(Math.min(totalPages, currentPage + 1))}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm",
              currentPage >= totalPages
                ? "pointer-events-none opacity-40"
                : "hover:border-primary/40",
            )}
          >
            Sau
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </nav>
      )}
    </div>
  );
}
