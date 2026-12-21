import type {
  Bill,
  BillStatus,
  CursorPage,
  DepositStatus,
  House,
  HouseDeposit,
  HouseListingStatus,
  HouseMaintenanceRequest,
  HouseReceivables,
  HouseRentalRequest,
  MaintenancePriority,
  MaintenanceStatus,
  Payment,
  PaymentStatus,
  RentalRequestStatus,
  Room,
  RoomStatus,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface ListLandlordHousesQuery {
  page?: number;
  limit?: number;
  search?: string;
  listingStatus?: HouseListingStatus;
  provinceName?: string;
}

export interface ListHouseRoomsQuery {
  page?: number;
  limit?: number;
  status?: RoomStatus;
  search?: string;
}

export interface ListHouseBillsQuery {
  page?: number;
  limit?: number;
  status?: BillStatus;
  contractId?: number;
  month?: number;
  year?: number;
}

export interface ListHousePaymentsQuery {
  cursor?: string;
  limit?: number;
  status?: PaymentStatus;
}

export interface ListHouseRentalRequestsQuery {
  cursor?: string;
  limit?: number;
  status?: RentalRequestStatus;
  from?: string;
  to?: string;
}

export interface ListHouseDepositsQuery {
  cursor?: string;
  limit?: number;
  status?: DepositStatus;
}

export interface ListHouseMaintenanceQuery {
  page?: number;
  limit?: number;
  status?: MaintenanceStatus;
  priority?: MaintenancePriority;
}

export interface ListHouseReceivablesQuery {
  page?: number;
  limit?: number;
}

export const createLandlordConsoleApi = (api: ApiClient) => ({
  listHouses: (query: ListLandlordHousesQuery = {}) =>
    api.paginated<House>({
      method: "GET",
      url: "/landlord/houses",
      params: query,
    }),

  listHouseRooms: (houseId: number, query: ListHouseRoomsQuery = {}) =>
    api.paginated<Room>({
      method: "GET",
      url: `/landlord/houses/${houseId}/rooms`,
      params: query,
    }),

  listHouseBills: (houseId: number, query: ListHouseBillsQuery = {}) =>
    api.paginated<Bill>({
      method: "GET",
      url: `/houses/${houseId}/bills`,
      params: query,
    }),

  listHousePayments: (houseId: number, query: ListHousePaymentsQuery = {}) =>
    api.get<CursorPage<Payment>>(`/houses/${houseId}/payments`, {
      params: query,
    }),

  listHouseReceivables: (
    houseId: number,
    query: ListHouseReceivablesQuery = {},
  ) =>
    api.get<HouseReceivables>(`/houses/${houseId}/receivables`, {
      params: query,
    }),

  listHouseRentalRequests: (
    houseId: number,
    query: ListHouseRentalRequestsQuery = {},
  ) =>
    api.get<CursorPage<HouseRentalRequest>>(
      `/houses/${houseId}/rental-requests`,
      { params: query },
    ),

  listHouseDeposits: (houseId: number, query: ListHouseDepositsQuery = {}) =>
    api.get<CursorPage<HouseDeposit>>(`/houses/${houseId}/deposits`, {
      params: query,
    }),

  listHouseMaintenanceRequests: (
    houseId: number,
    query: ListHouseMaintenanceQuery = {},
  ) =>
    api.paginated<HouseMaintenanceRequest>({
      method: "GET",
      url: `/houses/${houseId}/maintenance-requests`,
      params: query,
    }),
});

export type LandlordConsoleApi = ReturnType<typeof createLandlordConsoleApi>;
