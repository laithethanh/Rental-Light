import type {
  ListingCard,
  ListingCategory,
  ListingDetail,
  ListingPackageCatalog,
  ListingSearchQuery,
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

export async function getLatestListings(
  limit = 6,
): Promise<LoadResult<ListingCard[]>> {
  "use cache";
  cacheLife("minutes");

  try {
    const params = new URLSearchParams({
      page: "1",
      limit: String(Math.min(limit * 3, 50)),
      sort: "vip",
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
      data: body.data.filter((listing) => !listing.expired).slice(0, limit),
    };
  } catch {
    return { ok: false };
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
