import type { ApiClient } from "@repo/api-client";
import type { House, LandlordProfile } from "@repo/types";

export type { House } from "@repo/types";

export interface EffectivePermission {
  code: string;
  module: string;
  action: string;
  scopeType: "platform" | "self";
}

export interface MyPermissionsResponse {
  permissions: EffectivePermission[];
}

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

export const fetchMyPermissions = async (
  api: ApiClient,
): Promise<EffectivePermission[]> => {
  const result = await api.get<MyPermissionsResponse>("/me/permissions");
  return result.permissions;
};

export const fetchLandlordProfile = (
  api: ApiClient,
): Promise<LandlordProfileResponse> =>
  api.get<LandlordProfileResponse>("/landlord/profile");
