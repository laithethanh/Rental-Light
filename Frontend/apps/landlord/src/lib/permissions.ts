import type { EffectivePermission } from "./landlord-api";

export const PERMISSION_CODES = {
  HOUSE_VIEW: "house:view",
  HOUSE_CREATE: "house:create",
  HOUSE_UPDATE: "house:update",
  ROOM_VIEW: "room:view",
  ROOM_MANAGE: "room:manage",
  SERVICE_VIEW: "service:view",
  SERVICE_MANAGE: "service:manage",
  REQUEST_VIEW: "request:view",
  REQUEST_HANDLE: "request:handle",
  DEPOSIT_VIEW: "deposit:view",
  DEPOSIT_CREATE: "deposit:create",
  DEPOSIT_MANAGE: "deposit:manage",
  CONTRACT_VIEW: "contract:view",
  CONTRACT_MANAGE: "contract:manage",
  MOVE_OUT_HANDLE: "move_out:handle",
  SETTLEMENT_MANAGE: "settlement:manage",
  BILL_VIEW: "bill:view",
  BILL_MANAGE: "bill:manage",
  METER_RECORD: "meter:record",
  PAYMENT_VIEW: "payment:view",
  PAYMENT_CONFIRM: "payment:confirm",
  PAYMENT_CREATE: "payment:create",
  MAINTENANCE_VIEW: "maintenance:view",
  MAINTENANCE_MANAGE: "maintenance:manage",
  LISTING_VIEW: "listing:view",
  LISTING_CREATE: "listing:create",
  LISTING_UPDATE: "listing:update",
  SUBSCRIPTION_VIEW: "subscription:view",
  ACCOUNTS_VIEW: "accounts:view",
  ACCOUNTS_UPDATE: "accounts:update",
} as const;

export type PermissionCode =
  (typeof PERMISSION_CODES)[keyof typeof PERMISSION_CODES];

export const hasPermissionCode = (
  permissions: readonly EffectivePermission[] | undefined,
  code: string,
): boolean => permissions?.some((permission) => permission.code === code) ?? false;

export const hasAnyPermissionCode = (
  permissions: readonly EffectivePermission[] | undefined,
  codes: readonly string[],
): boolean => codes.some((code) => hasPermissionCode(permissions, code));

export const hasAllPermissionCodes = (
  permissions: readonly EffectivePermission[] | undefined,
  codes: readonly string[],
): boolean => codes.every((code) => hasPermissionCode(permissions, code));
