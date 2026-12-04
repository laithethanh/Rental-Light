import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import { ADMIN_ROLE_NAME } from '../constants/rbac';
import {
  House,
  Permission,
  Role,
  User,
  UserRole,
  type RoleScopeType,
  type UserStatus,
} from '../models';
import type {
  RoleAssignmentSummary,
  RoleWithPermissions,
  UserAccessSnapshot,
} from '../types/rbac';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { isUserActive } from '../utils/userStatus';
import { recordActivity } from './activityLog.service';
import { invalidateUserAccessCache } from './rbac.service';
import { canAssignRole } from './role.policy';
import type { RequestContext } from './session.service';

interface RoleRow {
  id: number;
  name: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  scopeType: RoleScopeType;
}

interface PermissionRow {
  id: number;
  code: string;
  module: string;
  action: string;
  description: string | null;
  isActive: boolean;
}

interface RoleWithPermissionsRow extends RoleRow {
  permissions?: PermissionRow[];
}

interface UserRoleWithRoleRow {
  id: number;
  userId: number;
  roleId: number;
  scopeType: RoleScopeType;
  houseId: number | null;
  grantedBy: number | null;
  grantedAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
  role?: RoleRow;
}

const activeWindow = () => ({
  [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }],
});

const toAssignmentSummary = (row: UserRoleWithRoleRow): RoleAssignmentSummary => {
  if (row.role === undefined) {
    throw appError('INTERNAL');
  }

  return {
    id: row.id,
    roleId: row.roleId,
    roleName: row.role.name,
    roleDisplayName: row.role.displayName,
    scopeType: row.scopeType,
    houseId: row.houseId,
    grantedBy: row.grantedBy,
    grantedAt: row.grantedAt,
    expiresAt: row.expiresAt,
  };
};

export const listRolesWithPermissions = async (): Promise<RoleWithPermissions[]> => {
  const roles = (await Role.findAll({
    include: [
      {
        model: Permission,
        as: 'permissions',
        through: { attributes: [] },
        required: false,
      },
    ],
  })) as unknown as RoleWithPermissionsRow[];

  return roles
    .map((role) => ({
      id: role.id,
      name: role.name,
      displayName: role.displayName,
      description: role.description,
      isSystem: role.isSystem,
      scopeType: role.scopeType,
      permissions: [...(role.permissions ?? [])]
        .sort(
          (left, right) =>
            left.module.localeCompare(right.module) ||
            left.action.localeCompare(right.action) ||
            left.code.localeCompare(right.code),
        )
        .map((permission) => ({
          id: permission.id,
          code: permission.code,
          module: permission.module,
          action: permission.action,
          description: permission.description,
          isActive: permission.isActive,
        })),
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
};

/**
 * Khóa dòng role admin để tuần tự hóa mọi thao tác có thể làm giảm số admin.
 * Bắt buộc là câu lệnh đọc đầu tiên trong transaction: read-view REPEATABLE READ
 * được tạo ở lần đọc thường đầu tiên, nên nếu đọc trước khi khóa thì phép đếm
 * phía sau có thể thấy dữ liệu cũ và bỏ lọt race.
 */
export const lockAdminRoleRow = async (transaction: Transaction): Promise<number | null> => {
  const role = (await Role.findOne({
    where: { name: ADMIN_ROLE_NAME },
    attributes: ['id'],
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as { id: number } | null;

  return role === null ? null : role.id;
};

export const hasActiveAdminAssignment = async (
  userId: number,
  adminRoleId: number,
  transaction: Transaction,
): Promise<boolean> => {
  const count = await UserRole.count({
    where: {
      userId,
      roleId: adminRoleId,
      revokedAt: null,
      ...activeWindow(),
    },
    transaction,
  });

  return count > 0;
};

export const countActiveAdmins = async (
  excludeUserId?: number,
  transaction?: Transaction,
): Promise<number> => {
  const adminRole = (await Role.findOne({
    where: { name: ADMIN_ROLE_NAME },
    attributes: ['id'],
    transaction,
  })) as { id: number } | null;

  if (adminRole === null) {
    return 0;
  }

  return UserRole.count({
    where: {
      roleId: adminRole.id,
      revokedAt: null,
      ...activeWindow(),
      ...(excludeUserId === undefined ? {} : { userId: { [Op.ne]: excludeUserId } }),
    },
    include: [
      {
        model: User,
        as: 'user',
        required: true,
        attributes: [],
        // Đồng bộ với isUserActive: pending_landlord_upgrade vẫn là tài khoản hoạt động.
        where: { status: { [Op.ne]: 'locked' } },
      },
    ],
    transaction,
  });
};

const getRole = async (roleId: number): Promise<RoleRow> => {
  const role = (await Role.findByPk(roleId)) as RoleRow | null;

  if (role === null) {
    throw appError('ROLE_NOT_FOUND');
  }

  return role;
};

export interface AssignRoleInput {
  userId: number;
  roleId: number;
  houseId?: number | null;
  expiresAt?: Date | null;
}

export const assignRole = async (
  actor: UserAccessSnapshot,
  input: AssignRoleInput,
  context: RequestContext,
): Promise<RoleAssignmentSummary> => {
  const role = await getRole(input.roleId);
  const requestedHouseId = input.houseId ?? null;
  let houseOwnerId: number | null = null;

  if (role.scopeType === 'house') {
    if (requestedHouseId === null) {
      throw appError('ROLE_HOUSE_REQUIRED');
    }

    const house = (await House.findByPk(requestedHouseId, {
      attributes: ['id', 'landlordId'],
    })) as { id: number; landlordId: number } | null;

    if (house === null) {
      throw appError('HOUSE_NOT_FOUND');
    }

    houseOwnerId = house.landlordId;
  } else if (requestedHouseId !== null) {
    throw appError('ROLE_HOUSE_NOT_ALLOWED');
  }

  if (
    !canAssignRole({
      actorId: actor.userId,
      actorPermissions: actor.permissions,
      role,
      houseId: requestedHouseId,
      houseOwnerId,
    })
  ) {
    throw appError('ROLE_NOT_ASSIGNABLE');
  }

  if (input.expiresAt !== undefined && input.expiresAt !== null) {
    if (input.expiresAt.getTime() <= Date.now()) {
      throw appError('VALIDATION_ERROR', {
        details: [{ path: 'expiresAt', message: 'Thời điểm hết hạn phải ở tương lai.' }],
      });
    }
  }

  const normalizedHouseId = role.scopeType === 'house' ? requestedHouseId : null;
  let created: UserRoleWithRoleRow | null = null;

  try {
    await withTransactionRetry(async (transaction) => {
      created = null;

      const targetUser = (await User.findByPk(input.userId, {
        attributes: ['id', 'status'],
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as { id: number; status: UserStatus } | null;

      if (targetUser === null) {
        throw appError('USER_NOT_FOUND');
      }

      if (!isUserActive(targetUser)) {
        throw appError('ACCOUNT_NOT_ACTIVE');
      }

      const existing = (await UserRole.findOne({
        where: {
          userId: input.userId,
          roleId: role.id,
          revokedAt: null,
          ...(normalizedHouseId === null
            ? { houseId: { [Op.is]: null } }
            : { houseId: normalizedHouseId }),
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as UserRoleWithRoleRow | null;

      if (existing !== null) {
        const stillActive =
          existing.expiresAt === null || existing.expiresAt.getTime() > Date.now();

        if (stillActive) {
          throw appError('ROLE_ALREADY_ASSIGNED');
        }

        await UserRole.update(
          { revokedAt: new Date() },
          { where: { id: existing.id }, transaction },
        );
      }

      const assignment = (await UserRole.create(
        {
          userId: input.userId,
          roleId: role.id,
          scopeType: role.scopeType,
          houseId: normalizedHouseId,
          grantedBy: actor.userId,
          expiresAt: input.expiresAt ?? null,
          revokedAt: null,
        },
        { transaction },
      )) as unknown as UserRoleWithRoleRow;

      created = {
        id: assignment.id,
        userId: assignment.userId,
        roleId: assignment.roleId,
        scopeType: assignment.scopeType,
        houseId: assignment.houseId,
        grantedBy: assignment.grantedBy,
        grantedAt: assignment.grantedAt,
        expiresAt: assignment.expiresAt,
        revokedAt: assignment.revokedAt,
        role,
      };

      await recordActivity(
        {
          userId: actor.userId,
          actionType: 'role.assign',
          entityType: 'user_role',
          entityId: assignment.id,
          description: `Gán vai trò ${role.name} cho người dùng ${input.userId}.`,
          newData: {
            userId: input.userId,
            roleId: role.id,
            roleName: role.name,
            scopeType: role.scopeType,
            houseId: normalizedHouseId,
            expiresAt: input.expiresAt ?? null,
          },
          context,
        },
        { transaction },
      );
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw appError('ROLE_ALREADY_ASSIGNED');
    }

    throw error;
  }

  await invalidateUserAccessCache(input.userId);

  return toAssignmentSummary(created as unknown as UserRoleWithRoleRow);
};

export const revokeRoleAssignment = async (
  actorId: number,
  userId: number,
  assignmentId: number,
  context: RequestContext,
): Promise<RoleAssignmentSummary> => {
  let revoked: UserRoleWithRoleRow | null = null;

  await withTransactionRetry(async (transaction) => {
    revoked = null;

    // Thứ tự khóa: roles(admin) → users → user_roles.
    const adminRoleId = await lockAdminRoleRow(transaction);

    const targetUser = (await User.findByPk(userId, {
      attributes: ['id', 'status'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as { id: number; status: UserStatus } | null;

    if (targetUser === null) {
      throw appError('USER_NOT_FOUND');
    }

    const assignment = (await UserRole.findOne({
      where: { id: assignmentId, userId },
      include: [{ model: Role, as: 'role', required: true }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as UserRoleWithRoleRow | null;

    if (assignment === null || assignment.revokedAt !== null) {
      throw appError('ROLE_ASSIGNMENT_NOT_FOUND');
    }

    if (assignment.userId === actorId) {
      throw appError('CANNOT_MODIFY_SELF');
    }

    if (
      assignment.role?.name === ADMIN_ROLE_NAME &&
      adminRoleId !== null &&
      isUserActive(targetUser)
    ) {
      const remainingAdmins = await countActiveAdmins(userId, transaction);

      if (remainingAdmins === 0) {
        throw appError('LAST_ADMIN_PROTECTED');
      }
    }

    const revokedAt = new Date();
    const [affected] = await UserRole.update(
      { revokedAt },
      { where: { id: assignment.id, userId, revokedAt: null }, transaction },
    );

    if (affected !== 1) {
      throw appError('STATE_CONFLICT');
    }

    revoked = {
      id: assignment.id,
      userId: assignment.userId,
      roleId: assignment.roleId,
      scopeType: assignment.scopeType,
      houseId: assignment.houseId,
      grantedBy: assignment.grantedBy,
      grantedAt: assignment.grantedAt,
      expiresAt: assignment.expiresAt,
      revokedAt,
      role: assignment.role,
    };

    await recordActivity(
      {
        userId: actorId,
        actionType: 'role.revoke',
        entityType: 'user_role',
        entityId: assignment.id,
        description: `Gỡ vai trò ${assignment.role?.name ?? assignment.roleId} của người dùng ${assignment.userId}.`,
        oldData: {
          userId: assignment.userId,
          roleId: assignment.roleId,
          roleName: assignment.role?.name ?? null,
          houseId: assignment.houseId,
          expiresAt: assignment.expiresAt,
        },
        context,
      },
      { transaction },
    );
  });

  if (revoked === null) {
    throw appError('INTERNAL');
  }

  await invalidateUserAccessCache((revoked as UserRoleWithRoleRow).userId);

  return toAssignmentSummary(revoked as UserRoleWithRoleRow);
};

export const getActiveAssignmentSummary = async (
  userId: number,
): Promise<RoleAssignmentSummary[]> => {
  const assignments = (await UserRole.findAll({
    where: { userId, revokedAt: null, ...activeWindow() },
    include: [{ model: Role, as: 'role', required: true }],
    order: [['grantedAt', 'ASC']],
  })) as unknown as UserRoleWithRoleRow[];

  return assignments.map(toAssignmentSummary);
};
