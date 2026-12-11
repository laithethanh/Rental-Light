import type {
  AmenityListItem,
  HouseCard,
  HouseSearchResult,
  RegionCatalog,
} from "@repo/types";
import { cacheLife } from "next/cache";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api"
).replace(/\/+$/, "");

export type LoadResult<T> = { ok: true; data: T } | { ok: false };

interface Envelope<T> {
  success?: boolean;
  data?: T;
}

async function loadEnvelope<T>(path: string): Promise<LoadResult<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      return { ok: false };
    }

    const body = (await response.json()) as Envelope<T>;

    if (body.success !== true || body.data === undefined) {
      return { ok: false };
    }

    return { ok: true, data: body.data };
  } catch {
    return { ok: false };
  }
}

export async function getLatestHouses(limit = 6): Promise<LoadResult<HouseCard[]>> {
  "use cache";
  cacheLife("minutes");

  const result = await loadEnvelope<HouseSearchResult>(
    `/public/houses?limit=${limit}`,
  );

  if (!result.ok) {
    return { ok: false };
  }

  return { ok: true, data: result.data.items.slice(0, limit) };
}

export async function getPopularAmenities(
  limit = 8,
): Promise<LoadResult<AmenityListItem[]>> {
  "use cache";
  cacheLife("hours");

  const result = await loadEnvelope<{ amenities: AmenityListItem[] }>(
    "/public/amenities",
  );

  if (!result.ok) {
    return { ok: false };
  }

  return { ok: true, data: result.data.amenities.slice(0, limit) };
}

export async function getAmenities(): Promise<LoadResult<AmenityListItem[]>> {
  "use cache";
  cacheLife("hours");

  const result = await loadEnvelope<{ amenities: AmenityListItem[] }>(
    "/public/amenities",
  );

  if (!result.ok) {
    return { ok: false };
  }

  return { ok: true, data: result.data.amenities };
}

export async function getRegions(): Promise<LoadResult<RegionCatalog>> {
  "use cache";
  cacheLife("hours");

  const result = await loadEnvelope<RegionCatalog>("/public/regions");

  if (!result.ok) {
    return { ok: false };
  }

  return result;
}
