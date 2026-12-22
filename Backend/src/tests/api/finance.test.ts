import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { Bill, Payment, PaymentAllocation } from '../../models';
import { bankAccountCipher } from '../../config/fieldEncryption';
import { hashPassword } from '../../services/password.service';
import { runWeeklyPayoutJob } from '../../services/payout.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createBankAccount,
  createBill,
  createContract,
  createHouse,
  createPayment,
  createPaymentAllocation,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  nextSequence,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

const vnDate = (offsetDays: number): string => {
  const ms = Date.now() + offsetDays * 86_400_000 + 7 * 3_600_000;
  return new Date(ms).toISOString().slice(0, 10);
};

const makeAccount = async (roleName: 'admin' | 'landlord' | 'tenant') => {
  const phone = `09${String(nextSequence()).padStart(8, '0').slice(-8)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });

  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: roleName === 'admin' ? 'platform' : 'self',
  });

  const { agent, accessToken } = await loginAs(phone, PASSWORD);

  return { userId, phone, agent, accessToken };
};

const setCommissionPercent = async (landlordId: number, percent: string) => {
  await sequelize.query(
    'UPDATE landlord_profiles SET commissionPercent = ? WHERE userId = ?',
    { replacements: [percent, landlordId] },
  );
};

const createPaidPayment = async (
  landlordId: number,
  tenantId: number,
  options: { amount?: string; dueDate?: string } = {},
) => {
  const amount = options.amount ?? '3000000.00';
  const house = await createHouse(sequelize, landlordId);
  const room = await createRoom(sequelize, house, {
    currentPeople: 1,
    status: 'full',
    paidListing: false,
    isListed: false,
  });
  const contract = await createContract(sequelize, {
    roomId: room,
    landlordId,
    tenantId,
  });
  const bill = await createBill(
    sequelize,
    { contractId: contract, landlordId },
    {
      totalAmount: amount,
      paidAmount: amount,
      status: 'paid',
      dueDate: options.dueDate ?? vnDate(10),
    },
  );
  const payment = await createPayment(
    sequelize,
    { payerId: tenantId, landlordId },
    {
      billId: bill,
      amount,
      method: 'cash',
      status: 'success',
    },
  );

  await createPaymentAllocation(
    sequelize,
    { paymentId: payment, billId: bill },
    { amount },
  );

  return { house, room, contract, bill, payment };
};

const withAuth = (token: string) => ({ Authorization: bearer(token) });

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  await clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('finance API', () => {
  it('enforces authentication, permissions and idempotency headers', async () => {
    const client = createApiClient();
    await client.get('/api/admin/payment-refunds').expect(401);
    await client.get('/api/admin/payouts').expect(401);
    await client.get('/api/me/payouts').expect(401);

    const admin = await makeAccount('admin');
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');

    await tenant.agent
      .get('/api/admin/payment-refunds')
      .set(withAuth(tenant.accessToken))
      .expect(403);
    await landlord.agent
      .get('/api/admin/payouts')
      .set(withAuth(landlord.accessToken))
      .expect(403);
    await tenant.agent
      .get('/api/me/payouts')
      .set(withAuth(tenant.accessToken))
      .expect(403);
    await landlord.agent
      .get('/api/me/payouts')
      .set(withAuth(landlord.accessToken))
      .expect(200);

    const refundWithoutKey = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .send({ paymentId: 1, reason: 'Khách trả nhầm' })
      .expect(400);
    expect(refundWithoutKey.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');

    const payoutWithoutKey = await admin.agent
      .post(`/api/admin/landlords/${landlord.userId}/payouts`)
      .set(withAuth(admin.accessToken))
      .send({})
      .expect(400);
    expect(payoutWithoutKey.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('refunds a bill payment, reverses allocations and enforces transitions', async () => {
    const admin = await makeAccount('admin');
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const first = await createPaidPayment(landlord.userId, tenant.userId);

    const created = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-key-1')
      .send({ paymentId: first.payment, reason: 'Khách trả nhầm' })
      .expect(201);

    expect(created.body.data.replayed).toBe(false);
    const refundId = created.body.data.refund.id as number;
    expect(created.body.data.refund).toMatchObject({
      paymentId: first.payment,
      amount: '3000000.00',
      status: 'pending',
    });

    const replay = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-key-1')
      .send({ paymentId: first.payment, reason: 'Khách trả nhầm' })
      .expect(201);
    expect(replay.body.data.replayed).toBe(true);
    expect(replay.body.data.refund.id).toBe(refundId);

    const reused = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-key-1')
      .send({ paymentId: first.payment + 100, reason: 'Khách trả nhầm' })
      .expect(422);
    expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const duplicate = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-key-duplicate')
      .send({ paymentId: first.payment, reason: 'Khách trả nhầm lần 2' })
      .expect(409);
    expect(duplicate.body.code).toBe('PAYMENT_REFUND_ALREADY_EXISTS');

    const processing = await admin.agent
      .patch(`/api/admin/payment-refunds/${refundId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'processing' })
      .expect(200);
    expect(processing.body.data.refund.status).toBe('processing');

    const completed = await admin.agent
      .patch(`/api/admin/payment-refunds/${refundId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'success', note: 'Đã chuyển khoản' })
      .expect(200);
    expect(completed.body.data.refund).toMatchObject({
      status: 'success',
      processedBy: admin.userId,
    });
    expect(completed.body.data.refund.completedAt).not.toBeNull();

    const bill = await Bill.findByPk(first.bill);
    expect(bill?.getDataValue('paidAmount')).toBe('0.00');
    expect(bill?.getDataValue('status')).toBe('unpaid');
    expect(bill?.getDataValue('paidAt')).toBeNull();

    const payment = await Payment.findByPk(first.payment);
    expect(payment?.getDataValue('status')).toBe('refunded');
    expect(await PaymentAllocation.count({ where: { paymentId: first.payment } })).toBe(0);

    const invalidTransition = await admin.agent
      .patch(`/api/admin/payment-refunds/${refundId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'failed' })
      .expect(409);
    expect(invalidTransition.body.code).toBe('PAYMENT_REFUND_INVALID_STATE');

    const notEligible = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-key-after-success')
      .send({ paymentId: first.payment, reason: 'Hoàn lần nữa' })
      .expect(422);
    expect(notEligible.body.code).toBe('PAYMENT_REFUND_NOT_ELIGIBLE');

    const list = await admin.agent
      .get('/api/admin/payment-refunds')
      .query({ paymentId: first.payment })
      .set(withAuth(admin.accessToken))
      .expect(200);
    expect(list.body.pagination.total).toBe(1);
    expect(list.body.data[0].id).toBe(refundId);

    await admin.agent
      .get(`/api/admin/payment-refunds/${refundId}`)
      .set(withAuth(admin.accessToken))
      .expect(200);

    const second = await createPaidPayment(landlord.userId, tenant.userId);
    const cancelable = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-key-cancel')
      .send({ paymentId: second.payment, reason: 'Chờ xác minh' })
      .expect(201);

    const canceled = await admin.agent
      .patch(`/api/admin/payment-refunds/${cancelable.body.data.refund.id}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'canceled' })
      .expect(200);
    expect(canceled.body.data.refund.status).toBe('canceled');

    const secondPayment = await Payment.findByPk(second.payment);
    expect(secondPayment?.getDataValue('status')).toBe('success');
    const secondBill = await Bill.findByPk(second.bill);
    expect(secondBill?.getDataValue('status')).toBe('paid');

    await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-key-after-cancel')
      .send({ paymentId: second.payment, reason: 'Hoàn sau khi hủy yêu cầu cũ' })
      .expect(201);
  });

  it('locks refunds while a payout is pending and releases them when canceled', async () => {
    const admin = await makeAccount('admin');
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    await createBankAccount(sequelize, landlord.userId, { isDefault: true });
    const paid = await createPaidPayment(landlord.userId, tenant.userId);

    const payout = await admin.agent
      .post(`/api/admin/landlords/${landlord.userId}/payouts`)
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'payout-lock-1')
      .send({})
      .expect(201);
    const payoutId = payout.body.data.payout.id as number;

    const locked = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-lock-1')
      .send({ paymentId: paid.payment, reason: 'Khách yêu cầu hoàn' })
      .expect(409);
    expect(locked.body.code).toBe('PAYMENT_REFUND_PAYOUT_LOCKED');

    const canceled = await admin.agent
      .patch(`/api/admin/payouts/${payoutId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'canceled', note: 'Hủy để hoàn tiền' })
      .expect(200);
    expect(canceled.body.data.payout.status).toBe('canceled');
    expect(canceled.body.data.payout.items[0].releasedAt).not.toBeNull();

    await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-lock-2')
      .send({ paymentId: paid.payment, reason: 'Khách yêu cầu hoàn' })
      .expect(201);
  });

  it('creates payouts with commission, recovery deduction and cancellation reversal', async () => {
    const admin = await makeAccount('admin');
    const landlord = await makeAccount('landlord');
    const otherLandlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const bankAccount = await createBankAccount(sequelize, landlord.userId, {
      isDefault: true,
      accountNumber: '0123456789',
    });
    const first = await createPaidPayment(landlord.userId, tenant.userId);
    await setCommissionPercent(landlord.userId, '10.00');

    const created = await admin.agent
      .post(`/api/admin/landlords/${landlord.userId}/payouts`)
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'payout-key-1')
      .send({ note: 'Chi trả tháng 3' })
      .expect(201);

    expect(created.body.data.replayed).toBe(false);
    const payout = created.body.data.payout;
    const payoutId = payout.id as number;
    expect(payout).toMatchObject({
      landlordId: landlord.userId,
      grossAmount: '3000000.00',
      commissionAmount: '300000.00',
      recoveryDeduction: '0.00',
      netAmount: '2700000.00',
      status: 'pending',
      receiverBankAccountId: bankAccount,
    });
    expect(payout.receiverAccountNumberMasked).toContain('*');
    expect(payout.receiverAccountNumberMasked).not.toBe('0123456789');
    expect(payout.items).toHaveLength(1);
    expect(payout.items[0]).toMatchObject({
      paymentId: first.payment,
      amount: '3000000.00',
      commissionPercent: '10.00',
      commissionAmount: '300000.00',
      netAmount: '2700000.00',
    });

    const [stored] = await sequelize.query<{ receiverAccountNumber: string }>(
      'SELECT receiverAccountNumber FROM landlord_payouts WHERE id = ?',
      { replacements: [payoutId], type: QueryTypes.SELECT },
    );
    expect(stored.receiverAccountNumber).not.toBe('0123456789');
    expect(bankAccountCipher.isEncrypted(stored.receiverAccountNumber)).toBe(true);

    const replay = await admin.agent
      .post(`/api/admin/landlords/${landlord.userId}/payouts`)
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'payout-key-1')
      .send({ note: 'Chi trả tháng 3' })
      .expect(201);
    expect(replay.body.data.replayed).toBe(true);
    expect(replay.body.data.payout.id).toBe(payoutId);

    const noMore = await admin.agent
      .post(`/api/admin/landlords/${landlord.userId}/payouts`)
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'payout-key-2')
      .send({})
      .expect(422);
    expect(noMore.body.code).toBe('LANDLORD_PAYOUT_NO_ELIGIBLE_PAYMENTS');

    const mine = await landlord.agent
      .get('/api/me/payouts')
      .set(withAuth(landlord.accessToken))
      .expect(200);
    expect(mine.body.pagination.total).toBe(1);
    await landlord.agent
      .get(`/api/me/payouts/${payoutId}`)
      .set(withAuth(landlord.accessToken))
      .expect(200);
    await otherLandlord.agent
      .get(`/api/me/payouts/${payoutId}`)
      .set(withAuth(otherLandlord.accessToken))
      .expect(404);

    const invalid = await admin.agent
      .patch(`/api/admin/payouts/${payoutId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'paid' })
      .expect(409);
    expect(invalid.body.code).toBe('LANDLORD_PAYOUT_INVALID_STATE');

    await admin.agent
      .patch(`/api/admin/payouts/${payoutId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'processing' })
      .expect(200);
    const paidPayout = await admin.agent
      .patch(`/api/admin/payouts/${payoutId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'paid' })
      .expect(200);
    expect(paidPayout.body.data.payout.status).toBe('paid');
    expect(paidPayout.body.data.payout.paidAt).not.toBeNull();

    const refund = await admin.agent
      .post('/api/admin/payment-refunds')
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'refund-after-paid-payout')
      .send({ paymentId: first.payment, reason: 'Hoàn sau khi đã chi trả' })
      .expect(201);
    const refundId = refund.body.data.refund.id as number;
    await admin.agent
      .patch(`/api/admin/payment-refunds/${refundId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'processing' })
      .expect(200);
    await admin.agent
      .patch(`/api/admin/payment-refunds/${refundId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'success' })
      .expect(200);

    const recoveries = await admin.agent
      .get('/api/admin/payout-recoveries')
      .query({ landlordId: landlord.userId })
      .set(withAuth(admin.accessToken))
      .expect(200);
    expect(recoveries.body.pagination.total).toBe(1);
    const recovery = recoveries.body.data[0];
    expect(recovery).toMatchObject({
      paymentId: first.payment,
      refundId,
      landlordId: landlord.userId,
      amount: '2700000.00',
      recoveredAmount: '0.00',
      status: 'pending',
    });

    const mineRecoveries = await landlord.agent
      .get('/api/me/payout-recoveries')
      .query({ status: 'pending' })
      .set(withAuth(landlord.accessToken))
      .expect(200);
    expect(mineRecoveries.body.pagination.total).toBe(1);

    const second = await createPaidPayment(landlord.userId, tenant.userId);
    const secondPayout = await admin.agent
      .post(`/api/admin/landlords/${landlord.userId}/payouts`)
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'payout-key-3')
      .send({})
      .expect(201);
    const secondPayoutId = secondPayout.body.data.payout.id as number;
    expect(secondPayout.body.data.payout).toMatchObject({
      grossAmount: '3000000.00',
      commissionAmount: '300000.00',
      recoveryDeduction: '2700000.00',
      netAmount: '0.00',
      status: 'pending',
    });
    expect(secondPayout.body.data.payout.items[0].paymentId).toBe(second.payment);
    expect(secondPayout.body.data.payout.recoveryItems).toHaveLength(1);
    expect(secondPayout.body.data.payout.recoveryItems[0]).toMatchObject({
      recoveryId: recovery.id,
      amount: '2700000.00',
    });
    expect(secondPayout.body.data.payout.recoveryItems[0].recovery.status).toBe('recovered');

    const canceled = await admin.agent
      .patch(`/api/admin/payouts/${secondPayoutId}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'canceled', note: 'Hủy kỳ chi trả' })
      .expect(200);
    expect(canceled.body.data.payout).toMatchObject({
      status: 'canceled',
      recoveryDeduction: '0.00',
      netAmount: '2700000.00',
    });
    expect(canceled.body.data.payout.items[0].releasedAt).not.toBeNull();
    expect(canceled.body.data.payout.recoveryItems).toHaveLength(0);

    const afterCancel = await admin.agent
      .get(`/api/admin/payout-recoveries/${recovery.id}`)
      .set(withAuth(admin.accessToken))
      .expect(200);
    expect(afterCancel.body.data.recovery).toMatchObject({
      status: 'pending',
      recoveredAmount: '0.00',
    });

    const recovered = await admin.agent
      .patch(`/api/admin/payout-recoveries/${recovery.id}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'recovered', note: 'Chủ trọ đã chuyển khoản' })
      .expect(200);
    expect(recovered.body.data.recovery).toMatchObject({
      status: 'recovered',
      recoveredAmount: '2700000.00',
      processedBy: admin.userId,
    });

    const invalidRecovery = await admin.agent
      .patch(`/api/admin/payout-recoveries/${recovery.id}/status`)
      .set(withAuth(admin.accessToken))
      .send({ status: 'failed' })
      .expect(409);
    expect(invalidRecovery.body.code).toBe('PAYOUT_RECOVERY_INVALID_STATE');

    const thirdPayout = await admin.agent
      .post(`/api/admin/landlords/${landlord.userId}/payouts`)
      .set(withAuth(admin.accessToken))
      .set('Idempotency-Key', 'payout-key-4')
      .send({})
      .expect(201);
    expect(thirdPayout.body.data.payout).toMatchObject({
      grossAmount: '3000000.00',
      commissionAmount: '300000.00',
      recoveryDeduction: '0.00',
      netAmount: '2700000.00',
    });
  });

  it('runs the weekly payout job for the previous Vietnam week idempotently', async () => {
    const admin = await makeAccount('admin');
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    await createBankAccount(sequelize, landlord.userId, { isDefault: true });
    const paid = await createPaidPayment(landlord.userId, tenant.userId);
    await updateRow(sequelize, 'payments', paid.payment, {
      paidAt: new Date('2026-03-10T03:00:00.000Z'),
    });

    const firstRun = await runWeeklyPayoutJob(new Date('2026-03-18T03:00:00.000Z'));
    expect(firstRun).toMatchObject({
      periodStart: '2026-03-09',
      periodEnd: '2026-03-15',
      created: 1,
      skipped: 0,
      failed: 0,
    });

    const secondRun = await runWeeklyPayoutJob(new Date('2026-03-18T03:00:00.000Z'));
    expect(secondRun).toMatchObject({
      created: 0,
      skipped: 0,
      failed: 0,
    });

    const list = await admin.agent
      .get('/api/admin/payouts')
      .query({ landlordId: landlord.userId })
      .set(withAuth(admin.accessToken))
      .expect(200);
    expect(list.body.pagination.total).toBe(1);
    expect(list.body.data[0]).toMatchObject({
      periodStart: '2026-03-09',
      periodEnd: '2026-03-15',
      grossAmount: '3000000.00',
      netAmount: '3000000.00',
      requestedBy: null,
    });
  });
});
