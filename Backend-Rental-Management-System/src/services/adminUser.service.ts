import { Op } from 'sequelize';
import { sequelize, Role, User, UserRole, type RoleScopeType, type UserStatus } from '../models';
import type {
  AdminUserDetail,
  AdminUserListItem,
  RoleAssignmentSummary,
} from '../types/rbac';
import { appError } from '../utils/AppError';
import { recordActivity } from './activityLog.service';
import { invalidateUserAccessCache } from './rbac.service';
import { countActiveAdmins } from './role.service';
import { listActiveSessions, revokeUserSessions, type RequestContext } from './session.service';

interface RoleRow {
  name: string;
  displayName: string;
}

interface UserRoleRow {
  id: number;
  roleId: number;
  scopeType: RoleScopeType;
  houseId: number | null;
  grantedBy: number | null;
  grantedAt: Date;
  expiresAt: Date | null;
  role?: RoleRow;
}

interface AdminUserRow {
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
  roleAssignments?: UserRoleRow[];
}

const activeWindow = () => ({
  [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }],
});

const toAssignmentSummary = (row: UserRoleRow): RoleAssignmentSummary => {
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

const toListItem = (row: AdminUserRow): AdminUserListItem => ({
  id: row.id,
  fullName: row.fullName,
  phone: row.phone,
  email: row.email,
  avatar: row.avatar,
  status: row.status,
  phoneVerifiedAt: row.phoneVerifiedAt,
  emailVerifiedAt: row.emailVerifiedAt,
  lastLoginAt: row.lastLoginAt,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  roles: (row.roleAssignments ?? [])
    .map(toAssignmentSummary)
    .sort((left, right) => left.roleName.localeCompare(right.roleName)),
});

const userInclude = [
  {
    model: UserRole,
    as: 'roleAssignments',
    required: false,
    where: { revokedAt: null, ...activeWindow() },
    include: [{ model: Role, as: 'role', required: true }],
  },
];

export interface ListAdminUsersQuery {
  page: number;
  limit: number;
  search?: string;
  status?: UserStatus;
}

export interface ListAdminUsersResult {
  users: AdminUserListItem[];
  total: number;
}

export const listAdminUsers = async (
  query: ListAdminUsersQuery,
): Promise<ListAdminUsersResult> => {
  const search = query.search?.trim();
  const where = {
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(search === undefined || search === ''
      ? {}
      : {
          [Op.or]: [
            { fullName: { [Op.like]: `%${search}%` } },
            { phone: { [Op.like]: `%${search}%` } },
            { email: { [Op.like]: `%${search}%` } },
          ],
        }),
  };

  const result = await User.findAndCountAll({
    where,
    include: userInclude,
    distinct: true,
    order: [['createdAt', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return {
    users: (result.rows as unknown as AdminUserRow[]).map(toListItem),
    total: result.count,
  };
};

export const getAdminUserDetail = async (userId: number): Promise<AdminUserDetail> => {
  const user = (await User.findByPk(userId, {
    include: userInclude,
  })) as unknown as AdminUserRow | null;

  if (user === null) {
    throw appError('USER_NOT_FOUND');
  }

  return {
    user: toListItem(user),
    sessions: await listActiveSessions(userId, 0),
  };
};

const hasActiveAdminRole = async (userId: number): Promise<boolean> => {
  const adminRole = (await Role.findOne({
    where: { name: 'admin' },
    attributes: ['id'],
  })) as { id: number } | null;

  if (adminRole === null) {
    return false;
  }

  const count = await UserRole.count({
    where: {
      userId,
      roleId: adminRole.id,
      revokedAt: null,
      ...activeWindow(),
    },
  });

  return count > 0;
};

export interface UpdateUserStatusInput {
  status: 'active' | 'locked';
}

export const updateUserStatus = async (
  actorId: number,
  userId: number,
  input: UpdateUserStatusInput,
  context: RequestContext,
): Promise<AdminUserDetail> => {
  const user = (await User.findByPk(userId, {
    attributes: ['id', 'status'],
  })) as { id: number; status: UserStatus } | null;

  if (user === null) {
    throw appError('USER_NOT_FOUND');
  }

  if (input.status === 'locked') {
    if (user.id === actorId) {
      throw appError('CANNOT_MODIFY_SELF');
    }

    const isAdmin = await hasActiveAdminRole(user.id);

    if (user.status === 'active' && isAdmin) {
      const remainingAdmins = await countActiveAdmins(user.id);

      if (remainingAdmins === 0) {
        throw appError('LAST_ADMIN_PROTECTED');
      }
    }
  }

  if (user.status === input.status) {
    return getAdminUserDetail(userId);
  }

  await sequelize.transaction(async (transaction) => {
    await User.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });

    await User.update(
      {
        status: input.status,
        ...(input.status === 'active'
          ? { lockedUntil: null, failedLoginCount: 0 }
          : {}),
      },
      { where: { id: userId }, transaction },
    );

    if (input.status === 'locked') {
      await revokeUserSessions(
        userId,
        context,
        {
          reason: 'admin',
          eventType: 'session_revoked',
          transaction,
        },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'account.status_change',
        entityType: 'user',
        entityId: userId,
        description:
          input.status === 'locked'
            ? `Khóa tài khoản người dùng ${userId}.`
            : `Mở khóa tài khoản người dùng ${userId}.`,
        oldData: { status: user.status },
        newData: { status: input.status },
        context,
      },
      { transaction },
    );
  });

  invalidateUserAccessCache(userId);

  return getAdminUserDetail(userId);
};