import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { scanRedisKeys } from '../../config/redis';
import {
  ActivityLog,
  DeviceToken,
  Notification,
  Session,
  UserRole,
} from '../../models';
import {
  collectAccountDeletionBlockers,
  deleteMyAccount,
  type AccountDeletionBlockerCode,
} from '../../services/accountDeletion.service';
import { hashPassword } from '../../services/password.service';
import { lockAdminRoleRow } from '../../services/role.service';
import { createSessionWithTokens } from '../../services/session.service';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createContractSettlement,
  createDeposit,
  createHouse,
  createMaintenanceRequest,
  createMoveOutRequest,
  createPayment,
  createPaymentRefund,
  createPayout,
  createPayoutItem,
  createRecovery,
  createRefundTransfer,
  createRentalRequest,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  insertRow,
  nextSequence,
} from '../helpers/factories';
import { createTestOtp, getTestOtp } from '../helpers/otp';

const context = { userAgent: 'vitest-agent/1.0', ipAddress: '10.5.5.5' };
const PASSWORD = 'delete-account-password';
let passwordHash: string;

const blockerCodes = async (userId: number): Promise<AccountDeletionBlockerCode[]> => {
  const transaction = await sequelize.transaction();

  try {
    const adminRoleId = await lockAdminRoleRow(transaction);
    const rows = await sequelize.query<{ status: 'active' | 'locked' | 'pending_landlord_upgrade' }>(
      'SELECT status FROM users WHERE id = ?',
      { replacements: [userId], type: QueryTypes.SELECT },
    );
    const blockers = await collectAccountDeletionBlockers(
      userId,
      rows[0]?.status ?? 'active',
      adminRoleId,
      transaction,
    );
    return blockers.map((blocker) => blocker.code);
  } finally {
    await transaction.rollback();
  }
};

const createAccount = async (overrides: Parameters<typeof createUser>[1] = {}) =>
  createUser(sequelize, overrides);

const rawUser = async (userId: number) =>
  (
    await sequelize.query<{
      fullName: string;
      phone: string;
      email: string | null;
      status: string;
      password: string;
      phoneVerifiedAt: Date | null;
      emailVerifiedAt: Date | null;
      deletedAt: Date | null;
    }>('SELECT * FROM users WHERE id = ?', {
      replacements: [userId],
      type: QueryTypes.SELECT,
    })
  )[0];

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('collectAccountDeletionBlockers', () => {
  it('reports every blocking relation at once', async () => {
    const user = await createUser(sequelize, { password: passwordHash });
    const other = await createUser(sequelize);

    const ownedHouse = await createHouse(sequelize, user);
    const tenantRoom = await createRoom(sequelize, ownedHouse, { status: 'partially_rented' });
    const landlordRoom = await createRoom(sequelize, ownedHouse, { status: 'partially_rented' });

    const asTenant = await createContract(sequelize, {
      roomId: tenantRoom,
      landlordId: other,
      tenantId: user,
    });
    await createContract(sequelize, {
      roomId: landlordRoom,
      landlordId: user,
      tenantId: other,
    });

    await insertRow(sequelize, 'contract_occupants', {
      contractId: asTenant,
      userId: user,
      fullName: 'Occupant User',
    });

    const deposit = await createDeposit(sequelize, { userId: user, roomId: tenantRoom });
    await createRefundTransfer(sequelize, deposit, { status: 'pending' });

    await createBill(sequelize, { contractId: asTenant, landlordId: other }, { status: 'unpaid' });
    await createPayment(
      sequelize,
      { payerId: user, landlordId: other },
      { status: 'awaiting_confirmation' },
    );
    const refundablePayment = await createPayment(
      sequelize,
      { payerId: user, landlordId: other },
      { status: 'success' },
    );
    await createPaymentRefund(sequelize, refundablePayment, { status: 'processing' });

    const payoutPayment = await createPayment(
      sequelize,
      { payerId: other, landlordId: user },
      { status: 'success' },
    );
    const recoveryPayout = await createPayout(sequelize, user, { status: 'paid' });
    const payoutItem = await createPayoutItem(sequelize, {
      payoutId: recoveryPayout,
      paymentId: payoutPayment,
    });
    const refundForRecovery = await createPaymentRefund(sequelize, payoutPayment, {
      status: 'success',
    });
    await createRecovery(sequelize, { payoutItemId: payoutItem, refundId: refundForRecovery });
    await createContractSettlement(sequelize, asTenant, { status: 'confirmed' });
    await createMoveOutRequest(sequelize, { contractId: asTenant, requestedBy: user });
    await createMaintenanceRequest(sequelize, { roomId: tenantRoom, tenantId: user });
    await createRentalRequest(sequelize, { userId: user, roomId: tenantRoom });
    await createPayout(sequelize, user, { status: 'processing' });
    await createRoleAssignment(sequelize, {
      userId: user,
      roleId: await findRoleId(sequelize, 'house_caretaker'),
      scopeType: 'house',
      houseId: ownedHouse,
    });

    expect((await blockerCodes(user)).sort()).toEqual(
      [
        'ACTIVE_CONTRACTS_AS_TENANT',
        'ACTIVE_CONTRACTS_AS_OCCUPANT',
        'ACTIVE_CONTRACTS_AS_LANDLORD',
        'OPEN_DEPOSITS',
        'PENDING_REFUND_TRANSFERS',
        'OUTSTANDING_BILLS',
        'PENDING_PAYMENTS',
        'PENDING_PAYMENT_REFUNDS',
        'PENDING_PAYOUT_REFUND_RECOVERIES',
        'OPEN_SETTLEMENTS',
        'PENDING_MOVE_OUT_REQUESTS',
        'OPEN_MAINTENANCE_REQUESTS',
        'PENDING_RENTAL_REQUESTS',
        'PENDING_PAYOUTS',
        'OWNED_HOUSES',
        'ACTIVE_HOUSE_ROLES',
      ].sort(),
    );
  });

  it('ignores finished or inactive records', async () => {
    const user = await createUser(sequelize, { password: passwordHash });
    const other = await createUser(sequelize);
    const house = await createHouse(sequelize, other);
    const room = await createRoom(sequelize, house);
    const contract = await createContract(
      sequelize,
      { roomId: room, landlordId: other, tenantId: user },
      { status: 'finished' },
    );
    const deposit = await createDeposit(
      sequelize,
      { userId: user, roomId: room },
      { status: 'refunded' },
    );
    await createRefundTransfer(sequelize, deposit, { status: 'success' });
    await createBill(sequelize, { contractId: contract, landlordId: other }, { status: 'paid' });
    await createPayment(sequelize, { payerId: user, landlordId: other }, { status: 'success' });
    await createContractSettlement(sequelize, contract, { status: 'completed' });
    await createMoveOutRequest(
      sequelize,
      { contractId: contract, requestedBy: user },
      { status: 'completed' },
    );
    await createMaintenanceRequest(
      sequelize,
      { roomId: room, tenantId: user },
      { status: 'fixed' },
    );
    await createRentalRequest(
      sequelize,
      { userId: user, roomId: room },
      { status: 'rejected' },
    );
    await createPayout(sequelize, user, { status: 'paid' });
    await insertRow(sequelize, 'user_roles', {
      userId: user,
      roleId: await findRoleId(sequelize, 'house_caretaker'),
      scopeType: 'house',
      houseId: house,
      expiresAt: new Date(Date.now() - 1_000),
    });

    expect(await blockerCodes(user)).toEqual([]);
  });

  it('protects the last active administrator', async () => {
    const admin = await createAccount({ password: passwordHash });
    const roleId = await findRoleId(sequelize, 'admin');
    await createRoleAssignment(sequelize, {
      userId: admin,
      roleId,
      scopeType: 'platform',
    });

    expect(await blockerCodes(admin)).toEqual(['LAST_ADMIN']);

    const second = await createAccount({ password: passwordHash });
    await createRoleAssignment(sequelize, {
      userId: second,
      roleId,
      scopeType: 'platform',
    });

    expect(await blockerCodes(admin)).toEqual([]);
  });

  it('does not protect a locked admin account', async () => {
    const admin = await createAccount({ password: passwordHash, status: 'locked' });
    await createRoleAssignment(sequelize, {
      userId: admin,
      roleId: await findRoleId(sequelize, 'admin'),
      scopeType: 'platform',
    });

    expect(await blockerCodes(admin)).toEqual([]);
  });
});

describe('deleteMyAccount', () => {
  it('anonymizes the account and clears personal records', async () => {
    const user = await createUser(sequelize, {
      password: passwordHash,
      phone: '0907777888',
      email: 'delete-me@example.com',
    });
    const landlord = await createUser(sequelize);
    const issued = await createSessionWithTokens(user, context);
    await insertRow(sequelize, 'user_identities', {
      userId: user,
      idCardNumber: '079012345678',
      idCardHash: 'a'.repeat(64),
      idCardIssuedPlace: 'HCM',
      hometown: 'Hue',
      permanentAddress: '1 Old Street',
    });
    await insertRow(sequelize, 'landlord_profiles', {
      userId: user,
      displayName: 'Public Name',
      taxCode: 'TAX123',
      kycStatus: 'approved',
    });
    await insertRow(sequelize, 'device_tokens', {
      userId: user,
      token: `device-${nextSequence()}`,
      platform: 'android',
    });
    await insertRow(sequelize, 'notifications', {
      userId: user,
      title: 'Hello',
      type: 'system',
    });
    await createTestOtp({
      userId: user,
      target: 'other@example.com',
      channel: 'email',
      purpose: 'change_email',
    });
    await createTestOtp({
      userId: null,
      target: '0907777888',
      channel: 'sms',
      purpose: 'register',
    });

    await deleteMyAccount(user, { currentPassword: PASSWORD }, context);

    const stored = await rawUser(user);
    const identity = await sequelize.query<Record<string, unknown>>(
      'SELECT * FROM user_identities WHERE userId = ?',
      { replacements: [user], type: QueryTypes.SELECT },
    );
    const profile = await sequelize.query<Record<string, unknown>>(
      'SELECT * FROM landlord_profiles WHERE userId = ?',
      { replacements: [user], type: QueryTypes.SELECT },
    );

    expect(stored).toMatchObject({
      fullName: 'Tài khoản đã xóa',
      phone: `del_${user.toString(36)}`,
      email: `deleted+${user.toString(36)}@deleted.local`,
      status: 'locked',
      phoneVerifiedAt: null,
      emailVerifiedAt: null,
    });
    expect(stored?.deletedAt).toBeInstanceOf(Date);
    expect(stored?.password).not.toBe(passwordHash);

    expect(identity[0]).toMatchObject({
      idCardNumber: null,
      idCardHash: null,
      idCardIssuedPlace: null,
      hometown: null,
      permanentAddress: null,
    });
    expect(profile[0]).toMatchObject({
      displayName: null,
      taxCode: null,
      kycStatus: 'suspended',
    });

    expect(await Session.count({ where: { userId: user, revokedAt: null } })).toBe(0);
    expect((await sequelize.query<{ id: number }>('SELECT id FROM sessions WHERE id = ?', {
      replacements: [issued.sessionId],
      type: QueryTypes.SELECT,
    }))[0]?.id).toBe(issued.sessionId);
    expect(await DeviceToken.count({ where: { userId: user } })).toBe(0);
    expect(await Notification.count({ where: { userId: user } })).toBe(0);
    await expect(getTestOtp({
      userId: user,
      target: 'other@example.com',
      channel: 'email',
      purpose: 'change_email',
    })).resolves.toBeNull();
    await expect(getTestOtp({
      userId: null,
      target: '0907777888',
      channel: 'sms',
      purpose: 'register',
    })).resolves.toBeNull();
    expect(await scanRedisKeys(`otp:index:user:${user}`)).toEqual([]);
    expect(await scanRedisKeys('otp:index:target:*')).toEqual([]);
    expect(await UserRole.count({ where: { userId: user, revokedAt: null } })).toBe(0);


    expect(await ActivityLog.count({ where: { actionType: 'account_deleted' } })).toBe(1);
    const auditRow = await sequelize.query<{ oldData: string | null }>(
      "SELECT oldData FROM activity_logs WHERE actionType = 'account_deleted'",
      { type: QueryTypes.SELECT },
    );
    expect(auditRow[0]?.oldData ?? '').not.toContain('0907777888');
    expect(auditRow[0]?.oldData ?? '').not.toContain('delete-me@example.com');

    expect(await createUser(sequelize, { phone: '0907777888' })).toBeGreaterThan(0);
    expect(landlord).toBeGreaterThan(0);
  });

  it('requires the current password', async () => {
    const user = await createUser(sequelize, { password: passwordHash });

    await expect(
      deleteMyAccount(user, { currentPassword: 'wrong-password' }, context),
    ).rejects.toMatchObject({ code: 'PASSWORD_INCORRECT' });

    expect((await rawUser(user))?.deletedAt).toBeNull();
  });

  it('returns blocker details for a tenant with an active contract', async () => {
    const user = await createUser(sequelize, { password: passwordHash });
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    await createContract(sequelize, { roomId: room, landlordId: landlord, tenantId: user });

    await expect(
      deleteMyAccount(user, { currentPassword: PASSWORD }, context),
    ).rejects.toMatchObject({
      code: 'ACCOUNT_DELETE_BLOCKED',
      details: [expect.objectContaining({ code: 'ACTIVE_CONTRACTS_AS_TENANT', count: 1 })],
    });

    expect((await rawUser(user))?.deletedAt).toBeNull();
  });

  it('refuses to delete the last active admin', async () => {
    const admin = await createUser(sequelize, { password: passwordHash });
    await createRoleAssignment(sequelize, {
      userId: admin,
      roleId: await findRoleId(sequelize, 'admin'),
      scopeType: 'platform',
    });

    await expect(
      deleteMyAccount(admin, { currentPassword: PASSWORD }, context),
    ).rejects.toMatchObject({
      code: 'ACCOUNT_DELETE_BLOCKED',
      details: [expect.objectContaining({ code: 'LAST_ADMIN', count: 1 })],
    });
  });

  it('deletes a locked admin because it is not active', async () => {
    const admin = await createUser(sequelize, {
      password: passwordHash,
      status: 'locked',
    });
    await createRoleAssignment(sequelize, {
      userId: admin,
      roleId: await findRoleId(sequelize, 'admin'),
      scopeType: 'platform',
    });

    await deleteMyAccount(admin, { currentPassword: PASSWORD }, context);

    expect((await rawUser(admin))?.deletedAt).toBeInstanceOf(Date);
  });

  it('deletes an admin when another active admin remains', async () => {
    const admin = await createUser(sequelize, { password: passwordHash });
    const keeper = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'admin');
    await createRoleAssignment(sequelize, { userId: admin, roleId, scopeType: 'platform' });
    await createRoleAssignment(sequelize, { userId: keeper, roleId, scopeType: 'platform' });

    await deleteMyAccount(admin, { currentPassword: PASSWORD }, context);

    expect((await rawUser(admin))?.deletedAt).toBeInstanceOf(Date);
    expect((await rawUser(keeper))?.deletedAt).toBeNull();
  });

  it('keeps the sessions of other users untouched', async () => {
    const user = await createUser(sequelize, { password: passwordHash });
    const other = await createUser(sequelize);
    const otherSession = await createSessionWithTokens(other, context);

    await deleteMyAccount(user, { currentPassword: PASSWORD }, context);

    const kept = await sequelize.query<{ revokedAt: Date | null }>(
      'SELECT revokedAt FROM sessions WHERE id = ?',
      { replacements: [otherSession.sessionId], type: QueryTypes.SELECT },
    );
    expect(kept[0]?.revokedAt).toBeNull();
  });
});
