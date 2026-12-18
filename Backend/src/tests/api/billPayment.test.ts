import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createBill,
  createContract,
  createHouse,
  createMediaAsset,
  createRoleAssignment,
  createRoom,
  createUser,
  ensureLandlordProfile,
  findRoleId,
  insertRow,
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

const makeAccount = async (roleName: AccountRole): Promise<ApiAccount> => {
  const phone = `094${String(nextSequence()).padStart(7, '0').slice(-7)}`;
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

interface Fixture {
  houseId: number;
  roomId: number;
  contractId: number;
}

const makeFixture = async (
  landlordId: number,
  tenantId: number,
): Promise<Fixture> => {
  const houseId = await createHouse(sequelize, landlordId);
  const roomId = await createRoom(sequelize, houseId);
  const contractId = await createContract(sequelize, {
    roomId,
    landlordId,
    tenantId,
  });

  return { houseId, roomId, contractId };
};

const makeProofMedia = (uploadedBy: number): Promise<number> =>
  createMediaAsset(sequelize, uploadedBy, {
    purpose: 'payment_proof',
    status: 'uploaded',
  });

const billRow = async (
  billId: number,
): Promise<{ paidAmount: string; status: string; paidAt: Date | null }> => {
  const rows = await sequelize.query<{
    paidAmount: string;
    status: string;
    paidAt: Date | null;
  }>('SELECT paidAmount, status, paidAt FROM bills WHERE id = ?', {
    replacements: [billId],
    type: QueryTypes.SELECT,
  });

  return rows[0] as { paidAmount: string; status: string; paidAt: Date | null };
};

const countAllocations = async (paymentId: number): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(
    'SELECT COUNT(*) AS total FROM payment_allocations WHERE paymentId = ?',
    { replacements: [paymentId], type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total ?? 0);
};

const reportPayment = (
  tenant: ApiAccount,
  payload: Record<string, unknown>,
  idempotencyKey: string,
) =>
  tenant.agent
    .post('/api/payments')
    .set('Authorization', bearer(tenant.accessToken))
    .set('Idempotency-Key', idempotencyKey)
    .send(payload);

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

describe('Bill payment API', () => {
  it('records a partial payment, updates the bill and is idempotent on confirm', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId, houseId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const created = await reportPayment(
      tenant,
      {
        allocations: [{ billId, amount: '2000000.00' }],
        method: 'bank_transfer',
        amount: '2000000.00',
        proofImageMediaId,
      },
      `idem-bill-partial-${nextSequence()}`,
    ).expect(201);

    const paymentId = created.body.data.payment.id as number;
    expect(created.body.data.payment.status).toBe('awaiting_confirmation');
    expect(created.body.data.payment.allocations[0].amount).toBe('2000000.00');

    const confirmed = await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(confirmed.body.data.payment.status).toBe('success');

    let bill = await billRow(billId);
    expect(bill.paidAmount).toBe('2000000.00');
    expect(bill.status).toBe('partial');
    expect(bill.paidAt).toBeNull();
    expect(await countAllocations(paymentId)).toBe(1);

    await landlord.agent
      .post(`/api/payments/${paymentId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    bill = await billRow(billId);
    expect(bill.paidAmount).toBe('2000000.00');
    expect(await countAllocations(paymentId)).toBe(1);

    const list = await landlord.agent
      .get(`/api/bills/${billId}/payments`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(list.body.data.total).toBe(1);
    expect(list.body.data.items[0].id).toBe(paymentId);
    expect(list.body.data.items[0].bill.id).toBe(billId);

    const receipt = await tenant.agent
      .get(`/api/payments/${paymentId}/receipt`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(receipt.body.data.receipt.paymentCode).toBe(
      created.body.data.payment.paymentCode,
    );
    expect(receipt.body.data.receipt.bill.id).toBe(billId);
    expect(receipt.body.data.receipt.allocations[0].billId).toBe(billId);
    expect(receipt.body.data.receipt.room.house.id).toBe(houseId);
  });

  it('marks the bill paid and sets paidAt when the full amount is paid', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const created = await reportPayment(
      tenant,
      {
        billId,
        method: 'bank_transfer',
        amount: '3000000.00',
        proofImageMediaId,
      },
      `idem-bill-full-${nextSequence()}`,
    ).expect(201);

    await landlord.agent
      .post(`/api/payments/${created.body.data.payment.id}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    const bill = await billRow(billId);
    expect(bill.paidAmount).toBe('3000000.00');
    expect(bill.status).toBe('paid');
    expect(bill.paidAt).not.toBeNull();
  });

  it('rejects a payment that exceeds the outstanding amount', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const denied = await reportPayment(
      tenant,
      {
        allocations: [{ billId, amount: '3500000.00' }],
        method: 'bank_transfer',
        amount: '3500000.00',
        proofImageMediaId,
      },
      `idem-bill-over-${nextSequence()}`,
    ).expect(422);

    expect(denied.body.code).toBe('PAYMENT_EXCEEDS_BALANCE');
  });

  it('applies only one of two pending payments that target the same bill', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const payload = {
      allocations: [{ billId, amount: '2000000.00' }],
      method: 'bank_transfer',
      amount: '2000000.00',
      proofImageMediaId,
    };

    const first = await reportPayment(
      tenant,
      payload,
      `idem-race-a-${nextSequence()}`,
    ).expect(201);
    const secondProofImageMediaId = await makeProofMedia(tenant.userId);
    const second = await reportPayment(
      tenant,
      { ...payload, proofImageMediaId: secondProofImageMediaId },
      `idem-race-b-${nextSequence()}`,
    ).expect(201);

    await landlord.agent
      .post(`/api/payments/${first.body.data.payment.id}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    const denied = await landlord.agent
      .post(`/api/payments/${second.body.data.payment.id}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(422);

    expect(denied.body.code).toBe('PAYMENT_EXCEEDS_BALANCE');

    const bill = await billRow(billId);
    expect(bill.paidAmount).toBe('2000000.00');
    expect(bill.status).toBe('partial');
  });

  it('pays multiple bills in one payment and requires the allocations to sum to the amount', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const firstBillId = await createBill(
      sequelize,
      { contractId, landlordId: landlord.userId },
      {
        month: 1,
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
      },
    );
    const secondBillId = await createBill(
      sequelize,
      { contractId, landlordId: landlord.userId },
      {
        month: 2,
        periodStart: '2026-02-01',
        periodEnd: '2026-02-28',
      },
    );
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const mismatched = await reportPayment(
      tenant,
      {
        allocations: [
          { billId: firstBillId, amount: '1000000.00' },
          { billId: secondBillId, amount: '1000000.00' },
        ],
        method: 'bank_transfer',
        amount: '2500000.00',
        proofImageMediaId,
      },
      `idem-multi-bad-${nextSequence()}`,
    ).expect(400);

    expect(mismatched.body.code).toBe('VALIDATION_ERROR');

    const created = await reportPayment(
      tenant,
      {
        allocations: [
          { billId: firstBillId, amount: '1000000.00' },
          { billId: secondBillId, amount: '1000000.00' },
        ],
        method: 'bank_transfer',
        amount: '2000000.00',
        proofImageMediaId,
      },
      `idem-multi-${nextSequence()}`,
    ).expect(201);

    await landlord.agent
      .post(`/api/payments/${created.body.data.payment.id}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    const first = await billRow(firstBillId);
    const second = await billRow(secondBillId);
    expect(first.paidAmount).toBe('1000000.00');
    expect(first.status).toBe('partial');
    expect(second.paidAmount).toBe('1000000.00');
    expect(second.status).toBe('partial');
  });

  it('refuses to confirm when the bill was canceled while the payment was pending', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const created = await reportPayment(
      tenant,
      {
        allocations: [{ billId, amount: '1000000.00' }],
        method: 'bank_transfer',
        amount: '1000000.00',
        proofImageMediaId,
      },
      `idem-canceled-${nextSequence()}`,
    ).expect(201);

    await updateRow(sequelize, 'bills', billId, { status: 'canceled' });

    const denied = await landlord.agent
      .post(`/api/payments/${created.body.data.payment.id}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(409);

    expect(denied.body.code).toBe('BILL_CANCELED');
    expect((await billRow(billId)).paidAmount).toBe('0.00');
  });

  it('records a cash bill payment immediately and replays the same idempotency key', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const idempotencyKey = `idem-cash-bill-${nextSequence()}`;

    const created = await landlord.agent
      .post(`/api/bills/${billId}/cash-payments`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send({ amount: '3000000.00' })
      .expect(201);

    const paymentId = created.body.data.payment.id as number;
    expect(created.body.data.payment.method).toBe('cash');
    expect(created.body.data.payment.status).toBe('success');
    expect((await billRow(billId)).status).toBe('paid');

    const replay = await landlord.agent
      .post(`/api/bills/${billId}/cash-payments`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send({ amount: '3000000.00' })
      .expect(200);

    expect(replay.body.data.payment.id).toBe(paymentId);
    expect((await billRow(billId)).paidAmount).toBe('3000000.00');
    expect(await countAllocations(paymentId)).toBe(1);

    const missing = await landlord.agent
      .post(`/api/bills/${billId}/cash-payments`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ amount: '1000.00' })
      .expect(400);

    expect(missing.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('summarizes receivables per contract and enforces house scope', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId, houseId } = await makeFixture(landlord.userId, tenant.userId);
    await createBill(
      sequelize,
      { contractId, landlordId: landlord.userId },
      {
        totalAmount: '3000000.00',
        paidAmount: '1000000.00',
        status: 'overdue',
        dueDate: '2020-01-01',
      },
    );

    const summary = await landlord.agent
      .get(`/api/houses/${houseId}/receivables`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(summary.body.data.items).toHaveLength(1);
    expect(summary.body.data.items[0].contractId).toBe(contractId);
    expect(summary.body.data.items[0].totalDue).toBe('2000000.00');
    expect(summary.body.data.items[0].overdueDue).toBe('2000000.00');
    expect(summary.body.data.items[0].overdueDays).toBeGreaterThan(0);
    expect(summary.body.data.totalDue).toBe('2000000.00');
    expect(summary.body.data.contractCount).toBe(1);
    expect(summary.body.data.page).toBe(1);
    expect(summary.body.data.limit).toBe(20);

    await tenant.agent
      .get(`/api/houses/${houseId}/receivables`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
  });

  it('marks an overdue bill partial when it is only partially paid', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(
      sequelize,
      { contractId, landlordId: landlord.userId },
      {
        paidAmount: '1000000.00',
        status: 'overdue',
        dueDate: '2020-01-01',
      },
    );
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const created = await reportPayment(
      tenant,
      {
        allocations: [{ billId, amount: '1000000.00' }],
        method: 'bank_transfer',
        amount: '1000000.00',
        proofImageMediaId,
      },
      `idem-overdue-partial-${nextSequence()}`,
    ).expect(201);

    await landlord.agent
      .post(`/api/payments/${created.body.data.payment.id}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    const bill = await billRow(billId);
    expect(bill.paidAmount).toBe('2000000.00');
    expect(bill.status).toBe('partial');
    expect(bill.paidAt).toBeNull();
  });

  it('rejects reusing an idempotency key for a different payload or actor', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const otherTenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);
    const idempotencyKey = `idem-reuse-${nextSequence()}`;
    const payload = {
      allocations: [{ billId, amount: '1000000.00' }],
      method: 'bank_transfer',
      amount: '1000000.00',
      proofImageMediaId,
    };

    await reportPayment(tenant, payload, idempotencyKey).expect(201);

    const differentPayload = await reportPayment(
      tenant,
      { ...payload, amount: '2000000.00', allocations: [{ billId, amount: '2000000.00' }] },
      idempotencyKey,
    ).expect(422);

    expect(differentPayload.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const differentActor = await reportPayment(
      otherTenant,
      payload,
      idempotencyKey,
    ).expect(422);

    expect(differentActor.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('rejects a payment that allocates bills from different contracts', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const first = await makeFixture(landlord.userId, tenant.userId);
    const second = await makeFixture(landlord.userId, tenant.userId);
    const firstBillId = await createBill(sequelize, {
      contractId: first.contractId,
      landlordId: landlord.userId,
    });
    const secondBillId = await createBill(sequelize, {
      contractId: second.contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const denied = await reportPayment(
      tenant,
      {
        allocations: [
          { billId: firstBillId, amount: '1000000.00' },
          { billId: secondBillId, amount: '1000000.00' },
        ],
        method: 'bank_transfer',
        amount: '2000000.00',
        proofImageMediaId,
      },
      `idem-cross-contract-${nextSequence()}`,
    ).expect(422);

    expect(denied.body.code).toBe('PAYMENT_TARGET_INVALID');
  });

  it('rejects a cash payment that exceeds the outstanding amount', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });

    const denied = await landlord.agent
      .post(`/api/bills/${billId}/cash-payments`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', `idem-cash-overpay-${nextSequence()}`)
      .send({ amount: '3000000.01' })
      .expect(422);

    expect(denied.body.code).toBe('PAYMENT_EXCEEDS_BALANCE');
    expect((await billRow(billId)).paidAmount).toBe('0.00');
  });

  it('only issues a receipt for a successfully paid transaction', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const created = await reportPayment(
      tenant,
      {
        allocations: [{ billId, amount: '1000000.00' }],
        method: 'bank_transfer',
        amount: '1000000.00',
        proofImageMediaId,
      },
      `idem-receipt-pending-${nextSequence()}`,
    ).expect(201);

    const denied = await tenant.agent
      .get(`/api/payments/${created.body.data.payment.id}/receipt`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(409);

    expect(denied.body.code).toBe('PAYMENT_RECEIPT_UNAVAILABLE');
  });

  it('refuses to cancel a bill that has a payment awaiting confirmation', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    await reportPayment(
      tenant,
      {
        allocations: [{ billId, amount: '1000000.00' }],
        method: 'bank_transfer',
        amount: '1000000.00',
        proofImageMediaId,
      },
      `idem-cancel-pending-${nextSequence()}`,
    ).expect(201);

    const denied = await landlord.agent
      .post(`/api/bills/${billId}/cancel`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ reason: 'Nhầm hóa đơn' })
      .expect(409);

    expect(denied.body.code).toBe('BILL_HAS_PENDING_PAYMENTS');
  });

  it('applies the late-fee grace period when summarizing receivables', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId, houseId } = await makeFixture(landlord.userId, tenant.userId);
    await updateRow(sequelize, 'app_settings', 1, { lateFeeGraceDays: 3 });

    const today = new Date();
    const vietnamToday = new Date(today.getTime() + 7 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(vietnamToday.getTime() - 2 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    await createBill(
      sequelize,
      { contractId, landlordId: landlord.userId },
      { status: 'unpaid', dueDate: twoDaysAgo },
    );

    const summary = await landlord.agent
      .get(`/api/houses/${houseId}/receivables`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(summary.body.data.items).toHaveLength(1);
    expect(summary.body.data.items[0].totalDue).toBe('3000000.00');
    expect(summary.body.data.items[0].overdueDue).toBe('0.00');
    expect(summary.body.data.items[0].overdueDays).toBe(0);
  });

  it('confirms a payment exactly once under concurrent confirmations', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const proofImageMediaId = await makeProofMedia(tenant.userId);

    const created = await reportPayment(
      tenant,
      {
        allocations: [{ billId, amount: '1000000.00' }],
        method: 'bank_transfer',
        amount: '1000000.00',
        proofImageMediaId,
      },
      `idem-concurrent-confirm-${nextSequence()}`,
    ).expect(201);

    const paymentId = created.body.data.payment.id as number;
    const confirm = () =>
      landlord.agent
        .post(`/api/payments/${paymentId}/confirm`)
        .set('Authorization', bearer(landlord.accessToken));

    const [first, second] = await Promise.all([confirm(), confirm()]);
    expect([first.status, second.status]).toEqual([200, 200]);

    const bill = await billRow(billId);
    expect(bill.paidAmount).toBe('1000000.00');
    expect(bill.status).toBe('partial');
    expect(await countAllocations(paymentId)).toBe(1);
  });

  it('replays the legacy house cash endpoint by idempotency key', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const { contractId, houseId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });
    const idempotencyKey = `idem-house-cash-${nextSequence()}`;

    const created = await landlord.agent
      .post(`/api/houses/${houseId}/payments/cash`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send({ billId })
      .expect(201);

    const replay = await landlord.agent
      .post(`/api/houses/${houseId}/payments/cash`)
      .set('Authorization', bearer(landlord.accessToken))
      .set('Idempotency-Key', idempotencyKey)
      .send({ billId })
      .expect(200);

    expect(replay.body.data.payment.id).toBe(created.body.data.payment.id);
    expect((await billRow(billId)).paidAmount).toBe('3000000.00');
    expect((await billRow(billId)).status).toBe('paid');
  });

  it('lets an active occupant view a bill but refuses occupant payments', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const occupant = await makeAccount('tenant');
    const { contractId } = await makeFixture(landlord.userId, tenant.userId);
    const billId = await createBill(sequelize, {
      contractId,
      landlordId: landlord.userId,
    });

    await insertRow(sequelize, 'contract_occupants', {
      contractId,
      userId: occupant.userId,
      fullName: 'Nguoi o cung',
      isRepresentative: false,
      moveOutDate: null,
    });

    const detail = await occupant.agent
      .get(`/api/bills/${billId}`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(detail.body.data.bill.id).toBe(billId);
    expect(detail.body.data.paymentInstruction).toBeNull();

    const proofImageMediaId = await makeProofMedia(occupant.userId);
    const rejected = await reportPayment(
      occupant,
      {
        allocations: [{ billId, amount: '1000000.00' }],
        method: 'bank_transfer',
        amount: '1000000.00',
        proofImageMediaId,
      },
      `idem-occupant-pay-${nextSequence()}`,
    ).expect(422);

    expect(rejected.body.code).toBe('PAYMENT_PAYER_INVALID');
    expect((await billRow(billId)).paidAmount).toBe('0.00');
  });
});
