import type { HouseSearchResult, PublicSearchQuery } from "@repo/types";
import { API_BASE_URL } from "@/lib/public-data";

interface SearchEnvelope {
  success?: boolean;
  message?: string;
  data?: HouseSearchResult;
}

export async function fetchHouseSearch(
  query: PublicSearchQuery,
): Promise<HouseSearchResult> {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) {
      continue;
    }

    params.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }

  const search = params.toString();
  const response = await fetch(
    `${API_BASE_URL}/public/houses${search === "" ? "" : `?${search}`}`,
    {
      headers: { Accept: "application/json" },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error("Không tải được danh sách nhà.");
  }

  const body = (await response.json()) as SearchEnvelope;

  if (body.success !== true || body.data === undefined) {
    throw new Error(body.message ?? "Không tải được danh sách nhà.");
  }

  return body.data;
}
