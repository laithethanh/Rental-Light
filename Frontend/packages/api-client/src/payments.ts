import type {
  CashBillPaymentInput,
  HouseCashPaymentInput,
  Payment,
  PaymentReceipt,
  RejectPaymentInput,
} from "@repo/types";
import type { ApiClient } from "./client";

export const createLandlordPaymentApi = (api: ApiClient) => ({
  get: (paymentId: number) =>
    api
      .get<{ payment: Payment }>(`/payments/${paymentId}`)
      .then((data) => data.payment),

  getReceipt: (paymentId: number) =>
    api
      .get<{ receipt: PaymentReceipt }>(`/payments/${paymentId}/receipt`)
      .then((data) => data.receipt),

  confirm: (paymentId: number) =>
    api
      .post<{ payment: Payment }>(`/payments/${paymentId}/confirm`)
      .then((data) => data.payment),

  reject: (paymentId: number, input: RejectPaymentInput) =>
    api
      .post<{ payment: Payment }>(`/payments/${paymentId}/reject`, input)
      .then((data) => data.payment),

  cancel: (paymentId: number) =>
    api
      .post<{ payment: Payment }>(`/payments/${paymentId}/cancel`)
      .then((data) => data.payment),

  createHouseCashPayment: (
    houseId: number,
    input: HouseCashPaymentInput,
    idempotencyKey: string,
  ) =>
    api
      .post<{ payment: Payment }>(
        `/houses/${houseId}/payments/cash`,
        input,
        { idempotencyKey },
      )
      .then((data) => data.payment),

  createBillCashPayment: (
    billId: number,
    input: CashBillPaymentInput,
    idempotencyKey: string,
  ) =>
    api
      .post<{ payment: Payment }>(
        `/bills/${billId}/cash-payments`,
        input,
        { idempotencyKey },
      )
      .then((data) => data.payment),
});

export type LandlordPaymentApi = ReturnType<typeof createLandlordPaymentApi>;
