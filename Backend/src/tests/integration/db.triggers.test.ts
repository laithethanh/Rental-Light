import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { expectTriggerRejection } from '../helpers/assertions';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createDeposit,
  createHouse,
  createPayment,
  createPaymentRefund,
  createPayout,
  createPayoutItem,
  createRecovery,
  createRefundTransfer,
  createRoom,
  createUser,
  updateRow,
} from '../helpers/factories';

const readDepositRefundAmount = async (depositId: number): Promise<string> => {
  const rows = await sequelize.query<{ refundAmount: string }>(
    'SELECT refundAmount FROM deposits WHERE id = ?',
    { replacements: [depositId], type: QueryTypes.SELECT },
  );

  return String(rows[0]?.refundAmount);
};

const createHeldDeposit = async (amount = '1000.00'): Promise<number> => {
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

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('deposit refund triggers', () => {
  it('rejects a transfer that would refund more than the deposit', async () => {
    const deposit = await createHeldDeposit('1000.00');

    await expectTriggerRejection(() =>
      createRefundTransfer(sequelize, deposit, { amount: '1000.01' }),
    );
  });

  it('allows a transfer that exactly matches the deposit amount', async () => {
    const deposit = await createHeldDeposit('1000.00');

    const id = await createRefundTransfer(sequelize, deposit, { amount: '1000.00' });

    expect(id).toBeGreaterThan(0);
    expect(await readDepositRefundAmount(deposit)).toBe('1000.00');
  });

  it('rejects a second transfer once the pending total reaches the deposit amount', async () => {
    const deposit = await createHeldDeposit('1000.00');
    await createRefundTransfer(sequelize, deposit, { amount: '600.00', status: 'pending' });

    await expectTriggerRejection(() =>
      createRefundTransfer(sequelize, deposit, { amount: '400.01', status: 'pending' }),
    );
  });

  it('counts forfeitedAmount against the refundable cap', async () => {
    const deposit = await createHeldDeposit('1000.00');
    await updateRow(sequelize, 'deposits', deposit, { forfeitedAmount: '300.00' });

    await expectTriggerRejection(() =>
      createRefundTransfer(sequelize, deposit, { amount: '700.01' }),
    );
  });

  it('ignores failed and canceled transfers when enforcing the cap', async () => {
    const deposit = await createHeldDeposit('1000.00');
    await createRefundTransfer(sequelize, deposit, { amount: '900.00', status: 'failed' });
    await createRefundTransfer(sequelize, deposit, { amount: '900.00', status: 'canceled' });

    const id = await createRefundTransfer(sequelize, deposit, { amount: '1000.00' });

    expect(id).toBeGreaterThan(0);
  });

  it('only counts successful transfers in deposits.refundAmount', async () => {
    const deposit = await createHeldDeposit('1000.00');
    await createRefundTransfer(sequelize, deposit, { amount: '400.00', status: 'success' });
    await createRefundTransfer(sequelize, deposit, { amount: '300.00', status: 'pending' });

    expect(await readDepositRefundAmount(deposit)).toBe('400.00');
  });

  it('recomputes refundAmount when a pending transfer becomes successful', async () => {
    const deposit = await createHeldDeposit('1000.00');
    const transfer = await createRefundTransfer(sequelize, deposit, {
      amount: '250.00',
      status: 'pending',
    });
    expect(await readDepositRefundAmount(deposit)).toBe('0.00');

    await updateRow(sequelize, 'deposit_refund_transfers', transfer, {
      status: 'success',
      confirmedAt: new Date(),
    });

    expect(await readDepositRefundAmount(deposit)).toBe('250.00');
  });

  it('recomputes refundAmount when a successful transfer is marked failed', async () => {
    const deposit = await createHeldDeposit('1000.00');
    const transfer = await createRefundTransfer(sequelize, deposit, { amount: '250.00' });
    expect(await readDepositRefundAmount(deposit)).toBe('250.00');

    await updateRow(sequelize, 'deposit_refund_transfers', transfer, { status: 'failed' });

    expect(await readDepositRefundAmount(deposit)).toBe('0.00');
  });

  it('rejects moving a successful transfer to a deposit with less headroom', async () => {
    const firstDeposit = await createHeldDeposit('1000.00');
    const secondDeposit = await createHeldDeposit('1000.00');
    await createRefundTransfer(sequelize, secondDeposit, { amount: '500.00' });
    const transfer = await createRefundTransfer(sequelize, firstDeposit, { amount: '800.00' });

    await expectTriggerRejection(() =>
      updateRow(sequelize, 'deposit_refund_transfers', transfer, {
        depositId: secondDeposit,
      }),
    );
  });

  it('rejects increasing the amount of a successful transfer beyond the deposit', async () => {
    const deposit = await createHeldDeposit('1000.00');
    const transfer = await createRefundTransfer(sequelize, deposit, { amount: '900.00' });

    await expectTriggerRejection(() =>
      updateRow(sequelize, 'deposit_refund_transfers', transfer, { amount: '1000.01' }),
    );
  });

  it('recomputes refundAmount when the amount of a successful transfer changes', async () => {
    const deposit = await createHeldDeposit('1000.00');
    const transfer = await createRefundTransfer(sequelize, deposit, { amount: '300.00' });

    await updateRow(sequelize, 'deposit_refund_transfers', transfer, { amount: '450.00' });

    expect(await readDepositRefundAmount(deposit)).toBe('450.00');
  });
});

interface RecoveryContext {
  payoutItemId: number;
  paymentId: number;
}

const createRecoveryContext = async (
  options: { payoutItemAmount?: string } = {},
): Promise<RecoveryContext> => {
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
  const payment = await createPayment(
    sequelize,
    { payerId: tenant, landlordId: landlord },
    { billId: bill, collectionMode: 'platform', method: 'bank_transfer' },
  );
  const payout = await createPayout(sequelize, landlord);
  const payoutItemId = await createPayoutItem(
    sequelize,
    { payoutId: payout, paymentId: payment },
    { amount: options.payoutItemAmount ?? '1000.00' },
  );

  return { payoutItemId, paymentId: payment };
};

describe('payout refund recovery triggers', () => {
  it('rejects recoveries above the payout item amount', async () => {
    const { payoutItemId, paymentId } = await createRecoveryContext({
      payoutItemAmount: '1000.00',
    });
    const refundId = await createPaymentRefund(sequelize, paymentId, { amount: '5000.00' });

    await expectTriggerRejection(() =>
      createRecovery(sequelize, { payoutItemId, refundId }, { amount: '1000.01' }),
    );
  });

  it('rejects recoveries above the payment refund amount', async () => {
    const { payoutItemId, paymentId } = await createRecoveryContext({
      payoutItemAmount: '5000.00',
    });
    const refundId = await createPaymentRefund(sequelize, paymentId, { amount: '1000.00' });

    await expectTriggerRejection(() =>
      createRecovery(sequelize, { payoutItemId, refundId }, { amount: '1000.01' }),
    );
  });

  it('allows recoveries that exactly match both caps', async () => {
    const { payoutItemId, paymentId } = await createRecoveryContext({
      payoutItemAmount: '1000.00',
    });
    const refundId = await createPaymentRefund(sequelize, paymentId, { amount: '1000.00' });

    const id = await createRecovery(sequelize, { payoutItemId, refundId }, { amount: '1000.00' });

    expect(id).toBeGreaterThan(0);
  });

  it('accumulates recoveries per payout item', async () => {
    const { payoutItemId, paymentId } = await createRecoveryContext({
      payoutItemAmount: '1000.00',
    });
    const firstRefund = await createPaymentRefund(sequelize, paymentId, { amount: '5000.00' });
    const secondRefund = await createPaymentRefund(sequelize, paymentId, { amount: '5000.00' });
    await createRecovery(sequelize, { payoutItemId, refundId: firstRefund }, { amount: '600.00' });

    await expectTriggerRejection(() =>
      createRecovery(sequelize, { payoutItemId, refundId: secondRefund }, { amount: '400.01' }),
    );
  });

  it('ignores failed and canceled recoveries when enforcing the cap', async () => {
    const { payoutItemId, paymentId } = await createRecoveryContext({
      payoutItemAmount: '1000.00',
    });
    const failedRefund = await createPaymentRefund(sequelize, paymentId, { amount: '5000.00' });
    const canceledRefund = await createPaymentRefund(sequelize, paymentId, { amount: '5000.00' });
    const activeRefund = await createPaymentRefund(sequelize, paymentId, { amount: '5000.00' });
    await createRecovery(
      sequelize,
      { payoutItemId, refundId: failedRefund },
      { amount: '900.00', status: 'failed' },
    );
    await createRecovery(
      sequelize,
      { payoutItemId, refundId: canceledRefund },
      { amount: '900.00', status: 'canceled' },
    );

    const id = await createRecovery(
      sequelize,
      { payoutItemId, refundId: activeRefund },
      { amount: '1000.00' },
    );

    expect(id).toBeGreaterThan(0);
  });

  it('rejects moving a recovery to a refund with less headroom', async () => {
    const { payoutItemId, paymentId } = await createRecoveryContext({
      payoutItemAmount: '5000.00',
    });
    const firstRefund = await createPaymentRefund(sequelize, paymentId, { amount: '1000.00' });
    const secondRefund = await createPaymentRefund(sequelize, paymentId, { amount: '1000.00' });
    const transferable = await createRecovery(
      sequelize,
      { payoutItemId, refundId: firstRefund },
      { amount: '800.00' },
    );
    await createRecovery(
      sequelize,
      { payoutItemId, refundId: secondRefund },
      { amount: '500.00' },
    );

    await expectTriggerRejection(() =>
      updateRow(sequelize, 'payout_refund_recoveries', transferable, {
        refundId: secondRefund,
      }),
    );
  });

  it('frees payout item capacity when a recovery is canceled', async () => {
    const { payoutItemId, paymentId } = await createRecoveryContext({
      payoutItemAmount: '1000.00',
    });
    const firstRefund = await createPaymentRefund(sequelize, paymentId, { amount: '1000.00' });
    const secondRefund = await createPaymentRefund(sequelize, paymentId, { amount: '1000.00' });
    const first = await createRecovery(
      sequelize,
      { payoutItemId, refundId: firstRefund },
      { amount: '1000.00', status: 'pending' },
    );
    await updateRow(sequelize, 'payout_refund_recoveries', first, { status: 'canceled' });

    const second = await createRecovery(
      sequelize,
      { payoutItemId, refundId: secondRefund },
      { amount: '1000.00' },
    );

    expect(second).toBeGreaterThan(0);
  });
});
