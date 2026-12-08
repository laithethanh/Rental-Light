import { withTransactionRetry } from '../utils/transaction';
import { STAFF_ASSIGNABLE_ROLE_NAMES } from '../constants/rbac';
import { House, Role, User, UserRole } from '../models';
import type { UserAccessSnapshot } from '../types/rbac';
import type { RequestContext } from './session.service';
import { assignRole, revokeRoleAssignment } from './role.service';
import { invalidateUserAccessCache } from './rbac.service';
import { findStaffAssignmentById, listAssignableStaffRoles, listHouseStaff } from '../repositories/staff.repository';
import { resolveMediaUrls } from './media/media.service';
import { recordActivity } from './activityLog.service';
import { appError } from '../utils/AppError';
import type { AssignStaffInput, ListStaffQuery } from '../validators/property.validator';

const plain = <T>(value: unknown): T => {
  const candidate = value as { get?: (options: { plain: true }) => unknown };
  return (typeof candidate?.get === 'function' ? candidate.get({ plain: true }) : value) as T;
};

export const getAssignableStaffRoles = async () => {
  const roles = await listAssignableStaffRoles();
  return roles.map((role) => plain<Record<string, unknown>>(role));
};

export const listStaffForHouse = async (houseId: number, query: ListStaffQuery) => {
  const house = await House.findByPk(houseId, { attributes: ['id'] });
  if (house === null) throw appError('HOUSE_NOT_FOUND');

  const result = await listHouseStaff(houseId, query);
  const rows = result.rows.map((row) => plain<Record<string, unknown>>(row));
  const mediaIds = rows
    .map((row) => {
      const user = row.user as Record<string, unknown> | undefined;
      return typeof user?.avatarMediaId === 'number' ? user.avatarMediaId : null;
    })
    .filter((id): id is number => id !== null);
  const avatarUrls = await resolveMediaUrls(mediaIds);

  return {
    staff: rows.map((row) => {
      const user = row.user as Record<string, unknown>;
      const role = row.role as Record<string, unknown>;
      const avatarMediaId = typeof user.avatarMediaId === 'number' ? user.avatarMediaId : null;
      return {
        assignment: {
          id: row.id,
          roleId: row.roleId,
          roleName: role.name,
          roleDisplayName: role.displayName,
          scopeType: row.scopeType,
          houseId: row.houseId,
          grantedBy: row.grantedBy,
          grantedAt: row.grantedAt,
          expiresAt: row.expiresAt,
        },
        user: {
          id: user.id,
          fullName: user.fullName,
          phone: user.phone,
          email: user.email,
          avatar: avatarMediaId === null ? null : (avatarUrls.get(avatarMediaId) ?? null),
          status: user.status,
          createdAt: user.createdAt,
        },
      };
    }),
    total: result.total,
  };
};

export const addStaffToHouse = async (
  actor: UserAccessSnapshot,
  houseId: number,
  input: AssignStaffInput,
  context: RequestContext,
) => {
  if ((input.userId === undefined) === (input.phone === undefined)) {
    throw appError('VALIDATION_ERROR', {
      details: [{ path: 'userId', message: 'Phải cung cấp đúng một trong userId hoặc phone.' }],
    });
  }
  if ((input.roleId === undefined) === (input.roleName === undefined)) {
    throw appError('VALIDATION_ERROR', {
      details: [{ path: 'roleId', message: 'Phải cung cấp đúng một trong roleId hoặc roleName.' }],
    });
  }

  const house = (await House.findByPk(houseId, { attributes: ['id', 'landlordId'] })) as { id: number; landlordId: number } | null;
  if (house === null) throw appError('HOUSE_NOT_FOUND');

  const user = (input.phone !== undefined
    ? await User.findOne({ where: { phone: input.phone }, attributes: ['id', 'status'] })
    : await User.findByPk(input.userId as number, { attributes: ['id', 'status'] })) as { id: number; status: string } | null;
  if (user === null) throw appError('USER_NOT_FOUND');

  const role = (input.roleName !== undefined
    ? await Role.findOne({ where: { name: input.roleName, scopeType: 'house' }, attributes: ['id', 'name', 'scopeType'] })
    : await Role.findByPk(input.roleId as number, { attributes: ['id', 'name', 'scopeType'] })) as { id: number; name: string; scopeType: string } | null;
  if (role === null || role.scopeType !== 'house' || !STAFF_ASSIGNABLE_ROLE_NAMES.includes(role.name as (typeof STAFF_ASSIGNABLE_ROLE_NAMES)[number])) {
    throw appError('STAFF_USER_NOT_ELIGIBLE', { message: 'Vai trò được chọn không phải vai trò nhân viên của nhà.' });
  }
  if (user.id === house.landlordId || user.status !== 'active') throw appError('STAFF_USER_NOT_ELIGIBLE');

  return assignRole(actor, {
    userId: user.id,
    roleId: role.id,
    houseId,
    expiresAt: input.expiresAt ?? null,
  }, context);
};

const findStaffAssignment = async (houseId: number, userId: number, assignmentId: number) => {
  const assignment = (await UserRole.findOne({
    where: { id: assignmentId, userId, houseId, scopeType: 'house', revokedAt: null },
    attributes: ['id', 'userId', 'roleId', 'houseId', 'expiresAt', 'revokedAt'],
  })) as { id: number; userId: number; roleId: number; houseId: number | null; expiresAt: Date | null; revokedAt: Date | null } | null;
  if (assignment === null) throw appError('ROLE_ASSIGNMENT_NOT_FOUND');
  const role = (await Role.findByPk(assignment.roleId, { attributes: ['id', 'name'] })) as { id: number; name: string } | null;
  if (role === null || !STAFF_ASSIGNABLE_ROLE_NAMES.includes(role.name as (typeof STAFF_ASSIGNABLE_ROLE_NAMES)[number])) {
    throw appError('ROLE_ASSIGNMENT_NOT_FOUND');
  }
  return assignment;
};

export const updateStaffAssignment = async (
  actorId: number,
  houseId: number,
  userId: number,
  assignmentId: number,
  expiresAt: Date | null,
  context: RequestContext,
) => {
  if (expiresAt !== null && expiresAt.getTime() <= Date.now()) {
    throw appError('VALIDATION_ERROR', { details: [{ path: 'expiresAt', message: 'Thời điểm hết hạn phải ở tương lai.' }] });
  }
  await findStaffAssignment(houseId, userId, assignmentId);
  await withTransactionRetry(async (transaction) => {
    const assignment = (await UserRole.findOne({
      where: { id: assignmentId, userId, houseId, scopeType: 'house', revokedAt: null },
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as { id: number; userId: number; expiresAt: Date | null } | null;
    if (assignment === null) throw appError('ROLE_ASSIGNMENT_NOT_FOUND');
    const previousExpiresAt = assignment.expiresAt;
    await UserRole.update({ expiresAt }, { where: { id: assignmentId, userId, houseId, revokedAt: null }, transaction });
    await recordActivity({
      userId: actorId,
      actionType: 'staff.assignment.update',
      entityType: 'user_role',
      entityId: assignmentId,
      description: `Cập nhật thời hạn phân công nhân viên ${userId} tại nhà ${houseId}.`,
      oldData: { expiresAt: previousExpiresAt },
      newData: { expiresAt },
      context,
    }, { transaction });
  });
  await invalidateUserAccessCache(userId);
  return { id: assignmentId, userId, houseId, expiresAt };
};

export const removeStaffFromHouse = async (
  actorId: number,
  houseId: number,
  assignmentId: number,
  context: RequestContext,
) => {
  const assignment = (await findStaffAssignmentById(houseId, assignmentId)) as {
    id: number;
    userId: number;
    roleId: number;
  } | null;
  if (assignment === null) throw appError('ROLE_ASSIGNMENT_NOT_FOUND');
  const role = (await Role.findByPk(assignment.roleId, { attributes: ['id', 'name'] })) as { id: number; name: string } | null;
  if (role === null || !STAFF_ASSIGNABLE_ROLE_NAMES.includes(role.name as (typeof STAFF_ASSIGNABLE_ROLE_NAMES)[number])) {
    throw appError('ROLE_ASSIGNMENT_NOT_FOUND');
  }
  return revokeRoleAssignment(actorId, assignment.userId, assignment.id, context);
};

