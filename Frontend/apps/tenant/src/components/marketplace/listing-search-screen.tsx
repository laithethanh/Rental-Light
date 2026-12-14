import Link from "next/link";
import { buildPaginationRange } from "@repo/ui/pagination";
import { ListingCard } from "@/components/marketplace/listing-card";
import { ListingFilterExperience } from "@/components/marketplace/listing-filter-experience";
import { searchListings } from "@/lib/listing-data";
import { getAmenities, getRegions } from "@/lib/public-data";
import {
  LISTINGS_PAGE_SIZE,
  buildSearchPath,
  parseSearchFilters,
  toListingApiQuery,
  type SearchFilters,
} from "@/lib/search-filters";
import { cn } from "@/lib/utils";

type SearchParams = Record<string, string | string[] | undefined>;

const readPage = (params: SearchParams): number => {
  const raw = params.page;
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 1;
};

const listingHref = (filters: SearchFilters, page: number): string => {
  const base = buildSearchPath(filters, "listings");

  if (page <= 1) {
    return base;
  }

  return `${base}${base.includes("?") ? "&" : "?"}page=${page}`;
};

export async function ListingSearchScreen({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filters = parseSearchFilters(params, "listings");
  const page = readPage(params);

  const [amenitiesResult, regionsResult, result] = await Promise.all([
    getAmenities(),
    getRegions(),
    searchListings(toListingApiQuery(filters, page)).catch(() => null),
  ]);

  const total = result?.pagination.total ?? 0;
  const totalPages = result?.pagination.totalPages ?? 1;
  const failed = result === null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      <header className="mb-6 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Chợ tin cho thuê
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
          Tìm nơi ở vừa ý, nhanh hơn
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          Tin đăng đa dạng từ phòng trọ, ở ghép đến căn hộ dịch vụ. Liên hệ trực
          tiếp người đăng — không qua trung gian.
        </p>
      </header>

      <ListingFilterExperience
        initialFilters={filters}
        amenities={amenitiesResult.ok ? amenitiesResult.data : []}
        regions={regionsResult.ok ? regionsResult.data : { provinces: [] }}
      >
        {failed && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
            Không tải được danh sách tin đăng. Vui lòng thử lại sau.
          </div>
        )}

        {!failed && result.items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-surface-raised p-12 text-center">
            <p className="text-lg font-semibold text-foreground">
              Chưa có tin phù hợp
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Thử mở rộng khoảng giá hoặc bỏ bớt bộ lọc để xem thêm tin.
            </p>
          </div>
        )}

        {!failed && result.items.length > 0 && (
          <>
            <p className="mb-4 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">
                {total.toLocaleString("vi-VN")}
              </span>{" "}
              tin đang hiển thị
            </p>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {result.items.map((listing, index) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  priority={index < 3}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Phân trang"
                className="mt-10 flex flex-wrap items-center justify-center gap-2"
              >
                <Link
                  aria-disabled={page <= 1}
                  href={listingHref(filters, Math.max(1, page - 1))}
                  className={cn(
                    "rounded-lg border border-border px-3 py-2 text-sm",
                    page <= 1
                      ? "pointer-events-none opacity-40"
                      : "hover:border-primary/40",
                  )}
                >
                  Trước
                </Link>

                {buildPaginationRange(page, totalPages).map((item, index) =>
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
                      href={listingHref(filters, item)}
                      aria-current={item === page ? "page" : undefined}
                      className={cn(
                        "min-w-9 rounded-lg border px-3 py-2 text-center text-sm",
                        item === page
                          ? "border-primary bg-primary font-semibold text-primary-foreground"
                          : "border-border hover:border-primary/40",
                      )}
                    >
                      {item}
                    </Link>
                  ),
                )}

                <Link
                  aria-disabled={page >= totalPages}
                  href={listingHref(filters, Math.min(totalPages, page + 1))}
                  className={cn(
                    "rounded-lg border border-border px-3 py-2 text-sm",
                    page >= totalPages
                      ? "pointer-events-none opacity-40"
                      : "hover:border-primary/40",
                  )}
                >
                  Sau
                </Link>
              </nav>
            )}
          </>
        )}
      </ListingFilterExperience>

      <p className="mt-10 text-xs text-muted-foreground">
        {LISTINGS_PAGE_SIZE} tin mỗi trang
      </p>
    </div>
  );
}
