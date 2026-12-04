import { Op } from 'sequelize';
import { env } from '../config/env';
import { Permission, Role, User, UserRole } from '../models';
import type { RoleScopeType, UserStatus } from '../models';
import type { EffectivePermission, RoleSummary } from '../types/user';
import type { UserAccessSnapshot } from '../types/rbac';
import { appError } from '../utils/AppError';
import { createAccessSnapshotCache } from './rbac.cache';

interface RolePlain {
  name: string;
  displayName: string;
  scopeType: RoleScopeType;
}

interface PermissionPlain {
  code: string;
  module: string;
  action: string;
}

interface RoleAssignmentPlain {
  scopeType: RoleScopeType;
  houseId: number | null;
  role?: RolePlain;
}

interface RoleAssignmentWithPermissionsPlain {
  scopeType: RoleScopeType;
  houseId: number | null;
  role?: RolePlain & { permissions?: PermissionPlain[] };
}

const activeAssignmentWhere = (userId: number) => ({
  userId,
  revokedAt: null,
  [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }],
});

export const getActiveRoleAssignments = async (userId: number): Promise<RoleSummary[]> => {
  const assignments = await UserRole.findAll({
    where: activeAssignmentWhere(userId),
    include: [{ model: Role, as: 'role', required: true }],
    order: [['grantedAt', 'ASC']],
  });

  const roles = new Map<string, RoleSummary>();

  for (const assignment of assignments) {
    const plain = assignment.get({ plain: true }) as unknown as RoleAssignmentPlain;
    if (plain.role === undefined) {
      continue;
    }

    const key = `${plain.role.name}:${plain.scopeType}:${plain.houseId ?? 0}`;
    if (!roles.has(key)) {
      roles.set(key, {
        name: plain.role.name,
        displayName: plain.role.displayName,
        scopeType: plain.scopeType,
        houseId: plain.houseId,
      });
    }
  }

  return [...roles.values()].sort(
    (left, right) =>
      left.name.localeCompare(right.name) ||
      left.scopeType.localeCompare(right.scopeType) ||
      (left.houseId ?? 0) - (right.houseId ?? 0),
  );
};

export const getActiveRoleNames = async (userId: number): Promise<string[]> => {
  const roles = await getActiveRoleAssignments(userId);
  return [...new Set(roles.map((role) => role.name))];
};

const loadEffectivePermissions = async (userId: number): Promise<EffectivePermission[]> => {
  const assignments = await UserRole.findAll({
    where: activeAssignmentWhere(userId),
    include: [
      {
        model: Role,
        as: 'role',
        required: true,
        include: [
          {
            model: Permission,
            as: 'permissions',
            required: true,
            where: { isActive: true },
            through: { attributes: [] },
          },
        ],
      },
    ],
    order: [['grantedAt', 'ASC']],
  });

  const permissions = new Map<string, EffectivePermission>();

  for (const assignment of assignments) {
    const plain = assignment.get({ plain: true }) as unknown as RoleAssignmentWithPermissionsPlain;
    if (plain.role?.permissions === undefined) {
      continue;
    }

    for (const permission of plain.role.permissions) {
      const key = `${permission.code}:${plain.scopeType}:${plain.houseId ?? 0}`;
      if (!permissions.has(key)) {
        permissions.set(key, {
          code: permission.code,
          module: permission.module,
          action: permission.action,
          scopeType: plain.scopeType,
          houseId: plain.houseId,
        });
      }
    }
  }

  return [...permissions.values()].sort(
    (left, right) =>
      left.module.localeCompare(right.module) ||
      left.action.localeCompare(right.action) ||
      left.code.localeCompare(right.code) ||
      left.scopeType.localeCompare(right.scopeType) ||
      (left.houseId ?? 0) - (right.houseId ?? 0),
  );
};

const loadUserAccessSnapshot = async (userId: number): Promise<UserAccessSnapshot> => {
  const user = (await User.findByPk(userId)) as
    | { id: number; status: UserStatus }
    | null;

  if (user === null) {
    throw appError('UNAUTHENTICATED');
  }

  return {
    userId: user.id,
    status: user.status,
    permissions: await loadEffectivePermissions(userId),
  };
};

const accessSnapshotCache = createAccessSnapshotCache(loadUserAccessSnapshot, {
  ttlSeconds: env.auth.rbac.permissionCacheTtlSeconds,
});

export const getAccessSnapshot = (userId: number): Promise<UserAccessSnapshot> =>
  accessSnapshotCache.get(userId);

export const getEffectivePermissions = async (userId: number): Promise<EffectivePermission[]> => {
  const snapshot = await getAccessSnapshot(userId);
  return snapshot.permissions;
};

export const invalidateUserAccessCache = (userId: number): Promise<void> =>
  accessSnapshotCache.invalidate(userId);

/**
 * Dùng khi thay đổi dữ liệu ảnh hưởng quyền của nhiều người
 * (ví dụ sửa role_permissions). Không dùng cho thay đổi user_roles đơn lẻ.
 */
export const clearAccessCache = (): Promise<void> => accessSnapshotCache.clear();
