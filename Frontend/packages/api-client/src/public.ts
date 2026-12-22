import type {
  AmenityListItem,
  PublicAppSettings,
  RegionCatalog,
} from "@repo/types";
import type { ApiClient } from "./client";

export const createPublicApi = (api: ApiClient) => ({
  getSettings: () => api.get<PublicAppSettings>("/public/settings"),
  listAmenities: () =>
    api.get<{ amenities: AmenityListItem[] }>("/public/amenities"),
  listRegions: () => api.get<RegionCatalog>("/public/regions"),
});

export type PublicApi = ReturnType<typeof createPublicApi>;
