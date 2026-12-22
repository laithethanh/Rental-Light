import type {
  CreateLandlordPayoutInput,
  CreatePaymentRefundInput,
  LandlordPayout,
  LandlordPayoutDetail,
  LandlordPayoutStatus,
  PaymentRefund,
  PaymentRefundStatus,
  PayoutRecovery,
  PayoutRecoveryStatus,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface ListPaymentRefundsQuery {
  page?: number;
  limit?: number;
  status?: PaymentRefundStatus;
  paymentId?: number;
  landlordId?: number;
}

export interface ListPayoutsQuery {
  page?: number;
  limit?: number;
  status?: LandlordPayoutStatus;
  landlordId?: number;
}

export interface ListPayoutRecoveriesQuery {
  page?: number;
  limit?: number;
  status?: PayoutRecoveryStatus;
  landlordId?: number;
  payoutId?: number;
}

export interface ListMyPayoutRecoveriesQuery {
  page?: number;
  limit?: number;
  status?: PayoutRecoveryStatus;
  payoutId?: number;
}

export const createFinanceApi = (api: ApiClient) => ({
  listRefunds: (query: ListPaymentRefundsQuery = {}) =>
    api.paginated<PaymentRefund>({
      method: "GET",
      url: "/admin/payment-refunds",
      params: query,
    }),
  getRefund: async (refundId: number): Promise<PaymentRefund> => {
    const response = await api.get<{ refund: PaymentRefund }>(
      `/admin/payment-refunds/${refundId}`,
    );

    return response.refund;
  },
  createRefund: async (
    input: CreatePaymentRefundInput,
    idempotencyKey: string,
  ): Promise<{ refund: PaymentRefund; replayed: boolean }> =>
    api.post<{ refund: PaymentRefund; replayed: boolean }>(
      "/admin/payment-refunds",
      input,
      { idempotencyKey },
    ),
  updateRefundStatus: async (
    refundId: number,
    input: { status: "processing" | "success" | "failed" | "canceled"; note?: string },
  ): Promise<PaymentRefund> => {
    const response = await api.patch<{ refund: PaymentRefund }>(
      `/admin/payment-refunds/${refundId}/status`,
      input,
    );

    return response.refund;
  },
  listPayouts: (query: ListPayoutsQuery = {}) =>
    api.paginated<LandlordPayout>({
      method: "GET",
      url: "/admin/payouts",
      params: query,
    }),
  getPayout: async (payoutId: number): Promise<LandlordPayoutDetail> => {
    const response = await api.get<{ payout: LandlordPayoutDetail }>(
      `/admin/payouts/${payoutId}`,
    );

    return response.payout;
  },
  createPayout: async (
    landlordId: number,
    input: CreateLandlordPayoutInput,
    idempotencyKey: string,
  ): Promise<{ payout: LandlordPayoutDetail; replayed: boolean }> =>
    api.post<{ payout: LandlordPayoutDetail; replayed: boolean }>(
      `/admin/landlords/${landlordId}/payouts`,
      input,
      { idempotencyKey },
    ),
  updatePayoutStatus: async (
    payoutId: number,
    input: {
      status: "processing" | "paid" | "failed" | "canceled" | "pending";
      note?: string;
    },
  ): Promise<LandlordPayoutDetail> => {
    const response = await api.patch<{ payout: LandlordPayoutDetail }>(
      `/admin/payouts/${payoutId}/status`,
      input,
    );

    return response.payout;
  },
  listRecoveries: (query: ListPayoutRecoveriesQuery = {}) =>
    api.paginated<PayoutRecovery>({
      method: "GET",
      url: "/admin/payout-recoveries",
      params: query,
    }),
  getRecovery: async (recoveryId: number): Promise<PayoutRecovery> => {
    const response = await api.get<{ recovery: PayoutRecovery }>(
      `/admin/payout-recoveries/${recoveryId}`,
    );

    return response.recovery;
  },
  updateRecoveryStatus: async (
    recoveryId: number,
    input: { status: "recovered" | "failed" | "canceled"; note?: string },
  ): Promise<PayoutRecovery> => {
    const response = await api.patch<{ recovery: PayoutRecovery }>(
      `/admin/payout-recoveries/${recoveryId}/status`,
      input,
    );

    return response.recovery;
  },
  listMyPayouts: (query: ListPayoutsQuery = {}) =>
    api.paginated<LandlordPayout>({
      method: "GET",
      url: "/me/payouts",
      params: query,
    }),
  getMyPayout: async (payoutId: number): Promise<LandlordPayoutDetail> => {
    const response = await api.get<{ payout: LandlordPayoutDetail }>(
      `/me/payouts/${payoutId}`,
    );

    return response.payout;
  },
  listMyRecoveries: (query: ListMyPayoutRecoveriesQuery = {}) =>
    api.paginated<PayoutRecovery>({
      method: "GET",
      url: "/me/payout-recoveries",
      params: query,
    }),
});

export type FinanceApi = ReturnType<typeof createFinanceApi>;
