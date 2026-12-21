import type {
  CursorPage,
  DepositDetail,
  DepositRefundTransfer,
  DepositStatusCounts,
  HouseDeposit,
  TransferMethod,
} from "@repo/types";
import type { ApiClient } from "./client";
import type { ListHouseDepositsQuery } from "./landlordConsole";
import type { CreateHouseDepositInput } from "./lease";

export interface ForfeitDepositInput {
  forfeitedAmount: string;
  refundReason: string;
}

export interface CreateRefundTransferInput {
  amount: string;
  transferMethod: TransferMethod;
  transferCode?: string;
  receiverAccount?: string;
  note?: string;
}

export interface UpdateRefundTransferInput {
  status: "success" | "failed";
  confirmedAt?: string;
  note?: string;
}

export interface UpdateRefundTransferResult {
  transfer: DepositRefundTransfer;
  deposit: DepositDetail;
}

export const createLandlordDepositApi = (api: ApiClient) => ({
  list: (houseId: number, query: ListHouseDepositsQuery = {}) =>
    api.get<CursorPage<HouseDeposit>>(`/houses/${houseId}/deposits`, {
      params: query,
    }),

  counts: (houseId: number) =>
    api
      .get<{ counts: DepositStatusCounts }>(`/houses/${houseId}/deposits/counts`)
      .then((data) => data.counts),

  get: (depositId: number) =>
    api
      .get<{ deposit: DepositDetail }>(`/deposits/${depositId}`)
      .then((data) => data.deposit),

  createForHouse: (houseId: number, input: CreateHouseDepositInput) =>
    api
      .post<{ deposit: DepositDetail }>(`/houses/${houseId}/deposits`, input)
      .then((data) => data.deposit),

  cancel: (depositId: number) =>
    api
      .post<{ deposit: DepositDetail }>(`/deposits/${depositId}/cancel`)
      .then((data) => data.deposit),

  forfeit: (depositId: number, input: ForfeitDepositInput) =>
    api
      .post<{ deposit: DepositDetail }>(
        `/deposits/${depositId}/forfeit`,
        input,
      )
      .then((data) => data.deposit),

  createRefundTransfer: (
    depositId: number,
    input: CreateRefundTransferInput,
    idempotencyKey: string,
  ) =>
    api.post<DepositRefundTransfer>(
      `/deposits/${depositId}/refund-transfers`,
      input,
      { idempotencyKey },
    ),

  updateRefundTransfer: (
    transferId: number,
    input: UpdateRefundTransferInput,
  ) =>
    api.patch<UpdateRefundTransferResult>(
      `/refund-transfers/${transferId}`,
      input,
    ),
});

export type LandlordDepositApi = ReturnType<typeof createLandlordDepositApi>;
