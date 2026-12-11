import type {
  AmenityListItem,
  HouseDetail,
  HouseSearchResult,
  PublicSearchQuery,
  RegionCatalog,
  RoomDetail,
} from "@repo/types";
import type { ApiClient } from "./client";

const searchParams = (query: PublicSearchQuery) => {
  const { amenities, ...rest } = query;

  return {
    ...rest,
    ...(amenities !== undefined && amenities.length > 0
      ? { amenities: amenities.join(",") }
      : {}),
  };
};

export const createPublicApi = (api: ApiClient) => ({
  searchHouses: (query: PublicSearchQuery = {}) =>
    api.get<HouseSearchResult>("/public/houses", {
      params: searchParams(query),
    }),
  getHouse: (slug: string) =>
    api.get<HouseDetail>(`/public/houses/${encodeURIComponent(slug)}`),
  getRoom: (roomId: number) => api.get<RoomDetail>(`/public/rooms/${roomId}`),
  listAmenities: () =>
    api.get<{ amenities: AmenityListItem[] }>("/public/amenities"),
  listRegions: () => api.get<RegionCatalog>("/public/regions"),
});

export type PublicApi = ReturnType<typeof createPublicApi>;
