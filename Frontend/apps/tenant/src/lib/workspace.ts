import type { RoleSummary } from "@repo/types";

const LANDLORD_ROLE_NAMES = ["landlord_manager", "house_manager"];

export const LANDLORD_APP_URL = (
  process.env.NEXT_PUBLIC_LANDLORD_URL ?? "http://localhost:5174"
).replace(/\/+$/, "");

export const ADMIN_APP_URL = (
  process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:5173"
).replace(/\/+$/, "");

export function hasPlatformAccess(roles: RoleSummary[]): boolean {
  return roles.some((role) => role.scopeType === "platform");
}

export function hasLandlordAccess(roles: RoleSummary[]): boolean {
  return roles.some((role) => LANDLORD_ROLE_NAMES.includes(role.name));
}
