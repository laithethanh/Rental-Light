import { Op } from 'sequelize';
import {
  Role,
  User,
  UserRole,
  type RoleScopeType,
  type UserStatus,
} from '../models';
import type {
  AdminUserDetail,
  AdminUserListItem,
  RoleAssignmentSummary,
} from '../types/rbac';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { isUserActive } from '../utils/userStatus';
import { recordActivity } from './activityLog.service';
import { resolveMediaUrl, resolveMediaUrls } from './media/media.service';
import { invalidateUserAccessCache } from './rbac.service';
import {
  countActiveAdmins,
  hasActiveAdminAssignment,
  lockAdminRoleRow,
} from './role.service';
import { listActiveSessions, revokeUserSessions, type RequestContext } from './session.service';

interface RoleRow {
  name: string;
  displayName: string;
}

interface UserRoleRow {
  id: number;
  roleId: number;
  scopeType: RoleScopeType;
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
  avatarMediaId: number | null;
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
    grantedBy: row.grantedBy,
    grantedAt: row.grantedAt,
    expiresAt: row.expiresAt,
  };
};

const toListItem = (row: AdminUserRow, avatar: string | null): AdminUserListItem => ({
  id: row.id,
  fullName: row.fullName,
  phone: row.phone,
  email: row.email,
  avatar,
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

// Allowlist tường minh: không bao giờ tải password, failedLoginCount... lên app server.
const adminUserAttributes = [
  'id',
  'fullName',
  'phone',
  'email',
  'avatarMediaId',
  'status',
  'phoneVerifiedAt',
  'emailVerifiedAt',
  'lastLoginAt',
  'createdAt',
  'updatedAt',
];

const userInclude = [
  {
    model: UserRole,
    as: 'roleAssignments',
    required: false,
    attributes: [
      'id',
      'userId',
      'roleId',
      'scopeType',
      'grantedBy',
      'grantedAt',
      'expiresAt',
    ],
    where: { revokedAt: null, ...activeWindow() },
    include: [{ model: Role, as: 'role', required: true, attributes: ['name', 'displayName'] }],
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
    attributes: adminUserAttributes,
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  const rows = result.rows as unknown as AdminUserRow[];
  const userIds = rows.map((row) => row.id);
  const avatarUrls = await resolveMediaUrls(
    rows
      .map((row) => row.avatarMediaId)
      .filter((mediaId): mediaId is number => mediaId !== null),
  );
  const assignments =
    userIds.length === 0
      ? []
      : ((await UserRole.findAll({
          where: {
            userId: { [Op.in]: userIds },
            revokedAt: null,
            ...activeWindow(),
          },
          attributes: [
            'id',
            'userId',
            'roleId',
            'scopeType',
            'grantedBy',
            'grantedAt',
            'expiresAt',
          ],
          include: [
            { model: Role, as: 'role', required: true, attributes: ['name', 'displayName'] },
          ],
        })) as unknown as (UserRoleRow & { userId: number })[]);

  const assignmentsByUser = new Map<number, UserRoleRow[]>();

  for (const assignment of assignments) {
    const list = assignmentsByUser.get(assignment.userId) ?? [];
    list.push(assignment);
    assignmentsByUser.set(assignment.userId, list);
  }

  return {
    users: rows.map((row) => ({
      ...toListItem(
        row,
        row.avatarMediaId === null ? null : (avatarUrls.get(row.avatarMediaId) ?? null),
      ),
      roles: (assignmentsByUser.get(row.id) ?? [])
        .map(toAssignmentSummary)
        .sort((left, right) => left.roleName.localeCompare(right.roleName)),
    })),
    total: result.count,
  };
};

export const getAdminUserDetail = async (userId: number): Promise<AdminUserDetail> => {
  const user = (await User.findByPk(userId, {
    attributes: adminUserAttributes,
    include: userInclude,
  })) as unknown as AdminUserRow | null;

  if (user === null) {
    throw appError('USER_NOT_FOUND');
  }

  const detail: AdminUserDetail = {
    user: toListItem(user, await resolveMediaUrl(user.avatarMediaId)),
    sessions: await listActiveSessions(userId, 0),
  };
  const grantorIds = [
    ...new Set(
      detail.user.roles
        .map((role) => role.grantedBy)
        .filter((id): id is number => id !== null),
    ),
  ];
  const grantors =
    grantorIds.length === 0
      ? []
      : ((await User.findAll({
          where: { id: { [Op.in]: grantorIds } },
          attributes: ['id', 'fullName'],
        })) as unknown as { id: number; fullName: string }[]);
  const grantorNames = new Map(grantors.map((grantor) => [grantor.id, grantor.fullName]));

  return {
    ...detail,
    user: {
      ...detail.user,
      roles: detail.user.roles.map((role) => ({
        ...role,
        grantedByName:
          role.grantedBy === null ? null : grantorNames.get(role.grantedBy) ?? null,
      })),
    },
  };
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
  if (input.status === 'locked' && actorId === userId) {
    throw appError('CANNOT_MODIFY_SELF');
  }

  await withTransactionRetry(async (transaction) => {
    // Thứ tự khóa: roles(admin) → users.
    const adminRoleId =
      input.status === 'locked' ? await lockAdminRoleRow(transaction) : null;

    const current = (await User.findByPk(userId, {
      attributes: ['id', 'status'],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as {
      id: number;
      status: UserStatus;
    } | null;

    if (current === null) {
      throw appError('USER_NOT_FOUND');
    }

    if (input.status === 'locked') {
      if (!isUserActive(current)) {
        return;
      }

      if (
        adminRoleId !== null &&
        (await hasActiveAdminAssignment(userId, adminRoleId, transaction))
      ) {
        if ((await countActiveAdmins(userId, transaction)) === 0) {
          throw appError('LAST_ADMIN_PROTECTED');
        }
      }
    } else if (current.status !== 'locked') {
      return;
    }

    const nextStatus: UserStatus = input.status === 'locked' ? 'locked' : 'active';

    // Compare-and-set trên trạng thái đọc được sau khi đã khóa row.
    const [affected] = await User.update(
      {
        status: nextStatus,
        ...(input.status === 'active'
          ? { lockedUntil: null, failedLoginCount: 0 }
          : {}),
      },
      { where: { id: userId, status: current.status }, transaction },
    );

    if (affected !== 1) {
      throw appError('STATE_CONFLICT');
    }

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
        oldData: {
          status: current.status,
        },
        newData: {
          status: nextStatus,
        },
        context,
      },
      { transaction },
    );
  });

  await invalidateUserAccessCache(userId);

  return getAdminUserDetail(userId);
};
