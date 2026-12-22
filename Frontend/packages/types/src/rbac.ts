export interface EffectivePermission {
  code: string;
  module: string;
  action: string;
  scopeType: "platform" | "self";
}

export const PERMISSION_CODES = {
  ACCOUNTS_VIEW: "accounts:view",
  ACCOUNTS_UPDATE: "accounts:update",
  ACCOUNTS_MANAGE_OTHERS: "accounts:manage_others",
  ACCOUNTS_KYC_APPROVE: "accounts:kyc_approve",
  ACCOUNTS_KYC_REJECT: "accounts:kyc_reject",
  ROLE_VIEW: "role:view",
  ROLE_ASSIGN: "role:assign",
  HOUSE_VIEW: "house:view",
  HOUSE_CREATE: "house:create",
  HOUSE_UPDATE: "house:update",
  HOUSE_REVIEW: "house:review",
  ROOM_VIEW: "room:view",
  ROOM_MANAGE: "room:manage",
  SERVICE_VIEW: "service:view",
  SERVICE_MANAGE: "service:manage",
  METER_RECORD: "meter:record",
  REQUEST_CREATE: "request:create",
  REQUEST_VIEW: "request:view",
  REQUEST_HANDLE: "request:handle",
  DEPOSIT_CREATE: "deposit:create",
  DEPOSIT_VIEW: "deposit:view",
  DEPOSIT_MANAGE: "deposit:manage",
  CONTRACT_VIEW: "contract:view",
  CONTRACT_MANAGE: "contract:manage",
  MOVE_OUT_CREATE: "move_out:create",
  MOVE_OUT_HANDLE: "move_out:handle",
  SETTLEMENT_MANAGE: "settlement:manage",
  BILL_VIEW: "bill:view",
  BILL_MANAGE: "bill:manage",
  PAYMENT_CREATE: "payment:create",
  PAYMENT_VIEW: "payment:view",
  PAYMENT_CONFIRM: "payment:confirm",
  PAYMENT_REFUND: "payment:refund",
  PAYOUT_VIEW: "payout:view",
  PAYOUT_MANAGE: "payout:manage",
  MAINTENANCE_CREATE: "maintenance:create",
  MAINTENANCE_VIEW: "maintenance:view",
  MAINTENANCE_MANAGE: "maintenance:manage",
  REVIEW_CREATE: "review:create",
  REVIEW_REPLY: "review:reply",
  REVIEW_MODERATE: "review:moderate",
  REPORT_CREATE: "report:create",
  REPORT_MODERATE: "report:moderate",
  CHAT_USE: "chat:use",
  LISTING_CREATE: "listing:create",
  LISTING_UPDATE: "listing:update",
  LISTING_VIEW: "listing:view",
  LISTING_MODERATE: "listing:moderate",
  LISTING_PRICE_MANAGE: "listing:price_manage",
  SUBSCRIPTION_MANAGE: "subscription:manage",
  SUBSCRIPTION_VIEW: "subscription:view",
  SYSTEM_REPORT_VIEW: "system:report_view",
  SYSTEM_LOG_VIEW: "system:log_view",
  SYSTEM_SETTINGS: "system:settings",
} as const;

export type PermissionCode =
  (typeof PERMISSION_CODES)[keyof typeof PERMISSION_CODES];

export const hasPermissionCode = (
  permissions: readonly EffectivePermission[] | undefined,
  code: string,
): boolean =>
  permissions?.some((permission) => permission.code === code) ?? false;

export const hasAnyPermissionCode = (
  permissions: readonly EffectivePermission[] | undefined,
  codes: readonly string[],
): boolean => codes.some((code) => hasPermissionCode(permissions, code));

export const hasAllPermissionCodes = (
  permissions: readonly EffectivePermission[] | undefined,
  codes: readonly string[],
): boolean => codes.every((code) => hasPermissionCode(permissions, code));
