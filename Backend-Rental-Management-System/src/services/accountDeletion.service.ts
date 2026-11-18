import { randomUUID } from 'node:crypto';
import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import {
  ActivityLog,
  Bill,
  Contract,
  ContractOccupant,
  ContractSettlement,
  Deposit,
  DepositRefundTransfer,
  DeviceToken,
  House,
  LandlordPayout,
  LandlordProfile,
  MaintenanceRequest,
  MoveOutRequest,
  Notification,
  OtpCode,
  Payment,
  RentalRequest,
  Role,
  sequelize,
  UserIdentity,
  UserRole,
} from '../models';
import type { RoleAttributes, RoleCreationAttributes, UserAttributes } from '../models';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';
import { maskOtpTarget } from '../utils/otp';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import type { DeleteMeInput } from '../validators/me.validator';
import { hashPassword, verifyPassword } from './password.service';
import { invalidateUserAccessCache } from './rbac.service';
import { revokeUserSessions } from './session.service';
import type { RequestContext } from './session.service';
import { getAuthenticatedUser } from './user.service';

const BLOCKING_CONTRACT_STATUSES = ['draft', 'pending_signature', 'active'];
const OPEN_DEPOSIT_STATUSES = ['pending', 'held'];
const OUTSTANDING_BILL_STATUSES = ['unpaid', 'partial', 'overdue'];
const PENDING_PAYMENT_STATUSES = ['pending', 'awaiting_confirmation'];
const PENDING_MOVE_OUT_STATUSES = ['pending', 'approved'];
const OPEN_MAINTENANCE_STATUSES = ['open', 'assigned', 'processing'];
const PENDING_RENTAL_REQUEST_STATUSES = ['pending', 'confirmed'];
const PENDING_PAYOUT_STATUSES = ['pending', 'processing'];

type RoleInstance = ModelInstance<RoleAttributes, RoleCreationAttributes>;

export type AccountDeletionBlockerCode =
  | 'ACTIVE_CONTRACTS_AS_TENANT'
  | 'ACTIVE_CONTRACTS_AS_OCCUPANT'
  | 'ACTIVE_CONTRACTS_AS_LANDLORD'
  | 'OPEN_DEPOSITS'
  | 'PENDING_REFUND_TRANSFERS'
  | 'OUTSTANDING_BILLS'
  | 'PENDING_PAYMENTS'
  | 'OPEN_SETTLEMENTS'
  | 'PENDING_MOVE_OUT_REQUESTS'
  | 'OPEN_MAINTENANCE_REQUESTS'
  | 'PENDING_RENTAL_REQUESTS'
  | 'PENDING_PAYOUTS'
  | 'OWNED_HOUSES'
  | 'ACTIVE_HOUSE_ROLES'
  | 'LAST_ADMIN';

export interface AccountDeletionBlocker {
  code: AccountDeletionBlockerCode;
  count: number;
}

const blocker = (
  code: AccountDeletionBlockerCode,
  count: number,
): AccountDeletionBlocker | null => (count > 0 ? { code, count } : null);

export const collectAccountDeletionBlockers = async (
  userId: number,
  transaction: Transaction,
): Promise<AccountDeletionBlocker[]> => {
  const now = new Date();
  const activeExpiry = { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }] };

  const [
    contractsAsTenant,
    contractsAsOccupant,
    contractsAsLandlord,
    openDeposits,
    pendingRefundTransfers,
    outstandingBills,
    pendingPayments,
    openSettlements,
    pendingMoveOutRequests,
    openMaintenanceRequests,
    pendingRentalRequests,
    pendingPayouts,
    ownedHouses,
    activeHouseRoles,
  ] = await Promise.all([
    Contract.count({
      where: {
        tenantId: userId,
        status: { [Op.in]: BLOCKING_CONTRACT_STATUSES },
      },
      transaction,
    }),
    ContractOccupant.count({
      where: { userId, moveOutDate: null },
      include: [
        {
          model: Contract,
          as: 'contract',
          required: true,
          where: { status: { [Op.in]: BLOCKING_CONTRACT_STATUSES } },
        },
      ],
      transaction,
    }),
    Contract.count({
      where: {
        landlordId: userId,
        status: { [Op.in]: BLOCKING_CONTRACT_STATUSES },
      },
      transaction,
    }),
    Deposit.count({
      where: {
        userId,
        status: { [Op.in]: OPEN_DEPOSIT_STATUSES },
      },
      transaction,
    }),
    DepositRefundTransfer.count({
      where: { status: 'pending' },
      include: [
        {
          model: Deposit,
          as: 'deposit',
          required: true,
          where: { userId },
        },
      ],
      transaction,
    }),
    Bill.count({
      where: { status: { [Op.in]: OUTSTANDING_BILL_STATUSES } },
      include: [
        {
          model: Contract,
          as: 'contract',
          required: true,
          where: { tenantId: userId },
        },
      ],
      transaction,
    }),
    Payment.count({
      where: {
        payerId: userId,
        status: { [Op.in]: PENDING_PAYMENT_STATUSES },
      },
      transaction,
    }),
    ContractSettlement.count({
      where: { status: { [Op.ne]: 'completed' } },
      include: [
        {
          model: Contract,
          as: 'contract',
          required: true,
          where: { tenantId: userId },
        },
      ],
      transaction,
    }),
    MoveOutRequest.count({
      where: {
        requestedBy: userId,
        status: { [Op.in]: PENDING_MOVE_OUT_STATUSES },
      },
      transaction,
    }),
    MaintenanceRequest.count({
      where: {
        tenantId: userId,
        status: { [Op.in]: OPEN_MAINTENANCE_STATUSES },
      },
      transaction,
    }),
    RentalRequest.count({
      where: {
        userId,
        status: { [Op.in]: PENDING_RENTAL_REQUEST_STATUSES },
      },
      transaction,
    }),
    LandlordPayout.count({
      where: {
        landlordId: userId,
        status: { [Op.in]: PENDING_PAYOUT_STATUSES },
      },
      transaction,
    }),
    House.count({
      where: { landlordId: userId },
      transaction,
    }),
    UserRole.count({
      where: {
        userId,
        scopeType: 'house',
        revokedAt: null,
        ...activeExpiry,
      },
      transaction,
    }),
  ]);

  const blockers = [
    blocker('ACTIVE_CONTRACTS_AS_TENANT', contractsAsTenant),
    blocker('ACTIVE_CONTRACTS_AS_OCCUPANT', contractsAsOccupant),
    blocker('ACTIVE_CONTRACTS_AS_LANDLORD', contractsAsLandlord),
    blocker('OPEN_DEPOSITS', openDeposits),
    blocker('PENDING_REFUND_TRANSFERS', pendingRefundTransfers),
    blocker('OUTSTANDING_BILLS', outstandingBills),
    blocker('PENDING_PAYMENTS', pendingPayments),
    blocker('OPEN_SETTLEMENTS', openSettlements),
    blocker('PENDING_MOVE_OUT_REQUESTS', pendingMoveOutRequests),
    blocker('OPEN_MAINTENANCE_REQUESTS', openMaintenanceRequests),
    blocker('PENDING_RENTAL_REQUESTS', pendingRentalRequests),
    blocker('PENDING_PAYOUTS', pendingPayouts),
    blocker('OWNED_HOUSES', ownedHouses),
    blocker('ACTIVE_HOUSE_ROLES', activeHouseRoles),
  ].filter((item): item is AccountDeletionBlocker => item !== null);

  const adminRole = (await Role.findOne({
    where: { name: 'admin' },
    transaction,
  })) as RoleInstance | null;

  if (adminRole !== null) {
    const userAdminAssignments = await UserRole.count({
      where: {
        userId,
        roleId: adminRole.id,
        revokedAt: null,
        ...activeExpiry,
      },
      transaction,
    });

    if (userAdminAssignments > 0) {
      const activeAdminCount = await UserRole.count({
        where: {
          roleId: adminRole.id,
          revokedAt: null,
          ...activeExpiry,
        },
        distinct: true,
        col: 'userId',
        transaction,
      });

      if (activeAdminCount <= 1) {
        blockers.push({ code: 'LAST_ADMIN', count: 1 });
      }
    }
  }

  return blockers;
};

export const deleteMyAccount = async (
  userId: number,
  input: DeleteMeInput,
  context: RequestContext,
): Promise<void> => {
  const anonymizedPassword = await hashPassword(randomUUID());
  const transaction = await sequelize.transaction();
  let committed = false;

  try {
    const user = await getAuthenticatedUser(userId, { transaction, lockForUpdate: true });
    const passwordMatches = await verifyPassword(user.password, input.currentPassword);

    if (!passwordMatches) {
      throw appError('PASSWORD_INCORRECT');
    }

    const blockers = await collectAccountDeletionBlockers(userId, transaction);

    if (blockers.length > 0) {
      throw appError('ACCOUNT_DELETE_BLOCKED', { details: blockers });
    }

    const now = new Date();
    const suffix = userId.toString(36);
    const oldPhone = user.phone;
    const oldEmail = user.email;

    const userUpdates: Partial<UserAttributes> = {
      fullName: 'Tài khoản đã xóa',
      phone: `del_${suffix}`,
      email: `deleted+${suffix}@deleted.local`,
      avatar: null,
      password: anonymizedPassword,
      status: 'locked',
      phoneVerifiedAt: null,
      emailVerifiedAt: null,
      failedLoginCount: 0,
      lockedUntil: null,
    };

    await user.update(userUpdates, { transaction });

    await UserIdentity.update(
      {
        idCardNumber: null,
        idCardHash: null,
        idCardIssuedDate: null,
        idCardIssuedPlace: null,
        dateOfBirth: null,
        gender: null,
        hometown: null,
        permanentAddress: null,
        idCardFrontUrl: null,
        idCardBackUrl: null,
      },
      { where: { userId }, transaction },
    );

    await LandlordProfile.update(
      {
        displayName: null,
        taxCode: null,
        kycStatus: 'suspended',
        rejectReason: null,
      },
      { where: { userId }, transaction },
    );

    await UserRole.update(
      { revokedAt: now },
      { where: { userId, revokedAt: null }, transaction },
    );

    await revokeUserSessions(userId, context, {
      reason: 'logout_all',
      eventType: 'logout_all',
      transaction,
    });

    await DeviceToken.destroy({ where: { userId }, transaction });
    await Notification.destroy({ where: { userId }, transaction });

    const oldTargets = [oldPhone, oldEmail].filter((value): value is string => value !== null);

    await OtpCode.destroy({ where: { userId }, transaction });

    if (oldTargets.length > 0) {
      await OtpCode.destroy({
        where: { target: { [Op.in]: oldTargets } },
        transaction,
      });
    }

    await ActivityLog.create(
      {
        userId,
        actionType: 'account_deleted',
        entityType: 'user',
        entityId: userId,
        description: 'Tài khoản đã được xóa và ẩn danh.',
        oldData: {
          phone: maskOtpTarget('sms', oldPhone),
          email: oldEmail === null ? null : maskOtpTarget('email', oldEmail),
        },
        newData: null,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      { transaction },
    );

    await user.destroy({ transaction });

    await transaction.commit();
    committed = true;
    invalidateUserAccessCache(userId);
  } catch (error) {
    if (!committed) {
      await transaction.rollback();
    }

    if (error instanceof UniqueConstraintError) {
      throw mapUniqueConstraintError(error);
    }

    throw error;
  }
};
