import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { QueryTypes } from 'sequelize';

import { sequelize } from '../../config/database';
import { expireDeposits } from '../../services/deposit.service';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createBankAccount,
  createBill,
  createContract,
  createDeposit,
  createHouse,
  createMediaAsset,
  createPayment,
  createRoleAssignment,
  createRoom,
  createUser,
  ensureLandlordProfile,
  findRoleId,
  nextSequence,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

type AccountRole = 'landlord' | 'tenant';

interface ApiAccount {
  userId: number;
  phone: string;
  agent: Awaited<ReturnType<typeof loginAs>>['agent'];
  accessToken: string;
}

const makeAccount = async (
  roleName: AccountRole,
): Promise<ApiAccount> => {
  const phone = `093${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });

  if (roleName === 'landlord') {
    await ensureLandlordProfile(sequelize, userId);
  }

  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: 'self',
  });

  const { agent, accessToken } = await loginAs(phone, PASSWORD);

  return { userId, phone, agent, accessToken };
};

const makeProofMedia = (uploadedBy: number): Promise<number> =>
  createMediaAsset(sequelize, uploadedBy, {
    purpose: 'payment_proof',
    status: 'uploaded',
  });

const countRows = async (sql: string, replacements: unknown[]): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });

  return Number(rows[0]?.total ?? 0);
};

const selectStatus = async (table: string, id: number): Promise<string | undefined> => {
  const rows = await sequelize.query<{ status: string }>(
    `SELECT status FROM \`${table}\` WHERE id = ?`,
    { replacements: [id], type: QueryTypes.SELECT },
  );

  return rows[0]?.status;
};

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

describe('Deposit hold and direct payment API', () => {
  it('lets exactly one tenant hold a room when two deposits race', async () => {
    const landlord = await makeAccount('landlord');
    const firstTenant = await makeAccount('tenant');
    const secondTenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId, {
      depositAmount: '2000000.00',
    });

    const create = (account: ApiAccount) =>
      account.agent
        .post(`/api/rooms/${roomId}/deposits`)
        .set('Authorization', bearer(account.accessToken))
        .send({});

    const [first, second] = await Promise.all([
      create(firstTenant),
      create(secondTenant),
    ]);

    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([201, 409]);

    const failed = first.status === 409 ? first : second;
    expect(['ROOM_NOT_AVAILABLE', 'DEPOSIT_ROOM_ALREADY_HELD']).toContain(
      failed.body.code,
    );
    expect(
      await countRows('SELECT COUNT(*) AS total FROM deposits WHERE roomId = ?', [
        roomId,
      ]),
    ).toBe(1);
    expect(await selectStatus('rooms', roomId)).toBe('reserved');
  });

  it('lets a landlord hold an offline deposit for a room without a paid listing', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId, {
      depositAmount: '1500000.00',
      paidListing: false,
    });

    const response = await landlord.agent
      .post(`/api/houses/${houseId}/deposits`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomId, phone: tenant.phone })
      .expect(201);

    expect(response.body.data.deposit.status).toBe('pending');
    expect(await selectStatus('rooms', roomId)).toBe('reserved');
  });

  it('still requires a paid listing for a tenant online deposit', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });

    const response = await tenant.agent
      .post(`/api/rooms/${roomId}/deposits`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({})
      .expect(409);

    expect(response.body.code).toBe('ROOM_NOT_AVAILABLE');
  });

  it('replays an idempotent payment and confirms a deposit only once', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId, {
      depositAmount: '1500000.00',
    });

    const created = await tenant.agent
      .post(`/api/rooms/${roomId}/deposits`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({})
      .expect(201);

    const deposit = created.body.data.deposit as { id: number; amount: string };
    const proofImageMediaId = await makeProofMedia(tenant.userId);
    const idempotencyKey = `idem-deposit-${nextSequence()}`;
    const payload = {
      depositId: deposit.id,
      method: 'bank_transfer',
      amount: deposit.amount,
      proofImageMediaId,
    };

    const first = await tenant.agent
      .post('/api/payments')
      .set('Authorization', bearer(tenant.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(201);

    const paymentId = first.body.data.payment.id as number;
    expect(first.body.data.payment.status).toBe('awaiting_confirmation');

    const replay = await tenant.agent
      .post('/api/payments')
      .set('Authorization', bearer(tenant.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(200);

    expect(replay.body.data.payment.id).toBe(paymentId);
    expect(
      await countRows('SELECT COUNT(*) AS total FROM payments WHERE depositId = ?', [
        deposit.id,
      ]),
    ).toBe(1);

    const confirmed = await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(confirmed.body.data.payment.status).toBe('success');

    const repeated = await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(repeated.body.data.payment.id).toBe(paymentId);
    expect(await selectStatus('deposits', deposit.id)).toBe('held');
    expect(
      await countRows('SELECT COUNT(*) AS total FROM payments WHERE depositId = ?', [
        deposit.id,
      ]),
    ).toBe(1);
  });

  it('applies a bill payment once when confirmation is repeated', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const contractId = await createContract(sequelize, {
      roomId,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const created = await tenant.agent
      .post('/api/payments')
      .set('Authorization', bearer(tenant.accessToken))
      .set('Idempotency-Key', `idem-bill-${nextSequence()}`)
      .send({
        billId,
        method: 'bank_transfer',
        amount: '3000000.00',
        proofImageMediaId,
      })
      .expect(201);

    const paymentId = created.body.data.payment.id as number;

    await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    const bills = await sequelize.query<{ paidAmount: string; status: string }>(
      'SELECT paidAmount, status FROM bills WHERE id = ?',
      { replacements: [billId], type: QueryTypes.SELECT },
    );

    expect(bills[0]?.paidAmount).toBe('3000000.00');
    expect(bills[0]?.status).toBe('paid');
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM payment_allocations WHERE paymentId = ?',
        [paymentId],
      ),
    ).toBe(1);
  });

  it('expires a stale hold and releases the room', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId, {
      depositAmount: '2000000.00',
    });

    const created = await tenant.agent
      .post(`/api/rooms/${roomId}/deposits`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({})
      .expect(201);

    const depositId = created.body.data.deposit.id as number;
    await updateRow(sequelize, 'deposits', depositId, {
      expiredAt: new Date(Date.now() - 60_000),
    });

    const expired = await expireDeposits();
    expect(expired).toBeGreaterThanOrEqual(1);

    const detail = await tenant.agent
      .get(`/api/deposits/${depositId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(detail.body.data.deposit.status).toBe('expired');
    expect(await selectStatus('rooms', roomId)).toBe('available');
  });

  it('refuses to confirm a payment after its deposit hold expired', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);

    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      {
        amount: '1000.00',
        status: 'pending',
        expiredAt: new Date(Date.now() - 60_000),
      },
    );
    const paymentId = await createPayment(
      sequelize,
      { payerId: tenant.userId, landlordId: landlord.userId },
      {
        depositId,
        amount: '1000.00',
        status: 'awaiting_confirmation',
        method: 'bank_transfer',
      },
    );

    await expireDeposits();

    const denied = await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(409);

    expect(denied.body.code).toBe('DEPOSIT_EXPIRED');
    expect(await selectStatus('deposits', depositId)).toBe('expired');
    expect(await selectStatus('payments', paymentId)).toBe('awaiting_confirmation');
  });

  it('rejects a confirmation in the expiry window before the job runs', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);

    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      {
        amount: '1000.00',
        status: 'pending',
        expiredAt: new Date(Date.now() - 60_000),
      },
    );
    const paymentId = await createPayment(
      sequelize,
      { payerId: tenant.userId, landlordId: landlord.userId },
      {
        depositId,
        amount: '1000.00',
        status: 'awaiting_confirmation',
        method: 'bank_transfer',
      },
    );

    const denied = await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(409);

    expect(denied.body.code).toBe('DEPOSIT_EXPIRED');
    expect(await selectStatus('deposits', depositId)).toBe('pending');
    expect(await selectStatus('payments', paymentId)).toBe('awaiting_confirmation');
  });

  it('blocks over-refunds and settles the deposit once refunds cover the amount', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );

    const first = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `refund-a-${nextSequence()}`)
      .send({
        amount: '800.00',
        transferMethod: 'bank_transfer',
        transferCode: `TRF-A-${nextSequence()}`,
      })
      .expect(201);

    const blocked = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `refund-b-${nextSequence()}`)
      .send({
        amount: '800.00',
        transferMethod: 'bank_transfer',
        transferCode: `TRF-B-${nextSequence()}`,
      })
      .expect(422);

    expect(blocked.body.code).toBe('DEPOSIT_REFUND_EXCEEDS_AMOUNT');

    const confirmed = await landlord.agent
      .patch(`/api/refund-transfers/${first.body.data.transfer.id}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'success', confirmedAt: new Date().toISOString() })
      .expect(200);

    expect(confirmed.body.data.deposit.refundAmount).toBe('800.00');
    expect(confirmed.body.data.deposit.status).toBe('held');

    const rest = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `refund-c-${nextSequence()}`)
      .send({
        amount: '200.00',
        transferMethod: 'bank_transfer',
        transferCode: `TRF-C-${nextSequence()}`,
      })
      .expect(201);

    const settled = await landlord.agent
      .patch(`/api/refund-transfers/${rest.body.data.transfer.id}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'success', confirmedAt: new Date().toISOString() })
      .expect(200);

    expect(settled.body.data.deposit.refundAmount).toBe('1000.00');
    expect(settled.body.data.deposit.status).toBe('refunded');
  });

  it('does not mark a deposit refund complete or set confirmer fields when the transfer fails', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );

    const created = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `refund-fail-${nextSequence()}`)
      .send({
        amount: '400.00',
        transferMethod: 'bank_transfer',
        transferCode: `TRF-FAIL-${nextSequence()}`,
      })
      .expect(201);

    const failed = await landlord.agent
      .patch(`/api/refund-transfers/${created.body.data.transfer.id}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'failed', confirmedAt: new Date().toISOString() })
      .expect(200);

    expect(failed.body.data.transfer.status).toBe('failed');
    expect(failed.body.data.deposit.refundAmount).toBe('0.00');
    expect(failed.body.data.deposit.status).toBe('held');

    const rows = await sequelize.query<{
      status: string;
      confirmedBy: number | null;
      confirmedAt: Date | null;
    }>(
      'SELECT status, confirmedBy, confirmedAt FROM deposit_refund_transfers WHERE id = ?',
      {
        replacements: [created.body.data.transfer.id],
        type: QueryTypes.SELECT,
      },
    );
    expect(rows[0]).toMatchObject({
      status: 'failed',
      confirmedBy: null,
      confirmedAt: null,
    });
  });

  it('releases the room when a held deposit is fully refunded', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );
    await updateRow(sequelize, 'rooms', roomId, { status: 'reserved' });

    const transfer = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `refund-full-${nextSequence()}`)
      .send({
        amount: '1000.00',
        transferMethod: 'bank_transfer',
        transferCode: `TRF-FULL-${nextSequence()}`,
      })
      .expect(201);

    const settled = await landlord.agent
      .patch(`/api/refund-transfers/${transfer.body.data.transfer.id}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'success', confirmedAt: new Date().toISOString() })
      .expect(200);

    expect(settled.body.data.deposit.status).toBe('refunded');
    expect(await selectStatus('rooms', roomId)).toBe('available');
  });

  it('forfeits the remainder after a partial refund and frees the room', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );
    await updateRow(sequelize, 'rooms', roomId, { status: 'reserved' });

    const partial = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `refund-part-${nextSequence()}`)
      .send({
        amount: '800.00',
        transferMethod: 'bank_transfer',
        transferCode: `TRF-PART-${nextSequence()}`,
      })
      .expect(201);

    await landlord.agent
      .patch(`/api/refund-transfers/${partial.body.data.transfer.id}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'success', confirmedAt: new Date().toISOString() })
      .expect(200);

    expect(await selectStatus('rooms', roomId)).toBe('reserved');

    const forfeited = await landlord.agent
      .post(`/api/deposits/${depositId}/forfeit`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ forfeitedAmount: '200.00', refundReason: 'Khách không nhận phòng' })
      .expect(200);

    expect(forfeited.body.data.deposit.status).toBe('forfeited');
    expect(forfeited.body.data.deposit.refundAmount).toBe('800.00');
    expect(forfeited.body.data.deposit.forfeitedAmount).toBe('200.00');
    expect(await selectStatus('rooms', roomId)).toBe('available');
  });

  it('forbids a tenant of another house from confirming this house payment', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);

    const depositId = await createDeposit(sequelize, {
      userId: tenant.userId,
      roomId,
    });
    const paymentId = await createPayment(
      sequelize,
      { payerId: tenant.userId, landlordId: landlord.userId },
      {
        depositId,
        amount: '3000000.00',
        status: 'awaiting_confirmation',
        method: 'bank_transfer',
      },
    );
    const outsider = await makeAccount('tenant');

    const denied = await outsider.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(outsider.accessToken))
      .expect(403);

    expect(denied.body.code).toBe('FORBIDDEN');
    expect(await selectStatus('payments', paymentId)).toBe('awaiting_confirmation');

    const confirmed = await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(confirmed.body.data.payment.status).toBe('success');
  });

  it('rejects cash collection when direct payment is disabled and cash reports at the API boundary', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');

    const directDisabledHouseId = await createHouse(sequelize, landlord.userId, {
      allowDirectPayment: false,
    });
    const directDisabledRoomId = await createRoom(
      sequelize,
      directDisabledHouseId,
    );
    const directDisabledDepositId = await createDeposit(sequelize, {
      userId: tenant.userId,
      roomId: directDisabledRoomId,
    });

    const cashDenied = await landlord.agent
      .post(`/api/houses/${directDisabledHouseId}/payments/cash`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `idem-cash-house-${nextSequence()}`)
      .send({ depositId: directDisabledDepositId })
      .expect(422);

    expect(cashDenied.body.code).toBe('PAYMENT_MODE_NOT_ALLOWED');

    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(sequelize, {
      userId: tenant.userId,
      roomId,
    });

    const cashViaReport = await tenant.agent
      .post('/api/payments')
      .set('Authorization', bearer(tenant.accessToken))
      .set('Idempotency-Key', `idem-cash-${nextSequence()}`)
      .send({
        depositId,
        method: 'cash',
        amount: '3000000.00',
      })
      .expect(422);

    expect(cashViaReport.body.code).toBe('PAYMENT_METHOD_INVALID');
  });

  it('blocks deposit creation when direct payment is disabled and hides unusable payment instructions', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');

    const disabledHouseId = await createHouse(sequelize, landlord.userId, {
      allowDirectPayment: false,
    });
    const disabledRoomId = await createRoom(sequelize, disabledHouseId);

    const tenantDenied = await tenant.agent
      .post(`/api/rooms/${disabledRoomId}/deposits`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({})
      .expect(422);

    expect(tenantDenied.body.code).toBe('PAYMENT_MODE_NOT_ALLOWED');

    const houseDenied = await landlord.agent
      .post(`/api/houses/${disabledHouseId}/deposits`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomId: disabledRoomId, phone: tenant.phone })
      .expect(422);

    expect(houseDenied.body.code).toBe('PAYMENT_MODE_NOT_ALLOWED');
    expect(await selectStatus('rooms', disabledRoomId)).toBe('available');
    expect(
      await countRows('SELECT COUNT(*) AS total FROM deposits WHERE roomId = ?', [
        disabledRoomId,
      ]),
    ).toBe(0);

    const houseId = await createHouse(sequelize, landlord.userId);
    const bankAccountId = await createBankAccount(sequelize, landlord.userId);
    await updateRow(sequelize, 'houses', houseId, { defaultBankAccountId: bankAccountId });
    const roomId = await createRoom(sequelize, houseId);

    const created = await tenant.agent
      .post(`/api/rooms/${roomId}/deposits`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({})
      .expect(201);

    const deposit = created.body.data.deposit as {
      id: number;
      allowDirectPayment: boolean;
      paymentInstruction: unknown;
    };

    expect(deposit.allowDirectPayment).toBe(true);
    expect(deposit.paymentInstruction).not.toBeNull();

    await updateRow(sequelize, 'houses', houseId, { allowDirectPayment: false });

    const disabledDetail = await tenant.agent
      .get(`/api/deposits/${deposit.id}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(disabledDetail.body.data.deposit.allowDirectPayment).toBe(false);
    expect(disabledDetail.body.data.deposit.paymentInstruction).toBeNull();

    const list = await tenant.agent
      .get('/api/me/deposits')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const listed = (
      list.body.data.items as Array<{ id: number; allowDirectPayment: boolean }>
    ).find((item) => item.id === deposit.id);

    expect(listed?.allowDirectPayment).toBe(false);

    await updateRow(sequelize, 'houses', houseId, { allowDirectPayment: true });
    await updateRow(sequelize, 'deposits', deposit.id, { status: 'held' });

    const heldDetail = await tenant.agent
      .get(`/api/deposits/${deposit.id}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(heldDetail.body.data.deposit.status).toBe('held');
    expect(heldDetail.body.data.deposit.paymentInstruction).toBeNull();
  });

  it('requires an Idempotency-Key when creating a refund transfer', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );

    const denied = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({
        amount: '400.00',
        transferMethod: 'bank_transfer',
      })
      .expect(400);

    expect(denied.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM deposit_refund_transfers WHERE depositId = ?',
        [depositId],
      ),
    ).toBe(0);
  });

  it('replays a refund transfer for a repeated idempotency key without side effects', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );
    const idempotencyKey = `refund-replay-${nextSequence()}`;
    const payload = {
      amount: '400.00',
      transferMethod: 'bank_transfer',
      transferCode: `TRF-REPLAY-${nextSequence()}`,
    };

    const first = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(201);

    expect(first.body.data.replayed).toBe(false);

    const replay = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(200);

    expect(replay.body.data.replayed).toBe(true);
    expect(replay.body.data.transfer.id).toBe(first.body.data.transfer.id);
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM deposit_refund_transfers WHERE depositId = ?',
        [depositId],
      ),
    ).toBe(1);
    expect(
      await countRows(
        `SELECT COUNT(*) AS total FROM activity_logs
          WHERE actionType = 'deposit.refund_transfer.create' AND entityType = 'deposit_refund_transfer'`,
        [],
      ),
    ).toBe(1);
    expect(
      await countRows(
        `SELECT COUNT(*) AS total FROM notifications
          WHERE relatedType = 'deposit' AND relatedId = ?`,
        [depositId],
      ),
    ).toBe(1);
  });

  it('rejects reusing a refund transfer idempotency key for a different request', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );
    const idempotencyKey = `refund-reuse-${nextSequence()}`;
    const payload = {
      amount: '300.00',
      transferMethod: 'bank_transfer',
      transferCode: `TRF-REUSE-${nextSequence()}`,
    };

    await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(201);

    const differentPayload = await landlord.agent
      .post(`/api/deposits/${depositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send({ ...payload, amount: '200.00' })
      .expect(422);

    expect(differentPayload.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const secondRoomId = await createRoom(sequelize, houseId);
    const secondDepositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId: secondRoomId },
      { amount: '1000.00', status: 'held' },
    );

    const differentDeposit = await landlord.agent
      .post(`/api/deposits/${secondDepositId}/refund-transfers`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(422);

    expect(differentDeposit.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM deposit_refund_transfers WHERE depositId IN (?, ?)',
        [depositId, secondDepositId],
      ),
    ).toBe(1);
  });

  it('deduplicates concurrent refund transfer requests with the same idempotency key', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const depositId = await createDeposit(
      sequelize,
      { userId: tenant.userId, roomId },
      { amount: '1000.00', status: 'held' },
    );
    const idempotencyKey = `refund-race-${nextSequence()}`;
    const payload = {
      amount: '500.00',
      transferMethod: 'bank_transfer',
      transferCode: `TRF-RACE-${nextSequence()}`,
    };

    const send = () =>
      landlord.agent
        .post(`/api/deposits/${depositId}/refund-transfers`)
        .set('Authorization', bearer(landlord.accessToken))
        .set('Idempotency-Key', idempotencyKey)
        .send(payload);

    const [first, second] = await Promise.all([send(), send()]);

    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([200, 201]);
    expect(second.body.data.transfer.id ?? first.body.data.transfer.id).toBe(
      first.body.data.transfer.id,
    );
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM deposit_refund_transfers WHERE depositId = ?',
        [depositId],
      ),
    ).toBe(1);
  });
});
