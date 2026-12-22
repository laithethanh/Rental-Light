import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import {
  Bill,
  LandlordPayout,
  Payment,
  PaymentAllocation,
  PaymentRefund,
  PayoutItem,
  PayoutRefundRecovery,
  type BillAttributes,
  type BillCreationAttributes,
  type BillStatus,
  type LandlordPayoutAttributes,
  type LandlordPayoutCreationAttributes,
  type PaymentAllocationAttributes,
  type PaymentAttributes,
  type PaymentCreationAttributes,
  type PaymentRefundAttributes,
  type PaymentRefundCreationAttributes,
  type PayoutItemAttributes,
  type PayoutItemCreationAttributes,
  type PayoutRefundRecoveryAttributes,
  type PayoutRefundRecoveryCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import * as repository from '../repositories/finance.repository';
import { appError } from '../utils/AppError';
import { generateBusinessCode } from '../utils/businessCode';
import { toVietnamDateOnly } from '../utils/dateTime';
import { normalizeIdempotencyKey } from '../utils/idempotency';
import { formatMoney, formatVnd, moneyEquals, toMoney } from '../utils/money';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { notify } from './notification.service';
import { serializePaymentRefund } from './financeView.service';
import type { RequestContext } from './session.service';
import type {
  CreatePaymentRefundInput,
  ListPaymentRefundsQuery,
  UpdatePaymentRefundStatusInput,
} from '../validators/finance.validator';

type BillInstance = ModelInstance<BillAttributes, BillCreationAttributes>;
type PaymentInstance = ModelInstance<PaymentAttributes, PaymentCreationAttributes>;
type PaymentRefundInstance = ModelInstance<
  PaymentRefundAttributes,
  PaymentRefundCreationAttributes
>;
type LandlordPayoutInstance = ModelInstance<
  LandlordPayoutAttributes,
  LandlordPayoutCreationAttributes
>;
type PayoutItemInstance = ModelInstance<
  PayoutItemAttributes,
  PayoutItemCreationAttributes
>;
type PayoutRefundRecoveryInstance = ModelInstance<
  PayoutRefundRecoveryAttributes,
  PayoutRefundRecoveryCreationAttributes
>;
type PaymentAllocationRow = Pick<PaymentAllocationAttributes, 'billId' | 'amount'>;

const ACTIVE_REFUND_STATUSES = ['pending', 'processing', 'success'] as const;

interface ActivePayoutContext {
  item: PayoutItemInstance;
  payout: LandlordPayoutInstance;
}

const loadAllocationRows = async (
  paymentId: number,
  transaction: Transaction,
): Promise<PaymentAllocationRow[]> =>
  (await PaymentAllocation.findAll({
    where: { paymentId },
    attributes: ['billId', 'amount'],
    order: [['billId', 'ASC']],
    transaction,
  })) as unknown as PaymentAllocationRow[];

const assertAllocationsMatchPayment = (
  allocations: PaymentAllocationRow[],
  paymentAmount: string,
): void => {
  if (allocations.length === 0) {
    throw appError('PAYMENT_REFUND_NOT_ELIGIBLE');
  }

  const total = allocations.reduce(
    (sum, allocation) => sum.plus(toMoney(allocation.amount)),
    toMoney(0),
  );

  if (
    !toMoney(paymentAmount).greaterThan(0) ||
    !moneyEquals(total, paymentAmount)
  ) {
    throw appError('PAYMENT_REFUND_NOT_ELIGIBLE');
  }
};

const lockBillsForAllocations = async (
  allocations: PaymentAllocationRow[],
  transaction: Transaction,
): Promise<Map<number, BillInstance>> => {
  const billIds = [...new Set(allocations.map((allocation) => allocation.billId))].sort(
    (left, right) => left - right,
  );

  if (billIds.length === 0) {
    throw appError('PAYMENT_REFUND_NOT_ELIGIBLE');
  }

  const bills = (await Bill.findAll({
    where: { id: { [Op.in]: billIds } },
    order: [['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  })) as unknown as BillInstance[];

  if (bills.length !== billIds.length) {
    throw appError('PAYMENT_REFUND_NOT_ELIGIBLE');
  }

  return new Map(bills.map((bill) => [bill.id, bill]));
};

/**
 * Khóa kỳ chi trả đang giữ payment (nếu có) theo thứ tự payout -> item.
 * Trả về null khi payment chưa/không còn nằm trong kỳ chi trả nào.
 */
const resolveActivePayoutForPayment = async (
  paymentId: number,
  transaction: Transaction,
): Promise<ActivePayoutContext | null> => {
  const snapshot = (await PayoutItem.findOne({
    where: { paymentId, releasedAt: { [Op.is]: null } },
    attributes: ['id', 'payoutId'],
    transaction,
  })) as PayoutItemInstance | null;

  if (snapshot === null) {
    return null;
  }

  const payout = (await LandlordPayout.findByPk(snapshot.payoutId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as LandlordPayoutInstance | null;

  if (payout === null) {
    return null;
  }

  const item = (await PayoutItem.findOne({
    where: { id: snapshot.id, releasedAt: { [Op.is]: null } },
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as PayoutItemInstance | null;

  if (item === null) {
    return null;
  }

  return { item, payout };
};

const replayRefund = async (
  existing: PaymentRefundInstance,
  requesterId: number,
  paymentId: number,
) => {
  if (existing.requestedBy !== requesterId || existing.paymentId !== paymentId) {
    throw appError('IDEMPOTENCY_KEY_REUSED');
  }

  return { refund: await getPaymentRefundDetail(existing.id), replayed: true };
};

export const getPaymentRefundDetail = async (refundId: number) => {
  const row = await repository.findPaymentRefundRow(refundId);

  if (row === null) {
    throw appError('PAYMENT_REFUND_NOT_FOUND');
  }

  return serializePaymentRefund(row);
};

export const listPaymentRefunds = async (query: ListPaymentRefundsQuery) => {
  const filter = {
    page: query.page,
    limit: query.limit,
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.paymentId === undefined ? {} : { paymentId: query.paymentId }),
    ...(query.landlordId === undefined ? {} : { landlordId: query.landlordId }),
  };
  const [rows, total] = await Promise.all([
    repository.listPaymentRefundRows(filter),
    repository.countPaymentRefundRows(filter),
  ]);

  return {
    items: rows.map(serializePaymentRefund),
    total,
  };
};

export const createPaymentRefund = async (
  adminId: number,
  input: CreatePaymentRefundInput,
  rawIdempotencyKey: string,
  context: RequestContext,
) => {
  const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
  const existing = (await PaymentRefund.findOne({
    where: { idempotencyKey },
  })) as PaymentRefundInstance | null;

  if (existing !== null) {
    return replayRefund(existing, adminId, input.paymentId);
  }

  try {
    const refundId = await withTransactionRetry(async (transaction) => {
      const payment = (await Payment.findByPk(input.paymentId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as PaymentInstance | null;

      if (payment === null) {
        throw appError('PAYMENT_NOT_FOUND');
      }

      if (
        payment.status !== 'success' ||
        payment.depositId !== null ||
        payment.method === 'deposit_offset'
      ) {
        throw appError('PAYMENT_REFUND_NOT_ELIGIBLE');
      }

      const allocations = await loadAllocationRows(payment.id, transaction);
      assertAllocationsMatchPayment(allocations, payment.amount);

      const activeRefund = (await PaymentRefund.findOne({
        where: {
          paymentId: payment.id,
          status: { [Op.in]: [...ACTIVE_REFUND_STATUSES] },
        },
        transaction,
      })) as PaymentRefundInstance | null;

      if (activeRefund !== null) {
        throw appError('PAYMENT_REFUND_ALREADY_EXISTS');
      }

      const activePayout = await resolveActivePayoutForPayment(
        payment.id,
        transaction,
      );

      if (activePayout !== null && activePayout.payout.status !== 'paid') {
        throw appError('PAYMENT_REFUND_PAYOUT_LOCKED');
      }

      const refund = (await PaymentRefund.create(
        {
          refundCode: generateBusinessCode('RFD'),
          paymentId: payment.id,
          amount: formatMoney(payment.amount),
          reason: input.reason,
          status: 'pending',
          idempotencyKey,
          requestedBy: adminId,
          processedBy: null,
          processedAt: null,
          completedAt: null,
          note: input.note ?? null,
        },
        { transaction },
      )) as unknown as PaymentRefundInstance;

      await notify(
        payment.payerId,
        'payment',
        'Yêu cầu hoàn tiền đã được tạo',
        `Yêu cầu hoàn tiền ${formatVnd(payment.amount)} cho giao dịch ${payment.paymentCode} đang chờ xử lý.`,
        'payment_refund',
        refund.id,
        ['in_app'],
        { transaction },
      );

      await recordActivity(
        {
          userId: adminId,
          actionType: 'payment_refund.create',
          entityType: 'payment_refund',
          entityId: refund.id,
          description: `Tạo yêu cầu hoàn tiền cho giao dịch ${payment.paymentCode}.`,
          newData: {
            refundCode: refund.refundCode,
            paymentId: payment.id,
            amount: formatMoney(refund.amount),
            status: refund.status,
            reason: refund.reason,
          },
          context,
        },
        { transaction },
      );

      return refund.id;
    });

    return { refund: await getPaymentRefundDetail(refundId), replayed: false };
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const replay = (await PaymentRefund.findOne({
        where: { idempotencyKey },
      })) as PaymentRefundInstance | null;

      if (replay !== null) {
        return replayRefund(replay, adminId, input.paymentId);
      }

      throw mapUniqueConstraintError(error);
    }

    throw error;
  }
};

export const updatePaymentRefundStatus = async (
  adminId: number,
  refundId: number,
  input: UpdatePaymentRefundStatusInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const refund = (await PaymentRefund.findByPk(refundId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as PaymentRefundInstance | null;

    if (refund === null) {
      throw appError('PAYMENT_REFUND_NOT_FOUND');
    }

    const currentStatus = refund.status;
    const allowed =
      (currentStatus === 'pending' &&
        (input.status === 'processing' || input.status === 'canceled')) ||
      (currentStatus === 'processing' &&
        (input.status === 'success' || input.status === 'failed'));

    if (!allowed) {
      throw appError('PAYMENT_REFUND_INVALID_STATE');
    }

    const now = new Date();
    const note = input.note ?? refund.note;
    let payment: PaymentInstance | null = null;
    let recoveryId: number | null = null;

    if (input.status === 'success') {
      const allocations = await loadAllocationRows(refund.paymentId, transaction);
      const billById = await lockBillsForAllocations(allocations, transaction);

      payment = (await Payment.findByPk(refund.paymentId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      })) as PaymentInstance | null;

      if (payment === null) {
        throw appError('PAYMENT_NOT_FOUND');
      }

      if (
        payment.status !== 'success' ||
        payment.depositId !== null ||
        payment.method === 'deposit_offset'
      ) {
        throw appError('PAYMENT_REFUND_INVALID_STATE');
      }

      assertAllocationsMatchPayment(allocations, payment.amount);

      const activePayout = await resolveActivePayoutForPayment(
        payment.id,
        transaction,
      );

      if (activePayout !== null && activePayout.payout.status !== 'paid') {
        throw appError('PAYMENT_REFUND_PAYOUT_LOCKED');
      }

      const today = toVietnamDateOnly(now);

      for (const allocation of allocations) {
        const bill = billById.get(allocation.billId);

        if (bill === undefined) {
          throw appError('PAYMENT_REFUND_NOT_ELIGIBLE');
        }

        const total = toMoney(bill.totalAmount);
        const paid = toMoney(bill.paidAmount).minus(toMoney(allocation.amount));

        if (paid.lessThan(0) || paid.greaterThan(total)) {
          throw appError('PAYMENT_REFUND_NOT_ELIGIBLE');
        }

        const nextStatus: BillStatus = paid.greaterThanOrEqualTo(total)
          ? 'paid'
          : String(bill.dueDate) < today
            ? 'overdue'
            : paid.greaterThan(0)
              ? 'partial'
              : 'unpaid';

        await bill.update(
          {
            paidAmount: paid.toFixed(2),
            status: nextStatus,
            paidAt: nextStatus === 'paid' ? bill.paidAt : null,
          },
          { transaction },
        );
      }

      await PaymentAllocation.destroy({
        where: { paymentId: payment.id },
        transaction,
      });

      const [paymentUpdated] = await Payment.update(
        { status: 'refunded' },
        {
          where: { id: payment.id, status: 'success' },
          transaction,
        },
      );

      if (paymentUpdated !== 1) {
        throw appError('PAYMENT_REFUND_INVALID_STATE');
      }

      if (activePayout !== null) {
        const recoveryAmount = toMoney(activePayout.item.netAmount);

        if (recoveryAmount.greaterThan(0)) {
          const recovery = (await PayoutRefundRecovery.create(
            {
              payoutItemId: activePayout.item.id,
              paymentId: payment.id,
              refundId: refund.id,
              landlordId: activePayout.payout.landlordId,
              amount: recoveryAmount.toFixed(2),
              recoveredAmount: '0.00',
              status: 'pending',
              processedBy: null,
              processedAt: null,
              note: null,
            },
            { transaction },
          )) as unknown as PayoutRefundRecoveryInstance;

          recoveryId = recovery.id;

          await notify(
            activePayout.payout.landlordId,
            'payment',
            'Phát sinh khoản cần thu hồi',
            `Hoàn tiền giao dịch ${payment.paymentCode} phát sinh khoản thu hồi ${formatVnd(recoveryAmount)} từ kỳ chi trả ${activePayout.payout.payoutCode}.`,
            'payout_refund_recovery',
            recovery.id,
            ['in_app'],
            { transaction },
          );
        }
      }

      const [refundUpdated] = await PaymentRefund.update(
        {
          status: 'success',
          processedBy: adminId,
          processedAt: now,
          completedAt: now,
          note,
        },
        { where: { id: refund.id, status: 'processing' }, transaction },
      );

      if (refundUpdated !== 1) {
        throw appError('PAYMENT_REFUND_INVALID_STATE');
      }

      await notify(
        payment.payerId,
        'payment',
        'Hoàn tiền thành công',
        `Đã hoàn ${formatVnd(refund.amount)} cho giao dịch ${payment.paymentCode}.`,
        'payment_refund',
        refund.id,
        ['in_app', 'push'],
        { transaction },
      );

      await recordActivity(
        {
          userId: adminId,
          actionType: 'payment_refund.success',
          entityType: 'payment_refund',
          entityId: refund.id,
          description: `Xác nhận hoàn tiền cho giao dịch ${payment.paymentCode}.`,
          oldData: { status: currentStatus },
          newData: {
            status: 'success',
            paymentId: payment.id,
            paymentStatus: 'refunded',
            billIds: allocations.map((allocation) => allocation.billId),
            allocations,
            recoveryId,
          },
          context,
        },
        { transaction },
      );

      return;
    }

    const [updated] = await PaymentRefund.update(
      {
        status: input.status,
        processedBy: adminId,
        processedAt: now,
        completedAt: input.status === 'processing' ? null : now,
        note,
      },
      { where: { id: refund.id, status: currentStatus }, transaction },
    );

    if (updated !== 1) {
      throw appError('PAYMENT_REFUND_INVALID_STATE');
    }

    const paymentSnapshot = (await Payment.findByPk(refund.paymentId, {
      attributes: ['id', 'payerId', 'paymentCode'],
      transaction,
    })) as PaymentInstance | null;

    if (paymentSnapshot !== null) {
      const title =
        input.status === 'processing'
          ? 'Yêu cầu hoàn tiền đang được xử lý'
          : input.status === 'failed'
            ? 'Hoàn tiền thất bại'
            : 'Yêu cầu hoàn tiền đã bị hủy';
      const message =
        input.status === 'processing'
          ? `Yêu cầu hoàn tiền ${formatVnd(refund.amount)} cho giao dịch ${paymentSnapshot.paymentCode} đang được xử lý.`
          : input.status === 'failed'
            ? `Yêu cầu hoàn tiền ${formatVnd(refund.amount)} cho giao dịch ${paymentSnapshot.paymentCode} không thành công.`
            : `Yêu cầu hoàn tiền ${formatVnd(refund.amount)} cho giao dịch ${paymentSnapshot.paymentCode} đã bị hủy.`;

      await notify(
        paymentSnapshot.payerId,
        'payment',
        title,
        message,
        'payment_refund',
        refund.id,
        ['in_app'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: adminId,
        actionType: `payment_refund.${input.status}`,
        entityType: 'payment_refund',
        entityId: refund.id,
        description: `Cập nhật yêu cầu hoàn tiền ${refund.refundCode} sang ${input.status}.`,
        oldData: { status: currentStatus },
        newData: { status: input.status, note },
        context,
      },
      { transaction },
    );
  });

  return getPaymentRefundDetail(refundId);
};
