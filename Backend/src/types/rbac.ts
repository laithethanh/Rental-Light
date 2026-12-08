import type { RoleScopeType, UserStatus } from '../models';
import type { EffectivePermission, SessionSummary } from './user';

export interface UserAccessSnapshot {
  userId: number;
  status: UserStatus;
  permissions: EffectivePermission[];
}

/**
 * Phạm vi của một tài nguyên, dùng để kiểm tra quyền theo scope `self`/`house`.
 * - houseId: nhà chứa tài nguyên.
 * - ownerUserIds: chủ trọ sở hữu tài nguyên (landlordId).
 * - subjectUserIds: người thuê/chủ thể của tài nguyên (tenantId, payerId, userId...).
 */
export interface ResourceScope {
  houseId: number | null;
  ownerUserIds: number[];
  subjectUserIds: number[];
}

export interface RolePermissionSummary {
  id: number;
  code: string;
  module: string;
  action: string;
  description: string | null;
  isActive: boolean;
}

export interface RoleWithPermissions {
  id: number;
  name: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  scopeType: RoleScopeType;
  permissions: RolePermissionSummary[];
}

export interface RoleAssignmentSummary {
  id: number;
  roleId: number;
  roleName: string;
  roleDisplayName: string;
  scopeType: RoleScopeType;
  houseId: number | null;
  grantedBy: number | null;
  grantedAt: Date;
  expiresAt: Date | null;
}

export interface NewRoleAssignment {
  id: number;
  userId: number;
  roleId: number;
  roleName: string;
  roleDisplayName: string;
  scopeType: RoleScopeType;
  houseId: number | null;
  grantedBy: number | null;
  grantedAt: Date;
  expiresAt: Date | null;
}

export interface AdminUserListItem {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  avatar: string | null;
  status: UserStatus;
  phoneVerifiedAt: Date | null;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  roles: RoleAssignmentSummary[];
}

export interface AdminUserDetail {
  user: AdminUserListItem;
  sessions: SessionSummary[];
}

declare global {
  namespace Express {
    interface Request {
      rbac?: UserAccessSnapshot;
      validatedQuery?: unknown;
    }
  }
}