import type { ApiClient } from "@repo/api-client";

export interface House {
  id: number;
  landlordId: number;
  name: string;
  slug: string;
  address: string;
  wardName: string | null;
  districtName: string | null;
  provinceName: string;
  listingStatus: string;
  allowDirectPayment: boolean;
  defaultBankAccountId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface EffectivePermission {
  code: string;
  module: string;
  action: string;
  scopeType: "platform" | "self";
}

export interface MyPermissionsResponse {
  permissions: EffectivePermission[];
}

export interface LandlordProfileView {
  userId: number;
  displayName: string | null;
  taxCode: string | null;
  kycStatus: "pending" | "approved" | "rejected" | "suspended";
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewedAt: string | null;
  commissionPercent: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LandlordProfileResponse {
  profile: LandlordProfileView | null;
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
