export const PAYMENT_COLLECTION_MODES = ["direct", "platform"] as const;
export type PaymentCollectionMode = (typeof PAYMENT_COLLECTION_MODES)[number];

export const PAYMENT_METHODS = [
  "cash",
  "bank_transfer",
  "momo",
  "zalopay",
  "vnpay",
  "deposit_offset",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  "pending",
  "awaiting_confirmation",
  "success",
  "failed",
  "canceled",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const BILL_STATUSES = [
  "draft",
  "unpaid",
  "partial",
  "paid",
  "overdue",
  "canceled",
] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

export const RENTAL_REQUEST_STATUSES = [
  "pending",
  "confirmed",
  "rejected",
  "canceled",
  "viewed",
  "no_show",
  "completed",
] as const;
export type RentalRequestStatus = (typeof RENTAL_REQUEST_STATUSES)[number];

export const CONTRACT_STATUSES = [
  "draft",
  "pending_signature",
  "active",
  "finished",
  "terminated",
  "liquidated",
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const DEPOSIT_STATUSES = [
  "pending",
  "held",
  "converted",
  "refunded",
  "forfeited",
  "expired",
  "canceled",
] as const;
export type DepositStatus = (typeof DEPOSIT_STATUSES)[number];

export const MOVE_OUT_REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "canceled",
  "completed",
] as const;
export type MoveOutRequestStatus = (typeof MOVE_OUT_REQUEST_STATUSES)[number];

export const MAINTENANCE_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type MaintenancePriority = (typeof MAINTENANCE_PRIORITIES)[number];

export const MAINTENANCE_STATUSES = [
  "open",
  "assigned",
  "processing",
  "fixed",
  "rejected",
  "canceled",
] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const MAINTENANCE_COST_BEARERS = ["landlord", "tenant", "none"] as const;
export type MaintenanceCostBearer = (typeof MAINTENANCE_COST_BEARERS)[number];

export const SETTLEMENT_STATUSES = ["draft", "confirmed", "completed"] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export const REFUND_TRANSFER_STATUSES = ["pending", "success", "failed", "canceled"] as const;
export type RefundTransferStatus = (typeof REFUND_TRANSFER_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  "bill",
  "payment",
  "contract",
  "deposit",
  "request",
  "maintenance",
  "payout",
  "system",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type StatusVariant = "green" | "indigo" | "yellow" | "red" | "gray";

export const STATUS_DOMAINS = [
  "bill",
  "payment",
  "contract",
  "rental_request",
  "deposit",
  "move_out",
  "maintenance",
  "maintenance_priority",
  "settlement",
  "refund_transfer",
] as const;
export type StatusDomain = (typeof STATUS_DOMAINS)[number];
