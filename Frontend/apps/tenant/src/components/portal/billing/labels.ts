import type { PaymentMethod } from "@repo/types";

export const METHOD_LABEL: Partial<Record<PaymentMethod, string>> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản ngân hàng",
  deposit_offset: "Trừ tiền cọc",
};

export const methodLabel = (method: PaymentMethod): string =>
  METHOD_LABEL[method] ?? method;
