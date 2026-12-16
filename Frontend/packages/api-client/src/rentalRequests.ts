import type { CursorPage, HouseRentalRequest, RentalRequest } from "@repo/types";
import type { ApiClient } from "./client";
import type { ListHouseRentalRequestsQuery } from "./landlordConsole";

export const createLandlordRentalRequestApi = (api: ApiClient) => ({
  list: (
    houseId: number,
    query: ListHouseRentalRequestsQuery = {},
  ) =>
    api.get<CursorPage<HouseRentalRequest>>(
      `/houses/${houseId}/rental-requests`,
      { params: query },
    ),

  confirm: (requestId: number) =>
    api
      .post<{ rentalRequest: RentalRequest }>(
        `/rental-requests/${requestId}/confirm`,
      )
      .then((data) => data.rentalRequest),

  reject: (requestId: number, rejectReason: string) =>
    api
      .post<{ rentalRequest: RentalRequest }>(
        `/rental-requests/${requestId}/reject`,
        { rejectReason },
      )
      .then((data) => data.rentalRequest),

  markViewed: (requestId: number) =>
    api
      .post<{ rentalRequest: RentalRequest }>(
        `/rental-requests/${requestId}/mark-viewed`,
      )
      .then((data) => data.rentalRequest),

  markNoShow: (requestId: number) =>
    api
      .post<{ rentalRequest: RentalRequest }>(
        `/rental-requests/${requestId}/mark-no-show`,
      )
      .then((data) => data.rentalRequest),
});

export type LandlordRentalRequestApi = ReturnType<
  typeof createLandlordRentalRequestApi
>;
