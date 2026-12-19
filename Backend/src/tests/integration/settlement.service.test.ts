import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  completeSettlement,
  confirmSettlement,
  createSettlement,
  getContractSettlement,
  updateSettlement,
} from '../../services/settlement.service';
import type { RequestContext } from '../../services/session.service';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createDeposit,
  createHandoverRecord,
  createHouse,
  createRefundTransfer,
  createRoom,
  createUser,
  updateRow,
} from '../helpers/factories';

const context: RequestContext = {
  ipAddress: '127.0.0.1',
  userAgent: 'vitest',
};

interface SetupOptions {
  depositAmount?: string;
  finalBill?: {
    totalAmount: string;
    paidAmount?: string;
    status?: 'unpaid' | 'partial' | 'overdue' | 'paid';
  };
}

const setup = async (options: SetupOptions = {}) => {
  const landlord = await createUser(sequelize, { fullName: 'Landlord' });
  const tenant = await createUser(sequelize, { fullName: 'Tenant' });
  const house = await createHouse(sequelize, landlord);
  const room = await createRoom(sequelize, house, {
    maxPeople: 3,
    currentPeople: 1,
    status: 'full',
  });
  const contract = await createContract(
    sequelize,
    { roomId: room, landlordId: landlord, tenantId: tenant },
    { status: 'active' },
  );
  const deposit = await createDeposit(
    sequelize,
    { userId: tenant, roomId: room },
    { amount: options.depositAmount ?? '3000000.00' },
  );
  await updateRow(sequelize, 'deposits', deposit, {
    contractId: contract,
    status: 'converted',
  });
  const moveOutHandover = await createHandoverRecord(sequelize, contract, {
    type: 'move_out',
    tenantSignedAt: new Date(),
    landlordSignedAt: new Date(),
  });

  let finalBillId: number | null = null;

  if (options.finalBill !== undefined) {
    const total = options.finalBill.totalAmount;
    finalBillId = await createBill(
      sequelize,
      { contractId: contract, landlordId: landlord },
      {
        billType: 'final',
        roomAmount: total,
        totalAmount: total,
        paidAmount: options.finalBill.paidAmount ?? '0.00',
        status: options.finalBill.status ?? 'unpaid',
        dueDate: '2026-02-15',
      },
    );
  }

  return {
    landlord,
    tenant,
    house,
    room,
    contract,
    deposit,
    finalBillId,
    moveOutHandover,
  };
};

const getRoom = async (roomId: number) =>
  (
    await sequelize.query<{ status: string; currentPeople: number }>(
      'SELECT status, currentPeople FROM rooms WHERE id = ?',
      { replacements: [roomId], type: QueryTypes.SELECT },
    )
  )[0];

const getContractStatus = async (contractId: number) =>
  (
    await sequelize.query<{ status: string }>(
      'SELECT status FROM contracts WHERE id = ?',
      { replacements: [contractId], type: QueryTypes.SELECT },
    )
  )[0]?.status;

const getDeposit = async (depositId: number) =>
  (
    await sequelize.query<{
      status: string;
      refundAmount: string;
      forfeitedAmount: string;
    }>(
      'SELECT status, refundAmount, forfeitedAmount FROM deposits WHERE id = ?',
      { replacements: [depositId], type: QueryTypes.SELECT },
    )
  )[0];

const getBill = async (billId: number) =>
  (
    await sequelize.query<{ status: string; paidAmount: string }>(
      'SELECT status, paidAmount FROM bills WHERE id = ?',
      { replacements: [billId], type: QueryTypes.SELECT },
    )
  )[0];

const getAdhocBills = async (contractId: number) =>
  sequelize.query<{
    id: number;
    totalAmount: string;
    status: string;
    paidAmount: string;
    dueDate: string;
    month: number;
    year: number;
    note: string | null;
  }>(
    "SELECT id, totalAmount, status, paidAmount, dueDate, month, year, note FROM bills WHERE contractId = ? AND billType = 'adhoc'",
    { replacements: [contractId], type: QueryTypes.SELECT },
  );

const todayVn = (): string =>
  new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

const addDays = (value: string, days: number): string => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const countOffsetPayments = async (contractId: number): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(
    `SELECT COUNT(DISTINCT p.id) AS total
       FROM payments p
       JOIN payment_allocations pa ON pa.paymentId = p.id
       JOIN bills b ON b.id = pa.billId
      WHERE b.contractId = ? AND p.method = 'deposit_offset'`,
    { replacements: [contractId], type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

const finishContract = async (contractId: number) => {
  await updateRow(sequelize, 'contracts', contractId, { status: 'finished' });
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('settlement.service', () => {
  it('returns null when the contract has no settlement yet', async () => {
    const { contract } = await setup();

    await expect(getContractSettlement(contract)).resolves.toBeNull();
  });

  it('derives refundAmount and amountDue from depositHeld minus deductions', async () => {
    const { landlord, contract, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '1000000.00' },
    });

    const settlement = await createSettlement(
      landlord,
      contract,
      {
        finalBillId,
        damageDeduction: '500000.00',
        otherDeduction: '0.00',
      },
      context,
    );

    expect(settlement.status).toBe('draft');
    expect(settlement.depositHeld).toBe('3000000.00');
    expect(settlement.unpaidDeduction).toBe('1000000.00');
    expect(settlement.refundAmount).toBe('1500000.00');
    expect(settlement.amountDue).toBe('0.00');
  });

  it('rejects a second settlement for the same contract', async () => {
    const { landlord, contract, finalBillId } = await setup({
      finalBill: { totalAmount: '0.00' },
    });

    await createSettlement(landlord, contract, { finalBillId }, context);

    await expect(
      createSettlement(landlord, contract, { finalBillId }, context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_EXISTS' });
  });

  it('blocks a settlement row whose formula does not balance (DB CHECK)', async () => {
    const { contract } = await setup();

    await expect(
      sequelize.query(
        'INSERT INTO contract_settlements (contractId, depositHeld, refundAmount, amountDue) VALUES (?, ?, ?, ?)',
        {
          replacements: [contract, '3000000.00', '1000000.00', '0.00'],
          type: QueryTypes.INSERT,
        },
      ),
    ).rejects.toThrow();
  });

  it('only lets draft settlements be edited', async () => {
    const { landlord, contract, finalBillId } = await setup({
      finalBill: { totalAmount: '0.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    await confirmSettlement(landlord, settlement.id, context);

    await expect(
      updateSettlement(landlord, settlement.id, { damageDeduction: '100000.00' }, context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_INVALID_STATE' });
  });

  it('rejects completion while the contract is still active', async () => {
    const { landlord, contract, finalBillId } = await setup({
      finalBill: { totalAmount: '0.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    await confirmSettlement(landlord, settlement.id, context);

    await expect(
      completeSettlement(landlord, settlement.id, context),
    ).rejects.toMatchObject({ code: 'CONTRACT_INVALID_STATE' });
  });

  it('rejects completion when the move-out handover is missing', async () => {
    const { landlord, contract, finalBillId, moveOutHandover } = await setup({
      finalBill: { totalAmount: '0.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    await sequelize.query('DELETE FROM handover_records WHERE id = ?', {
      replacements: [moveOutHandover],
      type: QueryTypes.DELETE,
    });

    await expect(
      completeSettlement(landlord, settlement.id, context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_NOT_READY' });
  });

  it('rejects completion until both parties sign the move-out handover', async () => {
    const { landlord, contract, finalBillId, moveOutHandover } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '3000000.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    await updateRow(sequelize, 'handover_records', moveOutHandover, {
      tenantSignedAt: null,
    });

    await expect(
      completeSettlement(landlord, settlement.id, context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_NOT_READY' });

    await updateRow(sequelize, 'handover_records', moveOutHandover, {
      landlordSignedAt: null,
    });

    await expect(
      completeSettlement(landlord, settlement.id, context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_NOT_READY' });

    await updateRow(sequelize, 'handover_records', moveOutHandover, {
      tenantSignedAt: new Date(),
      landlordSignedAt: new Date(),
    });
    const completed = await completeSettlement(
      landlord,
      settlement.id,
      context,
    );

    expect(completed.status).toBe('completed');
  });

  it('offsets across every outstanding bill of the contract', async () => {
    const { landlord, contract, deposit, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '1000000.00' },
    });
    const rentBillId = await createBill(
      sequelize,
      { contractId: contract, landlordId: landlord },
      {
        billType: 'monthly',
        roomAmount: '500000.00',
        totalAmount: '500000.00',
        dueDate: '2026-01-31',
      },
    );

    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    expect(settlement.unpaidDeduction).toBe('1500000.00');
    expect(settlement.refundAmount).toBe('1500000.00');

    await createRefundTransfer(sequelize, deposit, { amount: '1500000.00' });
    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    await completeSettlement(landlord, settlement.id, context);

    expect(await getBill(rentBillId)).toMatchObject({
      status: 'paid',
      paidAmount: '500000.00',
    });
    expect(await getBill(finalBillId as number)).toMatchObject({
      status: 'paid',
      paidAmount: '1000000.00',
    });
    expect(await getDeposit(deposit)).toMatchObject({
      status: 'forfeited',
      refundAmount: '1500000.00',
      forfeitedAmount: '1500000.00',
    });
    expect(await countOffsetPayments(contract)).toBe(1);
  });

  it('moves an overdue bill to partial when the settlement offsets only part of it', async () => {
    const { landlord, contract, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '4000000.00', status: 'overdue' },
    });

    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    expect(settlement.unpaidDeduction).toBe('4000000.00');
    expect(settlement.refundAmount).toBe('0.00');
    expect(settlement.amountDue).toBe('1000000.00');

    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    await completeSettlement(landlord, settlement.id, context);

    expect(await getBill(finalBillId as number)).toMatchObject({
      status: 'partial',
      paidAmount: '3000000.00',
    });
  });

  it('refund scenario: releases the room and refunds the full deposit', async () => {
    const { landlord, room, contract, deposit, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: {
        totalAmount: '1000000.00',
        paidAmount: '1000000.00',
        status: 'paid',
      },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    expect(settlement.refundAmount).toBe('3000000.00');
    expect(settlement.amountDue).toBe('0.00');

    await createRefundTransfer(sequelize, deposit, { amount: '3000000.00' });
    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    const completed = await completeSettlement(
      landlord,
      settlement.id,
      context,
    );

    expect(completed.status).toBe('completed');
    expect(await getContractStatus(contract)).toBe('liquidated');
    expect(await getRoom(room)).toMatchObject({
      status: 'available',
      currentPeople: 0,
    });
    expect(await getDeposit(deposit)).toMatchObject({
      status: 'refunded',
      refundAmount: '3000000.00',
      forfeitedAmount: '0.00',
    });
    expect(await countOffsetPayments(contract)).toBe(0);
  });

  it('exact scenario: offsets the whole deposit against the final bill', async () => {
    const { landlord, room, contract, deposit, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '3000000.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    expect(settlement.refundAmount).toBe('0.00');
    expect(settlement.amountDue).toBe('0.00');

    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    await completeSettlement(landlord, settlement.id, context);

    expect(await getBill(finalBillId as number)).toMatchObject({
      status: 'paid',
      paidAmount: '3000000.00',
    });
    expect(await getDeposit(deposit)).toMatchObject({
      status: 'forfeited',
      refundAmount: '0.00',
      forfeitedAmount: '3000000.00',
    });
    expect(await countOffsetPayments(contract)).toBe(1);
    expect(await getContractStatus(contract)).toBe('liquidated');
    expect((await getRoom(room))?.status).toBe('available');
    expect(await getAdhocBills(contract)).toHaveLength(0);
  });

  it('tenant-owes scenario: offsets up to the deposit and records amountDue', async () => {
    const { landlord, contract, deposit, finalBillId } = await setup({
      depositAmount: '1000000.00',
      finalBill: { totalAmount: '1500000.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    expect(settlement.refundAmount).toBe('0.00');
    expect(settlement.amountDue).toBe('500000.00');

    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    const completed = await completeSettlement(
      landlord,
      settlement.id,
      context,
    );

    expect(completed.status).toBe('completed');
    expect(await getBill(finalBillId as number)).toMatchObject({
      status: 'partial',
      paidAmount: '1000000.00',
    });
    expect(await getDeposit(deposit)).toMatchObject({
      status: 'forfeited',
      forfeitedAmount: '1000000.00',
    });
    expect(await countOffsetPayments(contract)).toBe(1);

    const adhocBills = await getAdhocBills(contract);
    expect(adhocBills).toHaveLength(1);
    const today = todayVn();
    expect(adhocBills[0]).toMatchObject({
      totalAmount: '500000.00',
      status: 'unpaid',
      paidAmount: '0.00',
      dueDate: addDays(today, 7),
      month: Number(today.slice(5, 7)),
      year: Number(today.slice(0, 4)),
    });
    expect(adhocBills[0].note).toContain(`#${settlement.id}`);
  });

  it('honors an explicit debt due date on the settlement', async () => {
    const { landlord, contract, finalBillId } = await setup({
      depositAmount: '1000000.00',
      finalBill: { totalAmount: '1500000.00' },
    });
    const debtDueDate = addDays(todayVn(), 10);

    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId, debtDueDate },
      context,
    );
    expect(settlement.debtDueDate).toBe(debtDueDate);

    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);
    await completeSettlement(landlord, settlement.id, context);

    const adhocBills = await getAdhocBills(contract);
    expect(adhocBills).toHaveLength(1);
    expect(adhocBills[0].dueDate).toBe(debtDueDate);
  });

  it('is idempotent: completing twice does not double the offset payment', async () => {
    const { landlord, contract, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '3000000.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);

    await completeSettlement(landlord, settlement.id, context);
    const second = await completeSettlement(landlord, settlement.id, context);

    expect(second.status).toBe('completed');
    expect(await countOffsetPayments(contract)).toBe(1);
    expect(await getBill(finalBillId as number)).toMatchObject({
      paidAmount: '3000000.00',
    });
  });

  it('blocks confirmation when refunds already exceed the settlement refund', async () => {
    const { landlord, contract, deposit, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '1000000.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    expect(settlement.refundAmount).toBe('2000000.00');

    await createRefundTransfer(sequelize, deposit, { amount: '3000000.00' });

    await expect(
      confirmSettlement(landlord, settlement.id, context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_UNBALANCED' });
  });

  it('blocks completion when actual refunds do not match the settlement', async () => {
    const { landlord, contract, deposit, finalBillId } = await setup({
      depositAmount: '3000000.00',
      finalBill: { totalAmount: '1000000.00' },
    });
    const settlement = await createSettlement(
      landlord,
      contract,
      { finalBillId },
      context,
    );
    expect(settlement.refundAmount).toBe('2000000.00');

    await createRefundTransfer(sequelize, deposit, { amount: '1000000.00' });
    await confirmSettlement(landlord, settlement.id, context);
    await finishContract(contract);

    await expect(
      completeSettlement(landlord, settlement.id, context),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_NOT_READY' });
  });

  it('rejects a refund transfer that exceeds the deposit amount (trigger)', async () => {
    const { deposit } = await setup({ depositAmount: '3000000.00' });

    await expect(
      createRefundTransfer(sequelize, deposit, { amount: '3500000.00' }),
    ).rejects.toThrow();
  });
});
