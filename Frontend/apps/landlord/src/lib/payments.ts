import type { Payment, PaymentMethod, PaymentStatus } from "@repo/types";
import type { MoneyTone } from "../components/ui/money-text";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
  deposit_offset: "Cấn cọc",
};

export const PAYMENT_METHOD_OPTIONS: ReadonlyArray<{
  value: PaymentMethod | "all";
  label: string;
}> = [
  { value: "all", label: "Tất cả phương thức" },
  { value: "bank_transfer", label: "Chuyển khoản" },
  { value: "cash", label: "Tiền mặt" },
  { value: "deposit_offset", label: "Cấn cọc" },
];

export const PAYMENT_STATUS_TABS: ReadonlyArray<{
  value: PaymentStatus | "all";
  label: string;
}> = [
  { value: "awaiting_confirmation", label: "Chờ xác nhận" },
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "success", label: "Thành công" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã hủy" },
  { value: "refunded", label: "Đã hoàn" },
];

export const PAYMENT_TONE: Record<PaymentStatus, MoneyTone> = {
  pending: "outstanding",
  awaiting_confirmation: "outstanding",
  success: "received",
  failed: "overdue",
  canceled: "neutral",
  refunded: "deposit",
};

export const paymentTargetLabel = (payment: Payment): string => {
  if (payment.targetType === "deposit") {
    return payment.deposit?.depositCode ?? "Tiền cọc";
  }
  if (payment.allocations.length > 1) {
    return `${payment.allocations.length} hóa đơn`;
  }
  return payment.bill?.billCode ?? "Hóa đơn";
};

export const canPrintReceipt = (status: PaymentStatus): boolean =>
  status === "success" || status === "refunded";

export const isAwaitingConfirmation = (status: PaymentStatus): boolean =>
  status === "awaiting_confirmation";
