import type { ApiClient } from "@repo/api-client";
import type { House, LandlordProfile } from "@repo/types";

export type { EffectivePermission, House } from "@repo/types";

export type LandlordProfileView = LandlordProfile;

export interface LandlordProfileResponse {
  profile: LandlordProfile | null;
}

export const fetchLandlordHouses = async (api: ApiClient): Promise<House[]> => {
  const result = await api.paginated<House>({
    url: "/landlord/houses",
    params: { page: 1, limit: 100 },
  });

  return result.data;
};

export const fetchLandlordProfile = (
  api: ApiClient,
): Promise<LandlordProfileResponse> =>
  api.get<LandlordProfileResponse>("/landlord/profile");
