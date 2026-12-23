export const HOUSE_LISTING_STATUSES = [
  "draft",
  "pending_review",
  "published",
  "hidden",
  "rejected",
] as const;
export type HouseListingStatus = (typeof HOUSE_LISTING_STATUSES)[number];

export const ROOM_STATUSES = [
  "available",
  "reserved",
  "partially_rented",
  "full",
  "maintenance",
] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const PROPERTY_TYPES = [
  "phong_tro",
  "nha_nguyen_can",
  "can_ho_chung_cu",
  "can_ho_mini",
  "can_ho_dich_vu",
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const HOUSE_PROPERTY_TYPES = PROPERTY_TYPES;
export type HousePropertyType = PropertyType;

export const ROOM_PROPERTY_TYPES = PROPERTY_TYPES;
export type RoomPropertyType = PropertyType;

export const ASSET_CONDITION_STATUSES = [
  "good",
  "damaged",
  "needs_repair",
  "missing",
] as const;
export type AssetConditionStatus = (typeof ASSET_CONDITION_STATUSES)[number];

export const SERVICE_CALC_TYPES = [
  "meter",
  "per_person",
  "per_room",
  "per_quantity",
] as const;
export type ServiceCalcType = (typeof SERVICE_CALC_TYPES)[number];

export const PAYMENT_METHODS = [
  "cash",
  "bank_transfer",
  "deposit_offset",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const TRANSFER_METHODS = ["cash", "bank_transfer"] as const;
export type TransferMethod = (typeof TRANSFER_METHODS)[number];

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
  "listing",
  "listing_order",
  "listing_package",
  "subscription",
  "subscription_invoice",
  "landlord_kyc",
  "user",
  "report",
  "review",
  "payment_refund",
  "landlord_payout",
  "payout_recovery",
] as const;
export type StatusDomain = (typeof STATUS_DOMAINS)[number];
