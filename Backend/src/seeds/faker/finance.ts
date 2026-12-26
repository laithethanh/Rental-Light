import { QueryTypes } from 'sequelize';
import {
  LandlordPayout,
  PaymentRefund,
  PayoutItem,
  PayoutRefundRecovery,
  sequelize,
} from '../../models';
import type { AuthSeedResult } from './auth';
import { type PaymentRef, dateAgo, dateOnly, insertRows } from './context';

const REFUND_STATUSES = ['pending', 'processing', 'success', 'failed', 'canceled'] as const;
const EXTRA_PAYOUT_STATUSES = ['pending', 'processing', 'failed', 'canceled'] as const;
const RECOVERY_STATUSES = ['pending', 'recovered', 'failed', 'canceled'] as const;

export const seedFinance = async (
  auth: AuthSeedResult,
  payments: PaymentRef[],
): Promise<void> => {
  const refundable = payments.filter(
    (payment) => payment.status === 'refunded' && payment.billId !== null,
  );

  if (refundable.length < REFUND_STATUSES.length) {
    return;
  }

  const adminId = auth.admins[0]?.id ?? null;
  const refundTargets = refundable.slice(0, REFUND_STATUSES.length);

  const refundRows = refundTargets.map((payment, index) => {
    const status = REFUND_STATUSES[index] ?? 'pending';
    const processed = status === 'processing' || status === 'success' || status === 'failed';
    const completed = status === 'success' || status === 'failed';
    return {
      refundCode: `REF-${String(index + 1).padStart(4, '0')}`,
      paymentId: payment.id,
      amount: payment.amount,
      reason: 'Hoàn tiền giao dịch thanh toán hóa đơn',
      status,
      idempotencyKey: `seed-refund-${status}-${payment.id}`,
      requestedBy: adminId ?? payment.payerId,
      processedBy: processed ? adminId : null,
      processedAt: processed ? dateAgo(10 + index) : null,
      completedAt: completed ? dateAgo(8 + index) : null,
      note: status === 'failed' ? 'Ngân hàng từ chối hoàn tiền' : null,
      createdAt: dateAgo(20 + index),
      updatedAt: dateAgo(1),
    };
  });

  await insertRows(PaymentRefund, refundRows);

  const refundRowsDb = await sequelize.query<{
    id: number;
    paymentId: number;
    amount: string;
    status: string;
  }>(
    'SELECT id, paymentId, amount, status FROM payment_refunds ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const refundByPayment = new Map(
    refundRowsDb.map((row) => [Number(row.paymentId), row]),
  );

  const paidPayoutRows = refundTargets.slice(0, RECOVERY_STATUSES.length).map((payment, index) => ({
    payoutCode: `SEED-PAYOUT-PAID-${index + 1}`,
    landlordId: payment.landlordId,
    periodStart: dateOnly(dateAgo(60)),
    periodEnd: dateOnly(dateAgo(30)),
    grossAmount: payment.amount,
    commissionAmount: '0.00',
    recoveryDeduction: '0.00',
    netAmount: payment.amount,
    status: 'paid' as const,
    idempotencyKey: `seed-payout-paid-${index + 1}`,
    receiverBankAccountId: auth.bankAccountByUser.get(payment.landlordId) ?? null,
    receiverBankName: null,
    receiverBankBin: null,
    receiverAccountNumber: null,
    receiverAccountHolder: null,
    requestedBy: adminId,
    processedBy: adminId,
    paidAt: dateAgo(20 + index),
    failedAt: null,
    canceledAt: null,
    note: 'Kỳ chi trả demo',
    createdAt: dateAgo(30),
    updatedAt: dateAgo(1),
  }));

  const otherPayoutRows = EXTRA_PAYOUT_STATUSES.map((status, index) => {
    const landlord = auth.landlords[index % Math.max(1, auth.landlords.length)];
    const landlordId = landlord?.id ?? adminId;
    if (landlordId === null) {
      return null;
    }
    const amount = '1000000.00';
    const processed = status === 'processing' || status === 'failed';
    return {
      payoutCode: `SEED-PAYOUT-${status.toUpperCase()}`,
      landlordId,
      periodStart: dateOnly(dateAgo(60)),
      periodEnd: dateOnly(dateAgo(30)),
      grossAmount: amount,
      commissionAmount: '0.00',
      recoveryDeduction: '0.00',
      netAmount: amount,
      status,
      idempotencyKey: `seed-payout-${status}`,
      receiverBankAccountId: auth.bankAccountByUser.get(landlordId) ?? null,
      receiverBankName: null,
      receiverBankBin: null,
      receiverAccountNumber: null,
      receiverAccountHolder: null,
      requestedBy: status === 'canceled' ? adminId : null,
      processedBy: processed ? adminId : null,
      paidAt: null,
      failedAt: status === 'failed' ? dateAgo(15) : null,
      canceledAt: status === 'canceled' ? dateAgo(12) : null,
      note: status === 'canceled' ? 'Hủy kỳ chi trả demo' : null,
      createdAt: dateAgo(40),
      updatedAt: dateAgo(1),
    };
  }).filter((row): row is NonNullable<typeof row> => row !== null);

  await insertRows(LandlordPayout, [...paidPayoutRows, ...otherPayoutRows]);

  const payoutDb = await sequelize.query<{ id: number; payoutCode: string }>(
    'SELECT id, payoutCode FROM landlord_payouts ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const payoutByCode = new Map(payoutDb.map((row) => [row.payoutCode, Number(row.id)]));

  const itemRows = refundTargets.slice(0, RECOVERY_STATUSES.length).map((payment, index) => {
    const payoutId = payoutByCode.get(`SEED-PAYOUT-PAID-${index + 1}`);
    if (payoutId === undefined) {
      return null;
    }
    return {
      payoutId,
      paymentId: payment.id,
      amount: payment.amount,
      commissionPercent: '0.00',
      commissionAmount: '0.00',
      netAmount: payment.amount,
      releasedAt: null,
      createdAt: dateAgo(25),
    };
  }).filter((row): row is NonNullable<typeof row> => row !== null);

  if (itemRows.length > 0) {
    await insertRows(PayoutItem, itemRows);
  }

  const itemDb = await sequelize.query<{ id: number; paymentId: number }>(
    'SELECT id, paymentId FROM payout_items ORDER BY id ASC',
    { type: QueryTypes.SELECT },
  );
  const itemByPayment = new Map(itemDb.map((row) => [Number(row.paymentId), Number(row.id)]));

  const recoveryRows = refundTargets
    .slice(0, RECOVERY_STATUSES.length)
    .map((payment, index) => {
      const status = RECOVERY_STATUSES[index] ?? 'pending';
      const refund = refundByPayment.get(payment.id);
      const payoutItemId = itemByPayment.get(payment.id);
      if (refund === undefined || payoutItemId === undefined) {
        return null;
      }
      const processed = status === 'recovered' || status === 'failed';
      return {
        payoutItemId,
        paymentId: payment.id,
        refundId: Number(refund.id),
        landlordId: payment.landlordId,
        amount: refund.amount,
        recoveredAmount: status === 'recovered' ? refund.amount : '0.00',
        status,
        processedBy: processed ? adminId : null,
        processedAt: processed ? dateAgo(7 + index) : null,
        note: status === 'failed' ? 'Không thể thu hồi từ chủ trọ' : null,
        createdAt: dateAgo(15 + index),
        updatedAt: dateAgo(1),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  if (recoveryRows.length > 0) {
    await insertRows(PayoutRefundRecovery, recoveryRows);
  }
};
