import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import type { HouseSearchResult } from "@repo/types";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { SearchExperience } from "@/components/search/search-experience";
import { getAmenities, getRegions } from "@/lib/public-data";
import { fetchHouseSearch } from "@/lib/search-data";
import {
  parseSearchFilters,
  searchQueryKey,
  toApiQuery,
} from "@/lib/search-filters";

type SearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

const SKELETON_KEYS = [0, 1, 2, 3, 4, 5];
const FILTER_SKELETON_KEYS = [0, 1, 2, 3];

export async function SearchScreen({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const filters = parseSearchFilters(params);

  const [amenitiesResult, regionsResult, firstPage] = await Promise.all([
    getAmenities(),
    getRegions(),
    fetchHouseSearch(toApiQuery(filters)).catch(() => null),
  ]);

  const queryClient = new QueryClient();

  if (firstPage !== null) {
    queryClient.setQueryData<InfiniteData<HouseSearchResult, string | null>>(
      searchQueryKey(filters),
      {
        pages: [firstPage],
        pageParams: [null],
      },
    );
  }

  return (
    <Container className="py-6 lg:py-10">
      <Breadcrumb
        items={[
          { label: "Trang chủ", href: "/" },
          { label: "Tìm phòng" },
        ]}
        className="mb-4"
      />
      <PageHeader
        title="Tìm phòng trọ"
        description="Lọc theo khu vực, giá và tiện ích để tìm nơi ở phù hợp với bạn."
      />

      <HydrationBoundary state={dehydrate(queryClient)}>
        <SearchExperience
          initialFilters={filters}
          amenities={amenitiesResult.ok ? amenitiesResult.data : []}
          regions={regionsResult.ok ? regionsResult.data : { provinces: [] }}
        />
      </HydrationBoundary>
    </Container>
  );
}

export function SearchScreenSkeleton() {
  return (
    <Container className="py-6 lg:py-10">
      <div className="mb-4 h-4 w-36 animate-pulse rounded bg-muted" />
      <div className="mb-6">
        <div className="h-8 w-52 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
        <div className="hidden rounded-2xl border border-border bg-surface-raised p-5 lg:block">
          <div className="space-y-4">
            {FILTER_SKELETON_KEYS.map((key) => (
              <div
                key={key}
                className="h-24 animate-pulse rounded-lg bg-muted"
              />
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="h-16 animate-pulse rounded-2xl bg-muted" />
          <div className="space-y-4">
            {SKELETON_KEYS.map((key) => (
              <SkeletonCard key={key} variant="search" />
            ))}
          </div>
        </div>
      </div>
    </Container>
  );
}
