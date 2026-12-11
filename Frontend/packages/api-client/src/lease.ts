import type {
  ContractDetail,
  ContractSummary,
  CursorPage,
  Deposit,
  DepositDetail,
  DepositStatus,
  MoveOutRequest,
  PaginatedItems,
  RentalRequest,
  RentalRequestStatus,
  Settlement,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface CreateRentalRequestInput {
  appointmentDate: string;
  quantityPeople: number;
  expectedMoveInDate?: string;
  note?: string;
}

export interface CreateRoomDepositInput {
  rentalRequestId?: number;
}

export interface CreateHouseDepositInput {
  roomId: number;
  phone: string;
  rentalRequestId?: number;
}

export interface CreateMoveOutRequestInput {
  expectedMoveOutDate: string;
  reason?: string;
}

export interface ListRentalRequestsQuery {
  cursor?: string;
  limit?: number;
  status?: RentalRequestStatus;
}

export interface ListDepositsQuery {
  cursor?: string;
  limit?: number;
  status?: DepositStatus;
}

export interface ListContractsQuery {
  page?: number;
  limit?: number;
  status?: string;
}

export const createRentalRequestApi = (api: ApiClient) => ({
  create: (roomId: number, input: CreateRentalRequestInput) =>
    api
      .post<{ rentalRequest: RentalRequest }>(
        `/rooms/${roomId}/rental-requests`,
        input,
      )
      .then((data) => data.rentalRequest),
  listMine: (query: ListRentalRequestsQuery = {}) =>
    api.get<CursorPage<RentalRequest>>("/me/rental-requests", { params: query }),
  cancel: (requestId: number) =>
    api
      .post<{ rentalRequest: RentalRequest }>(`/rental-requests/${requestId}/cancel`)
      .then((data) => data.rentalRequest),
});

export const createDepositApi = (api: ApiClient) => ({
  createForRoom: (roomId: number, input: CreateRoomDepositInput = {}) =>
    api
      .post<{ deposit: DepositDetail }>(`/rooms/${roomId}/deposits`, input)
      .then((data) => data.deposit),
  createForHouse: (houseId: number, input: CreateHouseDepositInput) =>
    api
      .post<{ deposit: DepositDetail }>(`/houses/${houseId}/deposits`, input)
      .then((data) => data.deposit),
  listMine: (query: ListDepositsQuery = {}) =>
    api.get<CursorPage<Deposit>>("/me/deposits", { params: query }),
  get: (depositId: number) =>
    api
      .get<{ deposit: DepositDetail }>(`/deposits/${depositId}`)
      .then((data) => data.deposit),
  cancel: (depositId: number) =>
    api
      .post<{ deposit: DepositDetail }>(`/deposits/${depositId}/cancel`)
      .then((data) => data.deposit),
});

export const createContractApi = (api: ApiClient) => ({
  listMine: (query: ListContractsQuery = {}) =>
    api.paginated<ContractSummary>({ method: "GET", url: "/contracts", params: query }),
  get: (contractId: number) =>
    api.get<ContractDetail>(`/contracts/${contractId}`),
  getSettlement: (contractId: number) =>
    api.get<{ settlement: Settlement | null }>(`/contracts/${contractId}/settlement`),
});

export const createMoveOutApi = (api: ApiClient) => ({
  list: (contractId: number) =>
    api.get<MoveOutRequest[]>(`/contracts/${contractId}/move-out-requests`),
  create: (contractId: number, input: CreateMoveOutRequestInput) =>
    api.post<MoveOutRequest>(
      `/contracts/${contractId}/move-out-requests`,
      input,
    ),
  cancel: (requestId: number) =>
    api.post<unknown>(`/move-out-requests/${requestId}/cancel`),
});

export type RentalRequestApi = ReturnType<typeof createRentalRequestApi>;
export type DepositApi = ReturnType<typeof createDepositApi>;
export type ContractApi = ReturnType<typeof createContractApi>;
export type MoveOutApi = ReturnType<typeof createMoveOutApi>;

export type { PaginatedItems };
