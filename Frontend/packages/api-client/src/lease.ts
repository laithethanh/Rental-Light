import type {
  ContractDetail,
  ContractOccupant,
  ContractRentChange,
  ContractSummary,
  CursorPage,
  Deposit,
  DepositDetail,
  DepositStatus,
  HandoverRecord,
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
  as?: "tenant" | "landlord";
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
    api
      .get<{ contract: ContractDetail }>(`/contracts/${contractId}`)
      .then((data) => data.contract),
  listOccupants: (contractId: number) =>
    api
      .get<{ occupants: ContractOccupant[] }>(
        `/contracts/${contractId}/occupants`,
      )
      .then((data) => data.occupants),
  listRentChanges: (contractId: number) =>
    api
      .get<{ rentChanges: ContractRentChange[] }>(
        `/contracts/${contractId}/rent-changes`,
      )
      .then((data) => data.rentChanges),
  listHandovers: (contractId: number) =>
    api
      .get<{ handovers: HandoverRecord[] }>(
        `/contracts/${contractId}/handovers`,
      )
      .then((data) => data.handovers),
  getSettlement: (contractId: number) =>
    api
      .get<{ settlement: Settlement | null }>(
        `/contracts/${contractId}/settlement`,
      )
      .then((data) => data.settlement),
});

export const createHandoverApi = (api: ApiClient) => ({
  sign: (handoverId: number) =>
    api
      .post<{ handover: HandoverRecord }>(`/handovers/${handoverId}/sign`)
      .then((data) => data.handover),
});

export const createMoveOutApi = (api: ApiClient) => ({
  list: (contractId: number) =>
    api
      .get<{ requests: MoveOutRequest[] }>(
        `/contracts/${contractId}/move-out-requests`,
      )
      .then((data) => data.requests),
  create: (contractId: number, input: CreateMoveOutRequestInput) =>
    api
      .post<{ request: MoveOutRequest }>(
        `/contracts/${contractId}/move-out-requests`,
        input,
      )
      .then((data) => data.request),
  cancel: (requestId: number) =>
    api
      .post<{ request: MoveOutRequest }>(
        `/move-out-requests/${requestId}/cancel`,
      )
      .then((data) => data.request),
});

export type RentalRequestApi = ReturnType<typeof createRentalRequestApi>;
export type DepositApi = ReturnType<typeof createDepositApi>;
export type ContractApi = ReturnType<typeof createContractApi>;
export type HandoverApi = ReturnType<typeof createHandoverApi>;
export type MoveOutApi = ReturnType<typeof createMoveOutApi>;

export type { PaginatedItems };
