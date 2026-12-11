import type { PaymentCollectionMode, PaymentMethod } from "@repo/types";

export const METHOD_LABEL: Partial<Record<PaymentMethod, string>> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản ngân hàng",
  momo: "Ví MoMo",
  zalopay: "ZaloPay",
  vnpay: "VNPay",
  deposit_offset: "Trừ tiền cọc",
};

export const MODE_LABEL: Record<PaymentCollectionMode, string> = {
  direct: "Chuyển khoản cho chủ trọ",
  platform: "Thanh toán qua nền tảng",
};

export const methodLabel = (method: PaymentMethod): string =>
  METHOD_LABEL[method] ?? method;
