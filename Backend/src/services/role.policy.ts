import { PERMISSION_CODES, STAFF_ASSIGNABLE_ROLE_NAMES } from '../constants/rbac';
import type { RoleScopeType } from '../models';
import type { EffectivePermission } from '../types/user';

export interface AssignableRole {
  name: string;
  scopeType: RoleScopeType;
}

export interface RoleAssignmentPolicyInput {
  actorId: number;
  actorPermissions: EffectivePermission[];
  role: AssignableRole;
  houseId: number | null;
  houseOwnerId: number | null;
}

const hasPlatformGrant = (
  permissions: EffectivePermission[],
  code: string,
): boolean =>
  permissions.some(
    (permission) => permission.code === code && permission.scopeType === 'platform',
  );

const hasSelfGrant = (
  permissions: EffectivePermission[],
  code: string,
): boolean =>
  permissions.some(
    (permission) => permission.code === code && permission.scopeType === 'self',
  );

/**
 * Quy tắc gán vai trò:
 * - `role:assign` (platform): admin được gán mọi vai trò, kèm nhà nếu role là scope house.
 * - `staff:manage` (self): chủ trọ chỉ được gán 3 vai trò nhân viên của nhà mình.
 */
export const canAssignRole = (input: RoleAssignmentPolicyInput): boolean => {
  if (hasPlatformGrant(input.actorPermissions, PERMISSION_CODES.ROLE_ASSIGN)) {
    return true;
  }

  if (!hasSelfGrant(input.actorPermissions, PERMISSION_CODES.STAFF_MANAGE)) {
    return false;
  }

  if (!STAFF_ASSIGNABLE_ROLE_NAMES.some((name) => name === input.role.name)) {
    return false;
  }

  return (
    input.role.scopeType === 'house' &&
    input.houseId !== null &&
    input.houseOwnerId === input.actorId
  );
};