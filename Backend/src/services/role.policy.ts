import { PERMISSION_CODES } from '../constants/rbac';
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
}

const hasPlatformGrant = (
  permissions: EffectivePermission[],
  code: string,
): boolean =>
  permissions.some(
    (permission) => permission.code === code && permission.scopeType === 'platform',
  );

/**
 * Quy tắc gán vai trò: chỉ admin (quyền `role:assign` phạm vi platform) được gán.
 * Mỗi tài khoản chỉ giữ duy nhất một vai trò nên không còn nhánh gán theo nhà.
 */
export const canAssignRole = (input: RoleAssignmentPolicyInput): boolean =>
  hasPlatformGrant(input.actorPermissions, PERMISSION_CODES.ROLE_ASSIGN);
