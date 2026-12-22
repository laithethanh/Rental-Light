import type {
  ListingCard,
  ListingCategory,
  ListingDetail,
  ListingPackageCatalog,
  ListingSearchQuery,
  PublicReview,
  ReviewSummary,
} from "@repo/types";
import { cacheLife } from "next/cache";
import { API_BASE_URL, type LoadResult } from "@/lib/public-data";

export { LISTING_CATEGORY_META, categoryLabel } from "@/lib/listing-categories";

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface Envelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
  pagination?: Pagination;
  summary?: ReviewSummary;
}

async function requestEnvelope<T>(
  path: string,
  init?: RequestInit,
): Promise<Envelope<T>> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Accept: "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
    ...init,
  });

  return (await response.json()) as Envelope<T>;
}

export interface ListingSearchResult {
  items: ListingCard[];
  pagination: Pagination;
}

export async function searchListings(
  query: ListingSearchQuery,
): Promise<ListingSearchResult> {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "") continue;

    if (Array.isArray(value)) {
      if (value.length > 0) params.set(key, value.join(","));
      continue;
    }

    params.set(key, String(value));
  }

  const search = params.toString();
  const body = await requestEnvelope<ListingCard[]>(
    `/public/listings${search === "" ? "" : `?${search}`}`,
  );

  if (body.success !== true || body.data === undefined) {
    throw new Error(body.message ?? "Không tải được danh sách tin đăng.");
  }

  return {
    items: body.data,
    pagination: body.pagination ?? {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      total: body.data.length,
      totalPages: 1,
    },
  };
}

export async function getFeaturedVipListings(
  page = 1,
  limit = 9,
): Promise<LoadResult<ListingSearchResult>> {
  "use cache";
  cacheLife("minutes");

  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      sort: "vip",
      tier: "vip",
      excludeExpired: "true",
    });
    const response = await fetch(
      `${API_BASE_URL}/public/listings?${params.toString()}`,
      { headers: { Accept: "application/json" } },
    );

    if (!response.ok) {
      return { ok: false };
    }

    const body = (await response.json()) as Envelope<ListingCard[]>;

    if (body.success !== true || body.data === undefined) {
      return { ok: false };
    }

    return {
      ok: true,
      data: {
        items: body.data,
        pagination: body.pagination ?? {
          page,
          limit,
          total: body.data.length,
          totalPages: 1,
        },
      },
    };
  } catch {
    return { ok: false };
  }
}

export async function getSimilarListings(
  slug: string,
  page = 1,
  limit = 9,
): Promise<LoadResult<ListingSearchResult>> {
  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    const body = await requestEnvelope<ListingCard[]>(
      `/public/listings/${encodeURIComponent(slug)}/similar?${params.toString()}`,
    );

    if (body.success !== true || body.data === undefined) {
      return { ok: false };
    }

    return {
      ok: true,
      data: {
        items: body.data,
        pagination: body.pagination ?? {
          page,
          limit,
          total: body.data.length,
          totalPages: 1,
        },
      },
    };
  } catch {
    return { ok: false };
  }
}

export interface PublicListingReviewsResult {
  items: PublicReview[];
  summary: ReviewSummary;
  pagination: Pagination;
}

export async function getPublicListingReviews(
  slug: string,
  page = 1,
  limit = 5,
): Promise<PublicListingReviewsResult> {
  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    const body = await requestEnvelope<PublicReview[]>(
      `/public/listings/${encodeURIComponent(slug)}/reviews?${params.toString()}`,
    );

    return {
      items: body.data ?? [],
      summary: body.summary ?? { averageRating: 0, reviewCount: 0 },
      pagination: body.pagination ?? {
        page,
        limit,
        total: body.data?.length ?? 0,
        totalPages: 1,
      },
    };
  } catch {
    return {
      items: [],
      summary: { averageRating: 0, reviewCount: 0 },
      pagination: { page, limit, total: 0, totalPages: 1 },
    };
  }
}

export async function getListingDetail(slug: string): Promise<ListingDetail | null> {
  const body = await requestEnvelope<ListingDetail>(
    `/public/listings/${encodeURIComponent(slug)}`,
  );

  if (body.success !== true || body.data === undefined) {
    return null;
  }

  return body.data;
}

export async function getListingPackages(
  category?: ListingCategory,
): Promise<ListingPackageCatalog> {
  const body = await requestEnvelope<ListingPackageCatalog>(
    `/public/listing-packages${category === undefined ? "" : `?category=${category}`}`,
  );

  if (body.success !== true || body.data === undefined) {
    throw new Error(body.message ?? "Không tải được bảng giá.");
  }

  return body.data;
}
