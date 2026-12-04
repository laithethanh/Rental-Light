import { Op, type Transaction } from 'sequelize';
import { Role, UserRole, type RoleScopeType } from '../models';
import { appError } from '../utils/AppError';

export interface EnsureRoleAssignmentInput {
  userId: number;
  roleName: string;
  scopeType: RoleScopeType;
  houseId?: number | null;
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
 * system workflows (for example, KYC approval granting `landlord_manager`).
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

  const houseId = input.scopeType === 'house' ? (input.houseId ?? null) : null;

  const existing = (await UserRole.findOne({
    where: {
      userId: input.userId,
      roleId: role.id,
      revokedAt: null,
      ...(houseId === null ? { houseId: { [Op.is]: null } } : { houseId }),
    },
    transaction: input.transaction,
    lock: input.transaction.LOCK.UPDATE,
  })) as
    | {
        id: number;
        scopeType: RoleScopeType;
        expiresAt: Date | null;
      }
    | null;

  if (existing !== null) {
    const stillActive =
      existing.expiresAt === null || existing.expiresAt.getTime() > Date.now();

    if (stillActive && existing.scopeType === input.scopeType) {
      return { assignmentId: existing.id, created: false };
    }

    await UserRole.update(
      { revokedAt: new Date() },
      { where: { id: existing.id }, transaction: input.transaction },
    );
  }

  const assignment = (await UserRole.create(
    {
      userId: input.userId,
      roleId: role.id,
      scopeType: role.scopeType,
      houseId,
      grantedBy: input.grantedBy,
      expiresAt: null,
      revokedAt: null,
    },
    { transaction: input.transaction },
  )) as unknown as { id: number };

  return { assignmentId: assignment.id, created: true };
};
