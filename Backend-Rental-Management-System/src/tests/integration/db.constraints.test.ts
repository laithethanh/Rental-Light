import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  expectCheckViolation,
  expectDuplicateEntry,
  expectForeignKeyViolation,
  expectMySqlError,
} from '../helpers/assertions';
import { resetDatabase } from '../helpers/database';
import {
  createBankAccount,
  createBill,
  createContract,
  createContractSettlement,
  createDeposit,
  createHouse,
  createPayment,
  createPaymentRefund,
  createPayout,
  createPayoutItem,
  createRecovery,
  createRefundTransfer,
  createRoleAssignment,
  createRoom,
  createRoomService,
  createService,
  createUsage,
  createUser,
  findRoleId,
  insertRow,
  nextSequence,
  updateRow,
} from '../helpers/factories';

interface BillingContext {
  landlord: number;
  tenant: number;
  house: number;
  room: number;
  contract: number;
  bill: number;
}

const createBillingContext = async (): Promise<BillingContext> => {
  const landlord = await createUser(sequelize);
  const tenant = await createUser(sequelize);
  const house = await createHouse(sequelize, landlord);
  const room = await createRoom(sequelize, house);
  const contract = await createContract(sequelize, {
    roomId: room,
    landlordId: landlord,
    tenantId: tenant,
  });
  const bill = await createBill(sequelize, { contractId: contract, landlordId: landlord });

  return { landlord, tenant, house, room, contract, bill };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('users constraints', () => {
  it('rejects a duplicate phone number', async () => {
    const phone = '0901234567';
    await createUser(sequelize, { phone });

    await expectDuplicateEntry(() => createUser(sequelize, { phone }));
  });

  it('rejects a duplicate email', async () => {
    const email = 'duplicate@example.com';
    await createUser(sequelize, { email });

    await expectDuplicateEntry(() => createUser(sequelize, { email }));
  });

  it('allows many users without an email (NULL is not a duplicate)', async () => {
    await createUser(sequelize, { email: null });
    await createUser(sequelize, { email: null });

    const rows = await sequelize.query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM users WHERE email IS NULL',
      { type: QueryTypes.SELECT },
    );

    expect(Number(rows[0]?.total)).toBe(2);
  });

  it('requires fullName', async () => {
    await expectMySqlError(
      () => insertRow(sequelize, 'users', { phone: '0900000001', password: 'hash' }),
      1364,
    );
  });

  it('rejects an unknown status value', async () => {
    await expectMySqlError(
      () =>
        insertRow(sequelize, 'users', {
          fullName: 'Bad Status',
          phone: '0900000002',
          password: 'hash',
          status: 'bogus',
        }),
      1265,
    );
  });
});

describe('houses constraints', () => {
  it('rejects a duplicate slug', async () => {
    const landlord = await createUser(sequelize);
    const slug = 'duplicate-slug';
    await createHouse(sequelize, landlord, { slug });

    await expectDuplicateEntry(() => createHouse(sequelize, landlord, { slug }));
  });

  it('requires at least one payment mode', async () => {
    const landlord = await createUser(sequelize);

    await expectCheckViolation(() =>
      createHouse(sequelize, landlord, {
        allowDirectPayment: false,
        allowPlatformPayment: false,
      }),
    );
  });

  it('rejects a latitude outside [-90, 90]', async () => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);

    await expectCheckViolation(() =>
      sequelize.query('UPDATE houses SET latitude = 91 WHERE id = ?', {
        replacements: [house],
      }),
    );
  });

  it('accepts a single enabled payment mode', async () => {
    const landlord = await createUser(sequelize);

    const house = await createHouse(sequelize, landlord, {
      allowDirectPayment: false,
      allowPlatformPayment: true,
    });

    expect(house).toBeGreaterThan(0);
  });
});

describe('rooms constraints', () => {
  it('rejects the same room number inside one house', async () => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    await createRoom(sequelize, house, { roomNumber: '101' });

    await expectDuplicateEntry(() => createRoom(sequelize, house, { roomNumber: '101' }));
  });

  it('allows the same room number in different houses', async () => {
    const landlord = await createUser(sequelize);
    const firstHouse = await createHouse(sequelize, landlord);
    const secondHouse = await createHouse(sequelize, landlord);

    await createRoom(sequelize, firstHouse, { roomNumber: '101' });
    const second = await createRoom(sequelize, secondHouse, { roomNumber: '101' });

    expect(second).toBeGreaterThan(0);
  });

  it('rejects a negative listing price', async () => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);

    await expectCheckViolation(() => createRoom(sequelize, house, { priceRoom: '-1.00' }));
  });

  it('rejects currentPeople greater than maxPeople', async () => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);

    await expectCheckViolation(() =>
      createRoom(sequelize, house, { maxPeople: 2, currentPeople: 3 }),
    );
  });

  it('rejects a room whose house does not exist', async () => {
    await expectForeignKeyViolation(() => createRoom(sequelize, 999_999));
  });
});

describe('services and room_services constraints', () => {
  it('rejects a duplicate service name inside one house', async () => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    await createService(sequelize, house, { name: 'Electric' });

    await expectDuplicateEntry(() => createService(sequelize, house, { name: 'Electric' }));
  });

  it('allows the same service name in different houses', async () => {
    const landlord = await createUser(sequelize);
    const firstHouse = await createHouse(sequelize, landlord);
    const secondHouse = await createHouse(sequelize, landlord);

    await createService(sequelize, firstHouse, { name: 'Electric' });
    const second = await createService(sequelize, secondHouse, { name: 'Electric' });

    expect(second).toBeGreaterThan(0);
  });

  it('rejects a negative service price', async () => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);

    await expectCheckViolation(() => createService(sequelize, house, { price: '-0.01' }));
  });

  it('rejects linking a room and a service from different houses', async () => {
    const landlord = await createUser(sequelize);
    const houseA = await createHouse(sequelize, landlord);
    const houseB = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, houseA);
    const service = await createService(sequelize, houseB);

    await expectForeignKeyViolation(() =>
      createRoomService(sequelize, { roomId: room, serviceId: service, houseId: houseA }),
    );
  });

  it('rejects a room service with zero quantity', async () => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    const service = await createService(sequelize, house);

    await expectCheckViolation(() =>
      createRoomService(
        sequelize,
        { roomId: room, serviceId: service, houseId: house },
        { quantity: '0.00' },
      ),
    );
  });
});

describe('user_roles constraints', () => {
  it('requires houseId when scopeType is house', async () => {
    const user = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_manager');

    await expectCheckViolation(() =>
      insertRow(sequelize, 'user_roles', {
        userId: user,
        roleId,
        scopeType: 'house',
        houseId: null,
      }),
    );
  });

  it('forbids houseId when scopeType is self', async () => {
    const user = await createUser(sequelize);
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const roleId = await findRoleId(sequelize, 'tenant');

    await expectCheckViolation(() =>
      insertRow(sequelize, 'user_roles', {
        userId: user,
        roleId,
        scopeType: 'self',
        houseId: house,
      }),
    );
  });

  it('requires the role scopeType to match the assignment scopeType', async () => {
    const user = await createUser(sequelize);
    const tenantRoleId = await findRoleId(sequelize, 'tenant');

    await expectForeignKeyViolation(() =>
      insertRow(sequelize, 'user_roles', {
        userId: user,
        roleId: tenantRoleId,
        scopeType: 'platform',
      }),
    );
  });

  it('rejects two active assignments of the same role and scope', async () => {
    const user = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    await createRoleAssignment(sequelize, { userId: user, roleId, scopeType: 'self' });

    await expectDuplicateEntry(() =>
      createRoleAssignment(sequelize, { userId: user, roleId, scopeType: 'self' }),
    );
  });

  it('allows re-granting a role after the previous assignment was revoked', async () => {
    const user = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    const first = await createRoleAssignment(sequelize, {
      userId: user,
      roleId,
      scopeType: 'self',
    });
    await updateRow(sequelize, 'user_roles', first, { revokedAt: new Date() });

    const second = await createRoleAssignment(sequelize, {
      userId: user,
      roleId,
      scopeType: 'self',
    });

    expect(second).not.toBe(first);
  });

  it('allows many revoked assignments of the same role', async () => {
    const user = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    const revokedAt = new Date();

    for (let index = 0; index < 3; index += 1) {
      const id = await createRoleAssignment(sequelize, {
        userId: user,
        roleId,
        scopeType: 'self',
      });
      await updateRow(sequelize, 'user_roles', id, { revokedAt });
    }

    const rows = await sequelize.query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM user_roles WHERE userId = ? AND revokedAt IS NOT NULL',
      { replacements: [user], type: QueryTypes.SELECT },
    );

    expect(Number(rows[0]?.total)).toBe(3);
  });

  it('rejects a house-scoped assignment for a missing house', async () => {
    const user = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_manager');

    await expectForeignKeyViolation(() =>
      createRoleAssignment(sequelize, {
        userId: user,
        roleId,
        scopeType: 'house',
        houseId: 999_999,
      }),
    );
  });
});

describe('contracts constraints', () => {
  it('rejects a duplicate contract code', async () => {
    const context = await createBillingContext();
    const code = 'HD-DUPLICATE';

    await createContract(
      sequelize,
      {
        roomId: context.room,
        landlordId: context.landlord,
        tenantId: context.tenant,
      },
      { contractCode: code, status: 'finished' },
    );

    await expectDuplicateEntry(() =>
      createContract(
        sequelize,
        {
          roomId: context.room,
          landlordId: context.landlord,
          tenantId: context.tenant,
        },
        { contractCode: code, status: 'finished' },
      ),
    );
  });

  it('allows only one open contract per room', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    await createContract(sequelize, { roomId: room, landlordId: landlord, tenantId: tenant });

    await expectDuplicateEntry(() =>
      createContract(
        sequelize,
        { roomId: room, landlordId: landlord, tenantId: tenant },
        { status: 'pending_signature' },
      ),
    );
  });

  it('allows a new open contract after the previous one is terminated', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    const first = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord,
      tenantId: tenant,
    });
    await updateRow(sequelize, 'contracts', first, {
      status: 'terminated',
      terminatedAt: new Date(),
    });

    const second = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord,
      tenantId: tenant,
    });

    expect(second).toBeGreaterThan(first);
  });

  it('allows many finished contracts for one room', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);

    for (let index = 0; index < 3; index += 1) {
      await createContract(
        sequelize,
        { roomId: room, landlordId: landlord, tenantId: tenant },
        { status: 'finished' },
      );
    }

    const rows = await sequelize.query<{ total: number }>(
      "SELECT COUNT(*) AS total FROM contracts WHERE roomId = ? AND status = 'finished'",
      { replacements: [room], type: QueryTypes.SELECT },
    );

    expect(Number(rows[0]?.total)).toBe(3);
  });

  it('requires endDate to be after startDate', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);

    await expectCheckViolation(() =>
      createContract(
        sequelize,
        { roomId: room, landlordId: landlord, tenantId: tenant },
        { startDate: '2026-01-01', endDate: '2026-01-01' },
      ),
    );
  });

  it('rejects paymentCycle outside 1..12', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);

    await expectCheckViolation(() =>
      createContract(
        sequelize,
        { roomId: room, landlordId: landlord, tenantId: tenant },
        { paymentCycle: 13 },
      ),
    );
  });

  it('rejects paymentDueDay outside 1..28', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);

    await expectCheckViolation(() =>
      createContract(
        sequelize,
        { roomId: room, landlordId: landlord, tenantId: tenant },
        { paymentDueDay: 29 },
      ),
    );
  });
});

describe('contract_occupants constraints', () => {
  const createOccupant = async (
    contractId: number,
    overrides: {
      isRepresentative?: boolean;
      moveInDate?: string | null;
      moveOutDate?: string | null;
    } = {},
  ): Promise<number> =>
    insertRow(sequelize, 'contract_occupants', {
      contractId,
      fullName: `Occupant ${nextSequence()}`,
      isRepresentative: overrides.isRepresentative ?? false,
      moveInDate: overrides.moveInDate ?? '2026-01-01',
      moveOutDate: overrides.moveOutDate ?? null,
    });

  it('allows only one active representative per contract', async () => {
    const context = await createBillingContext();
    await createOccupant(context.contract, { isRepresentative: true });

    await expectDuplicateEntry(() =>
      createOccupant(context.contract, { isRepresentative: true }),
    );
  });

  it('allows a new representative after the previous one moved out', async () => {
    const context = await createBillingContext();
    await createOccupant(context.contract, {
      isRepresentative: true,
      moveOutDate: '2026-06-01',
    });

    const next = await createOccupant(context.contract, { isRepresentative: true });

    expect(next).toBeGreaterThan(0);
  });

  it('allows many non-representative occupants', async () => {
    const context = await createBillingContext();

    await createOccupant(context.contract);
    await createOccupant(context.contract);
    await createOccupant(context.contract);

    const rows = await sequelize.query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM contract_occupants WHERE contractId = ?',
      { replacements: [context.contract], type: QueryTypes.SELECT },
    );

    expect(Number(rows[0]?.total)).toBe(3);
  });

  it('rejects moveOutDate before moveInDate', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createOccupant(context.contract, {
        moveInDate: '2026-06-01',
        moveOutDate: '2026-01-01',
      }),
    );
  });
});

describe('deposits constraints', () => {
  it('allows only one open deposit per room', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    await createDeposit(sequelize, { userId: tenant, roomId: room }, { status: 'pending' });

    await expectDuplicateEntry(() =>
      createDeposit(sequelize, { userId: tenant, roomId: room }, { status: 'held' }),
    );
  });

  it('allows a new deposit after the previous one expired', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    await createDeposit(sequelize, { userId: tenant, roomId: room }, { status: 'expired' });

    const next = await createDeposit(sequelize, { userId: tenant, roomId: room });

    expect(next).toBeGreaterThan(0);
  });

  it('rejects a deposit amount of zero', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);

    await expectCheckViolation(() =>
      createDeposit(sequelize, { userId: tenant, roomId: room }, { amount: '0.00' }),
    );
  });

  it('rejects refund plus forfeited greater than the deposit amount', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    const deposit = await createDeposit(
      sequelize,
      { userId: tenant, roomId: room },
      { amount: '1000.00', status: 'held' },
    );

    await expectCheckViolation(() =>
      updateRow(sequelize, 'deposits', deposit, {
        refundAmount: '600.00',
        forfeitedAmount: '500.00',
      }),
    );
  });

  it('accepts refund plus forfeited equal to the deposit amount', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    const deposit = await createDeposit(
      sequelize,
      { userId: tenant, roomId: room },
      { amount: '1000.00', status: 'held' },
    );

    await updateRow(sequelize, 'deposits', deposit, {
      refundAmount: '600.00',
      forfeitedAmount: '400.00',
    });

    const rows = await sequelize.query<{ refundAmount: string; forfeitedAmount: string }>(
      'SELECT refundAmount, forfeitedAmount FROM deposits WHERE id = ?',
      { replacements: [deposit], type: QueryTypes.SELECT },
    );

    expect(rows[0]?.refundAmount).toBe('600.00');
    expect(rows[0]?.forfeitedAmount).toBe('400.00');
  });
});

describe('deposit_refund_transfers constraints', () => {
  const createHeldDeposit = async (amount = '3000000.00'): Promise<number> => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);

    return createDeposit(
      sequelize,
      { userId: tenant, roomId: room },
      { amount, status: 'held' },
    );
  };

  it('rejects a refund transfer amount of zero', async () => {
    const deposit = await createHeldDeposit();

    await expectCheckViolation(() =>
      createRefundTransfer(sequelize, deposit, { amount: '0.00' }),
    );
  });

  it('requires confirmedAt for a successful transfer', async () => {
    const deposit = await createHeldDeposit();

    await expectCheckViolation(() =>
      createRefundTransfer(sequelize, deposit, { status: 'success', confirmedAt: null }),
    );
  });

  it('allows a failed transfer without confirmedAt', async () => {
    const deposit = await createHeldDeposit();

    const id = await createRefundTransfer(sequelize, deposit, {
      status: 'failed',
      confirmedAt: null,
    });

    expect(id).toBeGreaterThan(0);
  });

  it('rejects a duplicate transfer method and transfer code', async () => {
    const deposit = await createHeldDeposit();
    const transferCode = 'FT-UNIQUE-001';
    await createRefundTransfer(sequelize, deposit, { transferCode });

    await expectDuplicateEntry(() =>
      createRefundTransfer(sequelize, deposit, { transferCode }),
    );
  });
});

describe('bills constraints', () => {
  it('rejects a duplicate bill period for a contract', async () => {
    const context = await createBillingContext();

    await expectDuplicateEntry(() =>
      createBill(
        sequelize,
        { contractId: context.contract, landlordId: context.landlord },
        {
          billType: 'monthly',
          periodStart: '2026-01-01',
          periodEnd: '2026-01-31',
        },
      ),
    );
  });

  it('allows a different sequence number in the same period', async () => {
    const context = await createBillingContext();

    const adhoc = await insertRow(sequelize, 'bills', {
      billCode: 'BILL-ADHOC-1',
      contractId: context.contract,
      landlordId: context.landlord,
      billType: 'adhoc',
      month: 1,
      year: 2026,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      roomAmount: '0.00',
      totalAmount: '0.00',
      dueDate: '2026-01-31',
      sequenceNumber: 2,
    });

    expect(adhoc).toBeGreaterThan(0);
  });

  it('rejects a totalAmount that does not match its components', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createBill(
        sequelize,
        { contractId: context.contract, landlordId: context.landlord },
        { roomAmount: '1000.00', totalAmount: '1001.00', billType: 'adhoc' },
      ),
    );
  });

  it('accepts an exact decimal total', async () => {
    const context = await createBillingContext();

    const bill = await createBill(
      sequelize,
      { contractId: context.contract, landlordId: context.landlord },
      {
        billType: 'adhoc',
        roomAmount: '1000.10',
        serviceAmount: '2000.20',
        discountAmount: '0.05',
        totalAmount: '3000.25',
      },
    );

    expect(bill).toBeGreaterThan(0);
  });

  it('rejects paidAmount greater than totalAmount', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createBill(
        sequelize,
        { contractId: context.contract, landlordId: context.landlord },
        { billType: 'adhoc', paidAmount: '3000000.01' },
      ),
    );
  });

  it('rejects a month outside 1..12', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createBill(
        sequelize,
        { contractId: context.contract, landlordId: context.landlord },
        { billType: 'adhoc', month: 13 },
      ),
    );
  });

  it('rejects periodEnd before periodStart', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createBill(
        sequelize,
        { contractId: context.contract, landlordId: context.landlord },
        {
          billType: 'adhoc',
          periodStart: '2026-02-01',
          periodEnd: '2026-01-31',
        },
      ),
    );
  });
});

describe('bill_details constraints', () => {
  const createDetail = async (
    billId: number,
    overrides: { itemType?: string; subTotal?: string } = {},
  ): Promise<number> =>
    insertRow(sequelize, 'bill_details', {
      billId,
      itemType: overrides.itemType ?? 'room',
      description: 'Line item',
      quantity: '1.00',
      unitPrice: '1000.00',
      subTotal: overrides.subTotal ?? '1000.00',
    });

  it('rejects a positive subtotal on a discount line', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createDetail(context.bill, { itemType: 'discount', subTotal: '10.00' }),
    );
  });

  it('rejects a negative subtotal on a non-discount line', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createDetail(context.bill, { itemType: 'service', subTotal: '-10.00' }),
    );
  });

  it('accepts a negative discount and a positive charge', async () => {
    const context = await createBillingContext();

    await createDetail(context.bill, { itemType: 'discount', subTotal: '-10.00' });
    const charge = await createDetail(context.bill, { itemType: 'service', subTotal: '10.00' });

    expect(charge).toBeGreaterThan(0);
  });
});

describe('electric_water_usage constraints', () => {
  const createMeteredRoom = async (): Promise<{
    room: number;
    service: number;
    house: number;
  }> => {
    const landlord = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    const service = await createService(sequelize, house, { calcType: 'meter' });
    await createRoomService(sequelize, { roomId: room, serviceId: service, houseId: house });

    return { room, service, house };
  };

  it('rejects usageValue different from newValue minus oldValue', async () => {
    const { room, service } = await createMeteredRoom();

    await expectCheckViolation(() =>
      createUsage(sequelize, { roomId: room, serviceId: service }, {
        oldValue: '100.00',
        newValue: '150.00',
        usageValue: '49.00',
      }),
    );
  });

  it('rejects a meter reading that decreases without a reset', async () => {
    const { room, service } = await createMeteredRoom();

    await expectCheckViolation(() =>
      createUsage(sequelize, { roomId: room, serviceId: service }, {
        oldValue: '150.00',
        newValue: '100.00',
        usageValue: '0.00',
        isMeterReset: false,
      }),
    );
  });

  it('rejects a negative usageValue on a meter reset', async () => {
    const { room, service } = await createMeteredRoom();

    await expectCheckViolation(() =>
      createUsage(sequelize, { roomId: room, serviceId: service }, {
        oldValue: '150.00',
        newValue: '10.00',
        usageValue: '-1.00',
        isMeterReset: true,
      }),
    );
  });

  it('accepts a lower reading when the meter was reset', async () => {
    const { room, service } = await createMeteredRoom();

    const id = await createUsage(sequelize, { roomId: room, serviceId: service }, {
      oldValue: '150.00',
      newValue: '10.00',
      usageValue: '10.00',
      isMeterReset: true,
    });

    expect(id).toBeGreaterThan(0);
  });

  it('rejects usage for a service that is not linked to the room', async () => {
    const { room } = await createMeteredRoom();
    const landlord = await createUser(sequelize);
    const otherHouse = await createHouse(sequelize, landlord);
    const unlinkedService = await createService(sequelize, otherHouse, { calcType: 'meter' });

    await expectForeignKeyViolation(() =>
      createUsage(sequelize, { roomId: room, serviceId: unlinkedService }),
    );
  });

  it('rejects a duplicate reading period', async () => {
    const { room, service } = await createMeteredRoom();
    await createUsage(sequelize, { roomId: room, serviceId: service });

    await expectDuplicateEntry(() =>
      createUsage(sequelize, { roomId: room, serviceId: service }),
    );
  });
});

describe('payments constraints', () => {
  it('rejects a payment amount of zero', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createPayment(
        sequelize,
        { payerId: context.tenant, landlordId: context.landlord },
        { billId: context.bill, amount: '0.00' },
      ),
    );
  });

  it('rejects a payment that targets both a bill and a deposit', async () => {
    const context = await createBillingContext();
    const deposit = await createDeposit(
      sequelize,
      { userId: context.tenant, roomId: context.room },
      { status: 'held' },
    );

    await expectCheckViolation(() =>
      createPayment(
        sequelize,
        { payerId: context.tenant, landlordId: context.landlord },
        { billId: context.bill, depositId: deposit },
      ),
    );
  });

  it('rejects cash collected through the platform', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createPayment(
        sequelize,
        { payerId: context.tenant, landlordId: context.landlord },
        { billId: context.bill, method: 'cash', collectionMode: 'platform' },
      ),
    );
  });

  it('accepts cash collected directly', async () => {
    const context = await createBillingContext();

    const id = await createPayment(
      sequelize,
      { payerId: context.tenant, landlordId: context.landlord },
      { billId: context.bill, method: 'cash', collectionMode: 'direct' },
    );

    expect(id).toBeGreaterThan(0);
  });

  it('rejects a duplicate idempotency key', async () => {
    const context = await createBillingContext();
    const key = 'idem-key-0001';
    await createPayment(
      sequelize,
      { payerId: context.tenant, landlordId: context.landlord },
      { billId: context.bill, idempotencyKey: key },
    );

    await expectDuplicateEntry(() =>
      createPayment(
        sequelize,
        { payerId: context.tenant, landlordId: context.landlord },
        { billId: context.bill, idempotencyKey: key },
      ),
    );
  });

  it('allows many payments without an idempotency key', async () => {
    const context = await createBillingContext();

    await createPayment(sequelize, { payerId: context.tenant, landlordId: context.landlord });
    const second = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });

    expect(second).toBeGreaterThan(0);
  });

  it('rejects a duplicate gateway transaction id', async () => {
    const context = await createBillingContext();
    const gateway = { gatewayProvider: 'vnpay', gatewayTxnId: 'TXN-001' };
    await createPayment(sequelize, { payerId: context.tenant, landlordId: context.landlord }, gateway);

    await expectDuplicateEntry(() =>
      createPayment(sequelize, { payerId: context.tenant, landlordId: context.landlord }, gateway),
    );
  });
});

describe('payment_allocations constraints', () => {
  it('rejects a zero allocation amount', async () => {
    const context = await createBillingContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });

    await expectCheckViolation(() =>
      insertRow(sequelize, 'payment_allocations', {
        paymentId: payment,
        billId: context.bill,
        amount: '0.00',
      }),
    );
  });

  it('rejects the same bill allocated twice in one payment', async () => {
    const context = await createBillingContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });
    await insertRow(sequelize, 'payment_allocations', {
      paymentId: payment,
      billId: context.bill,
      amount: '1000.00',
    });

    await expectDuplicateEntry(() =>
      insertRow(sequelize, 'payment_allocations', {
        paymentId: payment,
        billId: context.bill,
        amount: '2000.00',
      }),
    );
  });
});

describe('payment_webhook_events constraints', () => {
  it('rejects a duplicate provider event id', async () => {
    const event = { provider: 'vnpay', eventId: 'evt-001', payload: JSON.stringify({ ok: true }) };
    await insertRow(sequelize, 'payment_webhook_events', event);

    await expectDuplicateEntry(() => insertRow(sequelize, 'payment_webhook_events', event));
  });

  it('allows the same event id from a different provider', async () => {
    await insertRow(sequelize, 'payment_webhook_events', {
      provider: 'vnpay',
      eventId: 'shared-001',
      payload: JSON.stringify({ ok: true }),
    });

    const id = await insertRow(sequelize, 'payment_webhook_events', {
      provider: 'momo',
      eventId: 'shared-001',
      payload: JSON.stringify({ ok: true }),
    });

    expect(id).toBeGreaterThan(0);
  });
});

describe('payment_refunds constraints', () => {
  it('rejects a refund amount of zero', async () => {
    const context = await createBillingContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });

    await expectCheckViolation(() =>
      createPaymentRefund(sequelize, payment, { amount: '0.00' }),
    );
  });

  it('rejects a duplicate refund code', async () => {
    const context = await createBillingContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });
    await createPaymentRefund(sequelize, payment, { refundCode: 'RF-DUP' });

    await expectDuplicateEntry(() =>
      createPaymentRefund(sequelize, payment, { refundCode: 'RF-DUP' }),
    );
  });
});

describe('landlord_payouts and payout_items constraints', () => {
  it('rejects a net amount that is not gross minus fee', async () => {
    const landlord = await createUser(sequelize);

    await expectCheckViolation(() =>
      createPayout(sequelize, landlord, {
        grossAmount: '1000.00',
        platformFee: '100.00',
        netAmount: '950.00',
      }),
    );
  });

  it('accepts an exact net amount', async () => {
    const landlord = await createUser(sequelize);

    const id = await createPayout(sequelize, landlord, {
      grossAmount: '1000.00',
      platformFee: '100.00',
      netAmount: '900.00',
    });

    expect(id).toBeGreaterThan(0);
  });

  it('rejects a zero gross amount', async () => {
    const landlord = await createUser(sequelize);

    await expectCheckViolation(() =>
      createPayout(sequelize, landlord, {
        grossAmount: '0.00',
        platformFee: '0.00',
        netAmount: '0.00',
      }),
    );
  });

  it('rejects the same payment in two payout items', async () => {
    const context = await createBillingContext();
    const payment = await createPayment(
      sequelize,
      { payerId: context.tenant, landlordId: context.landlord },
      { collectionMode: 'platform', method: 'bank_transfer' },
    );
    const payout = await createPayout(sequelize, context.landlord);
    await createPayoutItem(sequelize, { payoutId: payout, paymentId: payment });

    await expectDuplicateEntry(() =>
      createPayoutItem(sequelize, { payoutId: payout, paymentId: payment }),
    );
  });

  it('rejects a payout item fee greater than its amount', async () => {
    const context = await createBillingContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });
    const payout = await createPayout(sequelize, context.landlord);

    await expectCheckViolation(() =>
      createPayoutItem(
        sequelize,
        { payoutId: payout, paymentId: payment },
        { amount: '100.00', fee: '101.00' },
      ),
    );
  });
});

describe('payout_refund_recoveries constraints', () => {
  const createRecoveryContext = async (): Promise<{ payoutItemId: number; refundId: number }> => {
    const context = await createBillingContext();
    const payment = await createPayment(sequelize, {
      payerId: context.tenant,
      landlordId: context.landlord,
    });
    const payout = await createPayout(sequelize, context.landlord);
    const payoutItemId = await createPayoutItem(sequelize, {
      payoutId: payout,
      paymentId: payment,
    });
    const refundId = await createPaymentRefund(sequelize, payment);

    return { payoutItemId, refundId };
  };

  it('rejects a recovery amount of zero', async () => {
    const { payoutItemId, refundId } = await createRecoveryContext();

    await expectCheckViolation(() =>
      createRecovery(sequelize, { payoutItemId, refundId }, { amount: '0.00' }),
    );
  });

  it('rejects the same payout item and refund pair twice', async () => {
    const { payoutItemId, refundId } = await createRecoveryContext();
    await createRecovery(sequelize, { payoutItemId, refundId }, { amount: '100.00' });

    await expectDuplicateEntry(() =>
      createRecovery(sequelize, { payoutItemId, refundId }, { amount: '100.00' }),
    );
  });
});

describe('contract_settlements constraints', () => {
  it('rejects a settlement that does not balance', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createContractSettlement(sequelize, context.contract, {
        depositHeld: '1000.00',
        damageDeduction: '100.00',
        refundAmount: '950.00',
        amountDue: '0.00',
      }),
    );
  });

  it('rejects a refund greater than the held deposit', async () => {
    const context = await createBillingContext();

    await expectCheckViolation(() =>
      createContractSettlement(sequelize, context.contract, {
        depositHeld: '1000.00',
        refundAmount: '1001.00',
        amountDue: '1.00',
      }),
    );
  });

  it('accepts a balanced settlement', async () => {
    const context = await createBillingContext();

    const id = await createContractSettlement(sequelize, context.contract, {
      depositHeld: '1000.00',
      damageDeduction: '100.00',
      unpaidDeduction: '50.00',
      refundAmount: '850.00',
      amountDue: '0.00',
    });

    expect(id).toBeGreaterThan(0);
  });

  it('accepts a settlement where the tenant owes extra money', async () => {
    const context = await createBillingContext();

    const id = await createContractSettlement(sequelize, context.contract, {
      depositHeld: '1000.00',
      damageDeduction: '1200.00',
      refundAmount: '0.00',
      amountDue: '200.00',
    });

    expect(id).toBeGreaterThan(0);
  });
});

describe('bank_accounts constraints', () => {
  it('rejects a platform account that has a user', async () => {
    const user = await createUser(sequelize);

    await expectCheckViolation(() =>
      insertRow(sequelize, 'bank_accounts', {
        ownerType: 'platform',
        userId: user,
        bankName: 'VCB',
        accountNumber: '0000000001',
        accountHolder: 'PLATFORM',
      }),
    );
  });

  it('rejects a landlord account without a user', async () => {
    await expectCheckViolation(() =>
      insertRow(sequelize, 'bank_accounts', {
        ownerType: 'landlord',
        userId: null,
        bankName: 'VCB',
        accountNumber: '0000000002',
        accountHolder: 'NO OWNER',
      }),
    );
  });

  it('allows only one default active account per owner', async () => {
    const user = await createUser(sequelize);
    await createBankAccount(sequelize, user, { isDefault: true });

    await expectDuplicateEntry(() =>
      createBankAccount(sequelize, user, { isDefault: true }),
    );
  });

  it('allows a new default when the previous default is inactive', async () => {
    const user = await createUser(sequelize);
    await createBankAccount(sequelize, user, { isDefault: true, isActive: false });

    const next = await createBankAccount(sequelize, user, { isDefault: true });

    expect(next).toBeGreaterThan(0);
  });

  it('allows two platform accounts (ownerKey 0) when neither is default', async () => {
    await createBankAccount(sequelize, null, { ownerType: 'platform' });
    const second = await createBankAccount(sequelize, null, { ownerType: 'platform' });

    expect(second).toBeGreaterThan(0);
  });
});

describe('generated columns', () => {
  const selectKeys = async (
    table: string,
    id: number,
    columns: string[],
  ): Promise<Record<string, number | null>> => {
    const rows = await sequelize.query<Record<string, number | null>>(
      `SELECT ${columns.map((column) => `\`${column}\``).join(', ')} FROM \`${table}\` WHERE id = ?`,
      { replacements: [id], type: QueryTypes.SELECT },
    );

    return rows[0] ?? {};
  };

  it('computes contracts.openKey for open and closed statuses', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);

    const draft = await createContract(
      sequelize,
      { roomId: room, landlordId: landlord, tenantId: tenant },
      { status: 'draft' },
    );
    const finished = await createContract(
      sequelize,
      { roomId: room, landlordId: landlord, tenantId: tenant },
      { status: 'finished' },
    );

    expect((await selectKeys('contracts', draft, ['openKey'])).openKey).toBe(1);
    expect((await selectKeys('contracts', finished, ['openKey'])).openKey).toBeNull();
  });

  it('computes user_roles.activeKey and houseKey', async () => {
    const user = await createUser(sequelize);
    const tenantRoleId = await findRoleId(sequelize, 'tenant');
    const role = await createRoleAssignment(sequelize, {
      userId: user,
      roleId: tenantRoleId,
      scopeType: 'self',
    });

    const active = await selectKeys('user_roles', role, ['activeKey', 'houseKey']);
    expect(active.activeKey).toBe(1);
    expect(Number(active.houseKey)).toBe(0);

    await updateRow(sequelize, 'user_roles', role, { revokedAt: new Date() });
    const revoked = await selectKeys('user_roles', role, ['activeKey']);
    expect(revoked.activeKey).toBeNull();
  });

  it('computes deposits.activeKey', async () => {
    const landlord = await createUser(sequelize);
    const tenant = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    const room = await createRoom(sequelize, house);
    const deposit = await createDeposit(sequelize, { userId: tenant, roomId: room });

    expect((await selectKeys('deposits', deposit, ['activeKey'])).activeKey).toBe(1);

    await updateRow(sequelize, 'deposits', deposit, { status: 'expired' });
    expect((await selectKeys('deposits', deposit, ['activeKey'])).activeKey).toBeNull();
  });

  it('computes contract_occupants.repKey', async () => {
    const context = await createBillingContext();
    const occupant = await insertRow(sequelize, 'contract_occupants', {
      contractId: context.contract,
      fullName: 'Representative',
      isRepresentative: true,
    });

    expect((await selectKeys('contract_occupants', occupant, ['repKey'])).repKey).toBe(1);

    await updateRow(sequelize, 'contract_occupants', occupant, {
      moveOutDate: '2026-06-01',
    });
    expect((await selectKeys('contract_occupants', occupant, ['repKey'])).repKey).toBeNull();
  });

  it('computes bank_accounts.ownerKey and defaultKey', async () => {
    const user = await createUser(sequelize);
    const account = await createBankAccount(sequelize, user, { isDefault: true });
    const keys = await selectKeys('bank_accounts', account, ['ownerKey', 'defaultKey']);

    expect(Number(keys.ownerKey)).toBe(user);
    expect(keys.defaultKey).toBe(1);

    await updateRow(sequelize, 'bank_accounts', account, { isActive: false });
    expect((await selectKeys('bank_accounts', account, ['defaultKey'])).defaultKey).toBeNull();

    const platform = await createBankAccount(sequelize, null, { ownerType: 'platform' });
    expect(Number((await selectKeys('bank_accounts', platform, ['ownerKey'])).ownerKey)).toBe(0);
  });
});
