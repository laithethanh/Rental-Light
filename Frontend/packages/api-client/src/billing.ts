import type {
  Bill,
  BillDetailResponse,
  BillStatus,
  CursorPage,
  PaginatedItems,
  Payment,
  PaymentCollectionMode,
  PaymentMethod,
  PaymentStatus,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface ListMyBillsQuery {
  page?: number;
  limit?: number;
  status?: BillStatus;
}

export interface PaymentAllocationInput {
  billId: number;
  amount: string;
}

export interface CreatePaymentInput {
  billId?: number;
  depositId?: number;
  allocations?: PaymentAllocationInput[];
  collectionMode: PaymentCollectionMode;
  method: PaymentMethod;
  amount: string;
  proofImageMediaId?: number;
  transferContent?: string;
}

export const createBillingApi = (api: ApiClient) => ({
  listMyBills: (query: ListMyBillsQuery = {}) =>
    api.paginated<Bill>({ method: "GET", url: "/me/bills", params: query }),
  getBill: (billId: number) =>
    api.get<BillDetailResponse>(`/bills/${billId}`),
  listBillPayments: (
    billId: number,
    query: { page?: number; limit?: number; status?: PaymentStatus } = {},
  ) =>
    api.get<PaginatedItems<Payment>>(`/bills/${billId}/payments`, {
      params: query,
    }),
});

export const createPaymentApi = (api: ApiClient) => ({
  create: (input: CreatePaymentInput, idempotencyKey: string) =>
    api.post<Payment>("/payments", input, { idempotencyKey }),
  listMine: (
    query: { cursor?: string; limit?: number; status?: PaymentStatus } = {},
  ) => api.get<CursorPage<Payment>>("/me/payments", { params: query }),
  get: (paymentId: number) => api.get<Payment>(`/payments/${paymentId}`),
  getReceipt: (paymentId: number) =>
    api.get<unknown>(`/payments/${paymentId}/receipt`),
  cancel: (paymentId: number) =>
    api.post<Payment>(`/payments/${paymentId}/cancel`),
});

export type BillingApi = ReturnType<typeof createBillingApi>;
export type PaymentApi = ReturnType<typeof createPaymentApi>;
