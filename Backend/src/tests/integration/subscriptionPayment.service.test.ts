import { createHmac } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import * as repository from '../../repositories/subscription.repository';
import { syncSubscriptions } from '../../services/subscription.service';
import {
  expireSubscriptionPayments,
  handleVnpayIpn,
  payInvoice,
} from '../../services/subscriptionPayment.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoom,
  createUser,
  updateRow,
} from '../helpers/factories';

const VNPAY_HASH_SECRET = 'integration-test-vnpay-secret';

const signQuery = (params: Record<string, string>): Record<string, string> => {
  const hashData = Object.keys(params)
    .filter((key) => params[key] !== '')
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key] ?? '').replace(/%20/g, '+')}`)
    .join('&');

  const secureHash = createHmac('sha512', VNPAY_HASH_SECRET)
    .update(Buffer.from(hashData, 'utf8'))
    .digest('hex');

  return { ...params, vnp_SecureHash: secureHash, vnp_SecureHashType: 'HmacSHA512' };
};

const buildIpnQuery = (input: {
  paymentCode: string;
  amount: string;
  responseCode?: string;
  transactionStatus?: string;
  transactionNo?: string;
}): Record<string, string> =>
  signQuery({
    vnp_TxnRef: input.paymentCode,
    vnp_ResponseCode: input.responseCode ?? '00',
    vnp_TransactionStatus: input.transactionStatus ?? '00',
    vnp_TransactionNo: input.transactionNo ?? 'SUB-TXN-1',
    vnp_Amount: `${Math.round(Number(input.amount) * 100)}`,
    vnp_OrderInfo: `Thanh toan phi quan ly ${input.paymentCode}`,
  });

const setupInvoice = async () => {
  const landlordId = await createUser(sequelize);
  const houseId = await createHouse(sequelize, landlordId);
  await createRoom(sequelize, houseId);
  await syncSubscriptions(houseId);

  const rows = await sequelize.query<{
    id: number;
    subscriptionId: number;
    totalAmount: string;
    status: string;
  }>(
    `SELECT id, subscriptionId, totalAmount, status
       FROM subscription_invoices
      WHERE subscriptionId = (SELECT id FROM landlord_subscriptions WHERE houseId = ?)
      ORDER BY id ASC LIMIT 1`,
    { replacements: [houseId], type: QueryTypes.SELECT },
  );
  const invoice = rows[0];
  if (invoice === undefined) throw new Error('Invoice not created');
  return { landlordId, houseId, invoice };
};

const paymentStatus = async (paymentCode: string): Promise<string> => {
  const rows = await sequelize.query<{ status: string }>(
    'SELECT status FROM subscription_payments WHERE paymentCode = ? LIMIT 1',
    { replacements: [paymentCode], type: QueryTypes.SELECT },
  );
  return rows[0]?.status ?? 'missing';
};

const invoiceStatus = async (invoiceId: number): Promise<string> => {
  const rows = await sequelize.query<{ status: string }>(
    'SELECT status FROM subscription_invoices WHERE id = ? LIMIT 1',
    { replacements: [invoiceId], type: QueryTypes.SELECT },
  );
  return rows[0]?.status ?? 'missing';
};

const countPendingPayments = async (invoiceId: number): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(
    "SELECT COUNT(*) AS total FROM subscription_payments WHERE invoiceId = ? AND status = 'pending'",
    { replacements: [invoiceId], type: QueryTypes.SELECT },
  );
  return Number(rows[0]?.total ?? 0);
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('subscription payment flow', () => {
  it('creates one pending payment per invoice and confirms a valid IPN once', async () => {
    const { landlordId, invoice } = await setupInvoice();

    const first = await payInvoice({
      landlordId,
      invoiceId: invoice.id,
      idempotencyKey: 'idem-sub-first',
      ipAddress: '127.0.0.1',
    });
    expect(first.payment.status).toBe('pending');
    expect(first.payment.amount).toBe(invoice.totalAmount);
    expect(first.paymentUrl).toBeTruthy();

    const second = await payInvoice({
      landlordId,
      invoiceId: invoice.id,
      idempotencyKey: 'idem-sub-second',
      ipAddress: '127.0.0.1',
    });
    expect(second.payment.id).toBe(first.payment.id);
    expect(await countPendingPayments(invoice.id)).toBe(1);

    const ipn = buildIpnQuery({
      paymentCode: first.payment.paymentCode,
      amount: first.payment.amount,
      transactionNo: 'SUB-TXN-OK',
    });

    await expect(handleVnpayIpn(ipn)).resolves.toEqual({
      RspCode: '00',
      Message: 'Confirm Success',
    });
    expect(await paymentStatus(first.payment.paymentCode)).toBe('success');
    expect(await invoiceStatus(invoice.id)).toBe('paid');

    await expect(handleVnpayIpn(ipn)).resolves.toEqual({
      RspCode: '02',
      Message: 'Payment already confirmed',
    });
    expect(await paymentStatus(first.payment.paymentCode)).toBe('success');
  });

  it('rejects an IPN whose response code is successful but transaction status failed', async () => {
    const { landlordId, invoice } = await setupInvoice();
    const { payment } = await payInvoice({
      landlordId,
      invoiceId: invoice.id,
      idempotencyKey: 'idem-sub-bad-status',
      ipAddress: '127.0.0.1',
    });

    const result = await handleVnpayIpn(
      buildIpnQuery({
        paymentCode: payment.paymentCode,
        amount: payment.amount,
        transactionStatus: '01',
        transactionNo: 'SUB-TXN-BAD-STATUS',
      }),
    );

    expect(result.RspCode).toBe('99');
    expect(await paymentStatus(payment.paymentCode)).toBe('pending');
    expect(await invoiceStatus(invoice.id)).toBe('pending');
  });

  it('fails an expired pending payment and rejects a late IPN', async () => {
    const { landlordId, invoice } = await setupInvoice();
    const { payment } = await payInvoice({
      landlordId,
      invoiceId: invoice.id,
      idempotencyKey: 'idem-sub-expired',
      ipAddress: '127.0.0.1',
    });
    await updateRow(sequelize, 'subscription_payments', payment.id, {
      expiresAt: new Date(Date.now() - 60_000),
    });

    const result = await handleVnpayIpn(
      buildIpnQuery({
        paymentCode: payment.paymentCode,
        amount: payment.amount,
        transactionNo: 'SUB-TXN-LATE',
      }),
    );

    expect(result.RspCode).toBe('99');
    expect(await paymentStatus(payment.paymentCode)).toBe('failed');
    expect(await invoiceStatus(invoice.id)).toBe('pending');

    const retry = await payInvoice({
      landlordId,
      invoiceId: invoice.id,
      idempotencyKey: 'idem-sub-expired-retry',
      ipAddress: '127.0.0.1',
    });
    expect(retry.payment.id).not.toBe(payment.id);
    expect(retry.payment.status).toBe('pending');
  });

  it('expires pending subscription payments in bulk', async () => {
    const { landlordId, invoice } = await setupInvoice();
    const { payment } = await payInvoice({
      landlordId,
      invoiceId: invoice.id,
      idempotencyKey: 'idem-sub-job-expire',
      ipAddress: '127.0.0.1',
    });
    await updateRow(sequelize, 'subscription_payments', payment.id, {
      expiresAt: new Date(Date.now() - 60_000),
    });

    await expect(expireSubscriptionPayments()).resolves.toBeGreaterThanOrEqual(1);
    expect(await paymentStatus(payment.paymentCode)).toBe('failed');
    expect(await countPendingPayments(invoice.id)).toBe(0);
  });

  it('flags a duplicate successful payment when the invoice was already paid', async () => {
    const { landlordId, invoice } = await setupInvoice();
    const { payment } = await payInvoice({
      landlordId,
      invoiceId: invoice.id,
      idempotencyKey: 'idem-sub-paid-first',
      ipAddress: '127.0.0.1',
    });
    await handleVnpayIpn(
      buildIpnQuery({
        paymentCode: payment.paymentCode,
        amount: payment.amount,
        transactionNo: 'SUB-TXN-PAID-FIRST',
      }),
    );
    expect(await invoiceStatus(invoice.id)).toBe('paid');

    const second = await repository.insertPayment({
      paymentCode: 'SUBDUP0000000001',
      invoiceId: invoice.id,
      subscriptionId: invoice.subscriptionId,
      landlordId,
      amount: invoice.totalAmount,
      provider: 'vnpay',
      idempotencyKey: 'idem-sub-paid-second',
    });

    const result = await handleVnpayIpn(
      buildIpnQuery({
        paymentCode: second.paymentCode,
        amount: second.amount,
        transactionNo: 'SUB-TXN-PAID-SECOND',
      }),
    );

    expect(result).toEqual({ RspCode: '02', Message: 'Payment already confirmed' });
    expect(await paymentStatus(second.paymentCode)).toBe('success');
    expect(await invoiceStatus(invoice.id)).toBe('paid');
  });
});
