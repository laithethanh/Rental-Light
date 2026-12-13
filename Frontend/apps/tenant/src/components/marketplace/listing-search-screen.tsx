import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import type { ListingCategory, ListingSearchQuery } from "@repo/types";
import { ListingCard } from "@/components/marketplace/listing-card";
import {
  LISTING_CATEGORY_META,
  searchListings,
} from "@/lib/listing-data";
import { cn } from "@/lib/utils";

type SearchParams = Record<string, string | string[] | undefined>;

const readParam = (params: SearchParams, key: string): string | undefined => {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value;
};

const isCategory = (value: string | undefined): value is ListingCategory =>
  LISTING_CATEGORY_META.some((item) => item.value === value);

export const parseListingFilters = (params: SearchParams): ListingSearchQuery => {
  const page = Number(readParam(params, "page") ?? "1");
  const category = readParam(params, "category");
  const sortParam = readParam(params, "sort");
  const sort =
    sortParam === "price_asc" ||
    sortParam === "price_desc" ||
    sortParam === "vip" ||
    sortParam === "newest"
      ? sortParam
      : "newest";

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    limit: 18,
    q: readParam(params, "q"),
    category: isCategory(category) ? category : undefined,
    provinceName: readParam(params, "provinceName"),
    minPrice: readParam(params, "minPrice"),
    maxPrice: readParam(params, "maxPrice"),
    sort,
  };
};

const buildHref = (
  base: ListingSearchQuery,
  overrides: Partial<ListingSearchQuery>,
): string => {
  const merged: Record<string, string | number | undefined> = {
    q: base.q,
    category: base.category,
    provinceName: base.provinceName,
    minPrice: base.minPrice,
    maxPrice: base.maxPrice,
    sort: base.sort,
    ...overrides,
  };
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === "" || value === "newest") continue;
    params.set(key, String(value));
  }

  const search = params.toString();
  return `/tin-dang${search === "" ? "" : `?${search}`}`;
};

export async function ListingSearchScreen({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filters = parseListingFilters(params);
  let result: Awaited<ReturnType<typeof searchListings>> | null = null;
  let failed = false;

  try {
    result = await searchListings(filters);
  } catch {
    failed = true;
  }

  const total = result?.pagination.total ?? 0;
  const totalPages = result?.pagination.totalPages ?? 1;
  const page = filters.page ?? 1;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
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

      <form
        action="/tin-dang"
        method="get"
        className="mb-8 rounded-2xl border border-border bg-surface-raised p-4 shadow-card"
      >
        <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_auto]">
          <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
            <Search className="size-4 text-muted-foreground" aria-hidden />
            <span className="sr-only">Từ khóa</span>
            <input
              type="search"
              name="q"
              defaultValue={filters.q ?? ""}
              placeholder="Tìm theo tiêu đề, địa chỉ…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
            <span className="sr-only">Tỉnh thành</span>
            <input
              type="text"
              name="provinceName"
              defaultValue={filters.provinceName ?? ""}
              placeholder="Tỉnh / thành phố"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </label>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Lọc tin
          </button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            Giá từ (đ)
            <input
              type="number"
              name="minPrice"
              min={0}
              step={100000}
              defaultValue={filters.minPrice ?? ""}
              className="mt-1 w-full bg-transparent text-sm font-medium text-foreground outline-none"
            />
          </label>
          <label className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            Giá đến (đ)
            <input
              type="number"
              name="maxPrice"
              min={0}
              step={100000}
              defaultValue={filters.maxPrice ?? ""}
              className="mt-1 w-full bg-transparent text-sm font-medium text-foreground outline-none"
            />
          </label>
          <label className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            Sắp xếp
            <select
              name="sort"
              defaultValue={filters.sort}
              className="mt-1 w-full bg-transparent text-sm font-medium text-foreground outline-none"
            >
              <option value="newest">Mới nhất</option>
              <option value="vip">Tin VIP trước</option>
              <option value="price_asc">Giá thấp đến cao</option>
              <option value="price_desc">Giá cao đến thấp</option>
            </select>
          </label>
        </div>

        {filters.category !== undefined && (
          <input type="hidden" name="category" value={filters.category} />
        )}
      </form>

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        <Link
          href={buildHref(filters, { category: undefined, page: 1 })}
          className={cn(
            "shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
            filters.category === undefined
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-surface-raised text-foreground hover:border-primary/40",
          )}
        >
          Tất cả
        </Link>
        {LISTING_CATEGORY_META.map((item) => (
          <Link
            key={item.value}
            href={buildHref(filters, { category: item.value, page: 1 })}
            className={cn(
              "shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
              filters.category === item.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface-raised text-foreground hover:border-primary/40",
            )}
          >
            {item.short}
          </Link>
        ))}
      </div>

      {failed && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
          Không tải được danh sách tin đăng. Vui lòng thử lại sau.
        </div>
      )}

      {!failed && result !== null && result.items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-surface-raised p-12 text-center">
          <p className="text-lg font-semibold text-foreground">
            Chưa có tin phù hợp
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Thử mở rộng khoảng giá hoặc bỏ bớt bộ lọc để xem thêm tin.
          </p>
        </div>
      )}

      {!failed && result !== null && result.items.length > 0 && (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{total}</span> tin
            đang hiển thị
          </p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
              className="mt-10 flex items-center justify-center gap-2"
            >
              <Link
                aria-disabled={page <= 1}
                href={buildHref(filters, { page: Math.max(1, page - 1) })}
                className={cn(
                  "rounded-lg border border-border px-3 py-2 text-sm",
                  page <= 1
                    ? "pointer-events-none opacity-40"
                    : "hover:border-primary/40",
                )}
              >
                Trước
              </Link>
              <span className="px-2 text-sm text-muted-foreground">
                Trang {page}/{totalPages}
              </span>
              <Link
                aria-disabled={page >= totalPages}
                href={buildHref(filters, {
                  page: Math.min(totalPages, page + 1),
                })}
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
    </div>
  );
}
