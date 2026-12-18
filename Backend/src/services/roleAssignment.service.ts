import { type Transaction } from 'sequelize';
import { ADMIN_ROLE_NAME } from '../constants/rbac';
import { Role, User, UserRole, type RoleScopeType } from '../models';
import { appError } from '../utils/AppError';

export interface EnsureRoleAssignmentInput {
  userId: number;
  roleName: string;
  scopeType: RoleScopeType;
  grantedBy: number | null;
  transaction: Transaction;
}

export interface EnsuredRoleAssignment {
  assignmentId: number;
  created: boolean;
}

/**
 * Assigns a role inside an existing transaction without the actor permission
 * checks used by the interactive admin flow. Only call this from trusted
 * system workflows (for example, KYC approval granting `landlord`).
 *
 * Mỗi tài khoản chỉ giữ duy nhất một vai trò: mọi phân quyền đang mở của user
 * sẽ bị thu hồi trước khi gán vai trò mới.
 */
export const ensureRoleAssignmentInTransaction = async (
  input: EnsureRoleAssignmentInput,
): Promise<EnsuredRoleAssignment> => {
  const role = (await Role.findOne({
    where: { name: input.roleName },
    attributes: ['id', 'name', 'scopeType'],
    transaction: input.transaction,
  })) as { id: number; name: string; scopeType: RoleScopeType } | null;

  if (role === null) {
    throw appError('ROLE_NOT_FOUND', { details: { roleName: input.roleName } });
  }

  if (role.scopeType !== input.scopeType) {
    throw appError('ROLE_SCOPE_MISMATCH');
  }

  const targetUser = (await User.findByPk(input.userId, {
    attributes: ['id'],
    transaction: input.transaction,
    lock: input.transaction.LOCK.UPDATE,
  })) as { id: number } | null;

  if (targetUser === null) {
    throw appError('USER_NOT_FOUND');
  }

  const adminRole =
    role.name === ADMIN_ROLE_NAME
      ? { id: role.id }
      : ((await Role.findOne({
          where: { name: ADMIN_ROLE_NAME },
          attributes: ['id'],
          transaction: input.transaction,
        })) as { id: number } | null);

  const openAssignments = (await UserRole.findAll({
    where: { userId: input.userId, revokedAt: null },
    transaction: input.transaction,
    lock: input.transaction.LOCK.UPDATE,
  })) as unknown as {
    id: number;
    roleId: number;
    scopeType: RoleScopeType;
    expiresAt: Date | null;
  }[];

  const notExpired = (assignment: { expiresAt: Date | null }): boolean =>
    assignment.expiresAt === null || assignment.expiresAt.getTime() > Date.now();

  const existing = openAssignments.find(
    (assignment) => assignment.roleId === role.id && notExpired(assignment),
  );

  if (existing !== undefined) {
    return { assignmentId: existing.id, created: false };
  }

  if (
    adminRole !== null &&
    role.id !== adminRole.id &&
    openAssignments.some(
      (assignment) => assignment.roleId === adminRole.id && notExpired(assignment),
    )
  ) {
    throw appError('LAST_ADMIN_PROTECTED');
  }

  const revokedAt = new Date();

  for (const assignment of openAssignments) {
    const [affected] = await UserRole.update(
      { revokedAt },
      { where: { id: assignment.id, revokedAt: null }, transaction: input.transaction },
    );

    if (affected !== 1) {
      throw appError('STATE_CONFLICT');
    }
  }

  const assignment = (await UserRole.create(
    {
      userId: input.userId,
      roleId: role.id,
      scopeType: role.scopeType,
      grantedBy: input.grantedBy,
      expiresAt: null,
      revokedAt: null,
    },
    { transaction: input.transaction },
  )) as unknown as { id: number };

  return { assignmentId: assignment.id, created: true };
};
