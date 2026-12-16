import type {
  ContractDetail,
  ContractOccupant,
  ContractOccupantInput,
  ContractRentChange,
  ContractStatus,
  ContractSummary,
  CreateContractInput,
  CreateHandoverInput,
  CreateRentChangeInput,
  CursorPage,
  Deposit,
  DepositDetail,
  DepositStatus,
  HandoverRecord,
  MoveOutOccupantInput,
  MoveOutRequest,
  PaginatedItems,
  RentalRequest,
  RentalRequestStatus,
  RejectMoveOutRequestInput,
  Settlement,
  SettlementInput,
  UpdateContractInput,
  UpdateContractOccupantInput,
  UpdateOccupantResidenceInput,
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
  status?: ContractStatus;
  as?: "tenant" | "landlord";
  houseId?: number;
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
  create: (houseId: number, input: CreateContractInput) =>
    api
      .post<{ contract: ContractDetail }>(`/houses/${houseId}/contracts`, input)
      .then((data) => data.contract),
  update: (contractId: number, input: UpdateContractInput) =>
    api
      .patch<{ contract: ContractDetail }>(`/contracts/${contractId}`, input)
      .then((data) => data.contract),
  get: (contractId: number) =>
    api
      .get<{ contract: ContractDetail }>(`/contracts/${contractId}`)
      .then((data) => data.contract),
  sendForSignature: (contractId: number) =>
    api
      .post<{ contract: ContractDetail }>(
        `/contracts/${contractId}/send-for-signature`,
      )
      .then((data) => data.contract),
  uploadSigned: (contractId: number, mediaId: number) =>
    api
      .post<{ contract: ContractDetail }>(`/contracts/${contractId}/upload-signed`, {
        contractPdfMediaId: mediaId,
      })
      .then((data) => data.contract),
  activate: (contractId: number) =>
    api
      .post<{ contract: ContractDetail }>(`/contracts/${contractId}/activate`)
      .then((data) => data.contract),
  cancel: (contractId: number, input: { reason?: string } = {}) =>
    api
      .post<{ contract: ContractDetail }>(`/contracts/${contractId}/cancel`, {
        terminationReason: input.reason,
      })
      .then((data) => data.contract),
  finish: (contractId: number) =>
    api
      .post<{ contract: ContractDetail }>(`/contracts/${contractId}/finish`)
      .then((data) => data.contract),
  terminate: (contractId: number, input: { reason?: string } = {}) =>
    api
      .post<{ contract: ContractDetail }>(`/contracts/${contractId}/terminate`, {
        terminationReason: input.reason,
      })
      .then((data) => data.contract),
  liquidate: (contractId: number, input: { note?: string } = {}) =>
    api
      .post<{ contract: ContractDetail }>(
        `/contracts/${contractId}/liquidate`,
        input,
      )
      .then((data) => data.contract),
  extend: (
    contractId: number,
    input: {
      endDate: string;
      newRent?: string;
      effectiveFrom?: string;
      reason?: string;
    },
  ) =>
    api
      .post<{ contract: ContractDetail }>(
        `/contracts/${contractId}/extend`,
        input,
      )
      .then((data) => data.contract),
  listOccupants: (contractId: number) =>
    api
      .get<{ occupants: ContractOccupant[] }>(
        `/contracts/${contractId}/occupants`,
      )
      .then((data) => data.occupants),
  addOccupant: (contractId: number, input: ContractOccupantInput) =>
    api
      .post<{ occupant: ContractOccupant | null }>(
        `/contracts/${contractId}/occupants`,
        input,
      )
      .then((data) => data.occupant),
  updateOccupant: (
    contractId: number,
    occupantId: number,
    input: UpdateContractOccupantInput,
  ) =>
    api
      .patch<{ occupant: ContractOccupant | null }>(
        `/contracts/${contractId}/occupants/${occupantId}`,
        input,
      )
      .then((data) => data.occupant),
  moveOutOccupant: (
    contractId: number,
    occupantId: number,
    input: MoveOutOccupantInput,
  ) =>
    api
      .post<{ occupant: ContractOccupant | null }>(
        `/contracts/${contractId}/occupants/${occupantId}/move-out`,
        input,
      )
      .then((data) => data.occupant),
  updateOccupantResidence: (
    contractId: number,
    occupantId: number,
    input: UpdateOccupantResidenceInput,
  ) =>
    api
      .patch<{ occupant: ContractOccupant | null }>(
        `/contracts/${contractId}/occupants/${occupantId}/residence`,
        input,
      )
      .then((data) => data.occupant),
  listRentChanges: (contractId: number) =>
    api
      .get<{ rentChanges: ContractRentChange[] }>(
        `/contracts/${contractId}/rent-changes`,
      )
      .then((data) => data.rentChanges),
  createRentChange: (contractId: number, input: CreateRentChangeInput) =>
    api
      .post<{ rentChange: ContractRentChange }>(
        `/contracts/${contractId}/rent-changes`,
        input,
      )
      .then((data) => data.rentChange),
  listHandovers: (contractId: number) =>
    api
      .get<{ handovers: HandoverRecord[] }>(
        `/contracts/${contractId}/handovers`,
      )
      .then((data) => data.handovers),
  createHandover: (contractId: number, input: CreateHandoverInput) =>
    api
      .post<{ handover: HandoverRecord }>(
        `/contracts/${contractId}/handovers`,
        input,
      )
      .then((data) => data.handover),
  getSettlement: (contractId: number) =>
    api
      .get<{ settlement: Settlement | null }>(
        `/contracts/${contractId}/settlement`,
      )
      .then((data) => data.settlement),
  createSettlement: (contractId: number, input: SettlementInput) =>
    api
      .post<{ settlement: Settlement }>(
        `/contracts/${contractId}/settlement`,
        input,
      )
      .then((data) => data.settlement),
  updateSettlement: (settlementId: number, input: SettlementInput) =>
    api
      .patch<{ settlement: Settlement }>(`/settlements/${settlementId}`, input)
      .then((data) => data.settlement),
  confirmSettlement: (settlementId: number) =>
    api
      .post<{ settlement: Settlement }>(
        `/settlements/${settlementId}/confirm`,
      )
      .then((data) => data.settlement),
  completeSettlement: (settlementId: number) =>
    api
      .post<{ settlement: Settlement }>(
        `/settlements/${settlementId}/complete`,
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
  approve: (requestId: number) =>
    api
      .post<{ request: MoveOutRequest }>(
        `/move-out-requests/${requestId}/approve`,
      )
      .then((data) => data.request),
  reject: (requestId: number, input: RejectMoveOutRequestInput) =>
    api
      .post<{ request: MoveOutRequest }>(
        `/move-out-requests/${requestId}/reject`,
        input,
      )
      .then((data) => data.request),
});

export type RentalRequestApi = ReturnType<typeof createRentalRequestApi>;
export type DepositApi = ReturnType<typeof createDepositApi>;
export type ContractApi = ReturnType<typeof createContractApi>;
export type HandoverApi = ReturnType<typeof createHandoverApi>;
export type MoveOutApi = ReturnType<typeof createMoveOutApi>;

export type { PaginatedItems };
