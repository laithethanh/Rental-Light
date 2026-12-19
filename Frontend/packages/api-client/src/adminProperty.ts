import type { House, HouseDetail } from "@repo/types";
import type { ApiClient } from "./client";

export const createAdminPropertyApi = (api: ApiClient) => ({
  listHouses: (query: {
    page?: number;
    limit?: number;
    search?: string;
    listingStatus?: string;
    provinceName?: string;
  }) =>
    api.paginated<House>({
      method: "GET",
      url: "/admin/houses",
      params: query,
    }),
  listPendingHouses: (query: {
    page?: number;
    limit?: number;
    search?: string;
    provinceName?: string;
  }) =>
    api.paginated<House>({
      method: "GET",
      url: "/admin/houses/pending-review",
      params: query,
    }),
  getHouse: (houseId: number) =>
    api.get<HouseDetail>(`/admin/houses/${houseId}`),
  approveHouse: async (houseId: number): Promise<House> => {
    const response = await api.post<{ house: House }>(
      `/admin/houses/${houseId}/approve`,
    );

    return response.house;
  },
  rejectHouse: async (houseId: number, rejectReason: string): Promise<House> => {
    const response = await api.post<{ house: House }>(
      `/admin/houses/${houseId}/reject`,
      { rejectReason },
    );

    return response.house;
  },
  hideHouse: async (
    houseId: number,
    reason?: string | null,
  ): Promise<House> => {
    const response = await api.post<{ house: House }>(
      `/admin/houses/${houseId}/hide`,
      { reason: reason ?? null },
    );

    return response.house;
  },
  restoreHouse: async (houseId: number): Promise<House> => {
    const response = await api.post<{ house: House }>(
      `/admin/houses/${houseId}/restore`,
    );

    return response.house;
  },
});

export type AdminPropertyApi = ReturnType<typeof createAdminPropertyApi>;
