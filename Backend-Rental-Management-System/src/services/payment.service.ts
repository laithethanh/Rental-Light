import { Op, Transaction, UniqueConstraintError } from 'sequelize';
import { env } from '../config/env';
import {
  Bill,
  Contract,
  Deposit,
  House,
  MediaAsset,
  Payment,
  PaymentAllocation,
  Room,
  type BillAttributes,
  type BillCreationAttributes,
  type ContractAttributes,
  type ContractCreationAttributes,
  type DepositAttributes,
  type DepositCreationAttributes,
  type HouseAttributes,
  type HouseCreationAttributes,
  type PaymentAttributes,
  type PaymentCreationAttributes,
  type PaymentStatus,
  type RoomAttributes,
  type RoomCreationAttributes,
} from '../models';
import * as repository from '../repositories/payment.repository';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';
import { generateBusinessCode } from '../utils/businessCode';
import { formatMoney, moneyEquals, toMoney } from '../utils/money';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { logger } from '../utils/logger';
import { buildMediaUrl } from './media/cloudinary.client';
import { attachMedia } from './media/mediaAttachment.service';
import { recordActivity } from './activityLog.service';
import { notify, notifyHouseMembers } from './notification.service';
import type { RequestContext } from './session.service';
import type {
  CreateCashPaymentInput,
  CreatePaymentInput,
  RejectPaymentInput,
} from '../validators/payment.validator';

type RoomInstance = ModelInstance<RoomAttributes, RoomCreationAttributes>;
type HouseInstance = ModelInstance<HouseAttributes, HouseCreationAttributes>;
type DepositInstance = ModelInstance<DepositAttributes, DepositCreationAttributes>;
type BillInstance = ModelInstance<BillAttributes, BillCreationAttributes>;
type ContractInstance = ModelInstance<ContractAttributes, ContractCreationAttributes>;
type PaymentInstance = ModelInstance<PaymentAttributes, PaymentCreationAttributes>;

const REMINDER_INTERVAL_MS = 5 * 60 * 1000;
const REMINDER_THRESHOLD_MS = 2 * 60 * 60 * 1000;
const REMINDER_BATCH_SIZE = 200;
const OPEN_BILL_STATUSES = ['unpaid', 'partial', 'overdue'] as const;

const encodeCursor = (createdAt: Date, id: number): string =>
  Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');

const decodeCursor = (cursor: string): repository.PaymentCursor => {
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  const separator = decoded.lastIndexOf('|');
  const rawDate = decoded.slice(0, separator);
  const id = Number(decoded.slice(separator + 1));

  if (
    separator <= 0 ||
    !Number.isInteger(id) ||
    id <= 0 ||
    Number.isNaN(Date.parse(rawDate))
  ) {
    throw appError('VALIDATION_ERROR', {
      message: 'Cursor không hợp lệ.',
      details: [{ path: 'cursor', message: 'Cursor không hợp lệ.' }],
    });
  }

  return { createdAt: new Date(rawDate), id };
};

const proofUrlOf = async (mediaId: number | null): Promise<string | null> => {
  if (mediaId === null || !env.cloudinary.configured) {
    return null;
  }

  const media = await MediaAsset.findByPk(mediaId);

  if (media === null) {
    return null;
  }

  return buildMediaUrl(media as unknown as Parameters<typeof buildMediaUrl>[0]);
};

const toView = async (row: repository.PaymentRow) => ({
  id: row.id,
  paymentCode: row.paymentCode,
  amount: formatMoney(row.amount),
  status: row.status,
  collectionMode: row.collectionMode,
  method: row.method,
  transferContent: row.transferContent,
  targetType: row.depositId !== null ? 'deposit' : 'bill',
  depositId: row.depositId,
  billId: row.billId,
  deposit:
    row.depositId === null
      ? null
      : { id: row.depositId, depositCode: row.depositCode },
  bill: row.billId === null ? null : { id: row.billId, billCode: row.billCode },
  room:
    row.roomNumber === null
      ? null
      : {
          roomNumber: row.roomNumber,
          houseId: row.houseId,
          house:
            row.houseId === null
              ? null
              : {
                  id: row.houseId,
                  name: row.houseName,
                  slug: row.houseSlug,
                  address: row.houseAddress,
                },
        },
  payer: { id: row.payerId, fullName: row.payerName, phone: row.payerPhone },
  landlordId: row.landlordId,
  receiverBankAccountId: row.receiverBankAccountId,
  proofImageMediaId: row.proofImageMediaId,
  proofImageUrl: await proofUrlOf(row.proofImageMediaId),
  confirmedBy: row.confirmedBy,
  confirmedAt: row.confirmedAt,
  rejectReason: row.rejectReason,
  paidAt: row.paidAt,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

const loadPaymentView = async (paymentId: number) => {
  const row = await repository.findPaymentRow(paymentId);

  if (row === null) {
    throw appError('PAYMENT_NOT_FOUND');
  }

  return toView(row);
};

const isIdempotencyKeyConflict = (error: UniqueConstraintError): boolean => {
  const sqlMessage =
    (error.parent as { sqlMessage?: string } | undefined)?.sqlMessage ?? '';
  const fields = Object.keys(error.fields ?? {});
  const fingerprint = `${fields.join(' ')} ${sqlMessage}`
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  return fingerprint.includes('uqpaymentidempotency') || fingerprint.includes('idempotencykey');
};

const sameTarget = (
  payment: PaymentInstance,
  input: CreatePaymentInput,
): boolean =>
  input.depositId !== undefined
    ? payment.depositId === input.depositId
    : payment.billId === input.billId;

const findReplay = async (
  actorId: number,
  input: CreatePaymentInput,
  idempotencyKey: string,
) => {
  const existing = (await Payment.findOne({
    where: { idempotencyKey },
  })) as PaymentInstance | null;

  if (existing === null) {
    return null;
  }

  if (existing.payerId !== actorId || !sameTarget(existing, input)) {
    throw appError('IDEMPOTENCY_KEY_REUSED');
  }

  return loadPaymentView(existing.id);
};

interface DepositTarget {
  kind: 'deposit';
  deposit: DepositInstance;
  room: RoomInstance;
  house: HouseInstance;
  payerId: number;
  landlordId: number;
  amount: string;
  transferContent: string;
}

interface BillTarget {
  kind: 'bill';
  bill: BillInstance;
  contract: ContractInstance;
  room: RoomInstance;
  house: HouseInstance;
  payerId: number;
  landlordId: number;
  amount: string;
  transferContent: string;
}

type Target = DepositTarget | BillTarget;

const roomAndHouseOf = async (
  roomId: number,
  transaction: Transaction,
): Promise<{ room: RoomInstance; house: HouseInstance }> => {
  const room = (await Room.findByPk(roomId, {
    attributes: ['id', 'roomNumber', 'houseId'],
    transaction,
  })) as RoomInstance | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  const house = (await House.findByPk(room.houseId, {
    attributes: ['id', 'name', 'landlordId', 'defaultBankAccountId', 'allowDirectPayment'],
    transaction,
  })) as HouseInstance | null;

  if (house === null) {
    throw appError('HOUSE_NOT_FOUND');
  }

  return { room, house };
};

const loadDepositTarget = async (
  depositId: number,
  transaction: Transaction,
): Promise<DepositTarget> => {
  const deposit = (await Deposit.findByPk(depositId, {
    transaction,
    lock: Transaction.LOCK.UPDATE,
  })) as DepositInstance | null;

  if (deposit === null) {
    throw appError('DEPOSIT_NOT_FOUND');
  }

  if (deposit.status === 'expired') {
    throw appError('DEPOSIT_EXPIRED');
  }

  if (deposit.status !== 'pending') {
    throw appError('DEPOSIT_INVALID_STATE');
  }

  if (deposit.expiredAt.getTime() <= Date.now()) {
    throw appError('DEPOSIT_EXPIRED');
  }

  const { room, house } = await roomAndHouseOf(deposit.roomId, transaction);

  return {
    kind: 'deposit',
    deposit,
    room,
    house,
    payerId: deposit.userId,
    landlordId: house.landlordId,
    amount: formatMoney(deposit.amount),
    transferContent: `COC ${deposit.depositCode}`,
  };
};

const loadBillTarget = async (
  billId: number,
  transaction: Transaction,
): Promise<BillTarget> => {
  const bill = (await Bill.findByPk(billId, {
    transaction,
    lock: Transaction.LOCK.UPDATE,
  })) as BillInstance | null;

  if (bill === null) {
    throw appError('BILL_NOT_FOUND');
  }

  if (!OPEN_BILL_STATUSES.includes(bill.status as (typeof OPEN_BILL_STATUSES)[number])) {
    throw appError('BILL_INVALID_STATE');
  }

  const contract = (await Contract.findByPk(bill.contractId, {
    attributes: ['id', 'roomId', 'tenantId', 'landlordId', 'status'],
    transaction,
  })) as ContractInstance | null;

  if (contract === null) {
    throw appError('CONTRACT_NOT_FOUND');
  }

  const { room, house } = await roomAndHouseOf(contract.roomId, transaction);
  const remaining = toMoney(bill.totalAmount).minus(toMoney(bill.paidAmount));

  return {
    kind: 'bill',
    bill,
    contract,
    room,
    house,
    payerId: contract.tenantId,
    landlordId: bill.landlordId,
    amount: remaining.toFixed(2),
    transferContent: `TT ${bill.billCode}`,
  };
};

const loadTarget = async (
  input: { depositId?: number; billId?: number },
  transaction: Transaction,
): Promise<Target> =>
  input.depositId !== undefined
    ? loadDepositTarget(input.depositId, transaction)
    : loadBillTarget(input.billId as number, transaction);

const assertModeAllowed = (target: Target, collectionMode: 'direct' | 'platform'): void => {
  if (collectionMode === 'platform') {
    throw appError('HOUSE_PLATFORM_PAYMENT_DISABLED');
  }

  if (!target.house.allowDirectPayment) {
    throw appError('PAYMENT_MODE_NOT_ALLOWED');
  }
};

const assertPaymentAmount = (target: Target, amount: string): void => {
  if (target.kind === 'deposit') {
    if (!moneyEquals(target.amount, amount)) {
      throw appError('DEPOSIT_AMOUNT_MISMATCH');
    }
    return;
  }

  if (toMoney(amount).greaterThan(toMoney(target.amount))) {
    throw appError('PAYMENT_EXCEEDS_BALANCE');
  }
};

const insertPayment = async (input: {
  target: Target;
  actorId: number;
  amount: string;
  method: PaymentAttributes['method'];
  collectionMode: 'direct' | 'platform';
  idempotencyKey: string;
  transferContent: string | null;
  status: PaymentStatus;
  transaction: Transaction;
}): Promise<PaymentInstance> => {
  const now = new Date();

  return (await Payment.create(
    {
      paymentCode: generateBusinessCode('PAY', now),
      billId: input.target.kind === 'bill' ? input.target.bill.id : null,
      depositId: input.target.kind === 'deposit' ? input.target.deposit.id : null,
      payerId: input.target.payerId,
      landlordId: input.target.landlordId,
      amount: formatMoney(input.amount),
      collectionMode: input.collectionMode,
      method: input.method,
      receiverBankAccountId: input.target.house.defaultBankAccountId ?? null,
      gatewayProvider: null,
      gatewayTxnId: null,
      transferContent: input.transferContent,
      proofImageMediaId: null,
      status: input.status,
      idempotencyKey: input.idempotencyKey,
      confirmedBy: input.status === 'success' ? input.actorId : null,
      confirmedAt: input.status === 'success' ? now : null,
      rejectReason: null,
      paidAt: input.status === 'success' ? now : null,
      gatewayPayload: null,
    },
    { transaction: input.transaction },
  )) as PaymentInstance;
};

const applyBillAllocation = async (
  payment: PaymentInstance,
  bill: BillInstance,
  transaction: Transaction,
  paidAt: Date,
): Promise<void> => {
  const amount = formatMoney(payment.amount);

  const existing = await PaymentAllocation.findOne({
    where: { paymentId: payment.id, billId: bill.id },
    transaction,
  });

  if (existing === null) {
    await PaymentAllocation.create(
      { paymentId: payment.id, billId: bill.id, amount },
      { transaction },
    );
  }

  const paid = toMoney(bill.paidAmount).plus(toMoney(amount));
  const isPaid = paid.greaterThanOrEqualTo(toMoney(bill.totalAmount));

  await bill.update(
    {
      paidAmount: paid.toFixed(2),
      status: isPaid ? 'paid' : 'partial',
      paidAt: isPaid ? paidAt : null,
    },
    { transaction },
  );
};

export const createPayment = async (
  actorId: number,
  input: CreatePaymentInput,
  rawIdempotencyKey: string,
  context: RequestContext,
) => {
  const idempotencyKey = rawIdempotencyKey.trim();

  if (idempotencyKey.length === 0) {
    throw appError('IDEMPOTENCY_KEY_REQUIRED');
  }

  if (idempotencyKey.length > 64) {
    throw appError('VALIDATION_ERROR', {
      details: [{ path: 'Idempotency-Key', message: 'Khóa tối đa 64 ký tự.' }],
    });
  }

  const replay = await findReplay(actorId, input, idempotencyKey);

  if (replay !== null) {
    return { payment: replay, replayed: true };
  }

  let paymentId: number | null = null;

  try {
    paymentId = await withTransactionRetry(async (transaction) => {
      const target = await loadTarget(input, transaction);

      if (target.payerId !== actorId) {
        throw appError('PAYMENT_PAYER_INVALID');
      }

      assertModeAllowed(target, input.collectionMode);

      if (input.method === 'cash') {
        throw appError('PAYMENT_METHOD_INVALID');
      }

      assertPaymentAmount(target, input.amount);

      if (input.proofImageMediaId === undefined) {
        throw appError('PAYMENT_PROOF_REQUIRED');
      }

      const payment = await insertPayment({
        target,
        actorId,
        amount: input.amount,
        method: input.method,
        collectionMode: input.collectionMode,
        idempotencyKey,
        transferContent: input.transferContent ?? target.transferContent,
        status: 'awaiting_confirmation',
        transaction,
      });

      await attachMedia({
        mediaId: input.proofImageMediaId,
        actorId,
        purpose: 'payment_proof',
        transaction,
        attach: async (media) => {
          await payment.update({ proofImageMediaId: media.id }, { transaction });
        },
      });

      await notifyHouseMembers(
        {
          houseId: target.house.id,
          type: 'payment',
          title: 'Có thanh toán chờ xác nhận',
          message:
            `Người thuê đã báo thanh toán ${formatMoney(input.amount)} cho ` +
            `${target.kind === 'deposit' ? 'cọc' : 'hóa đơn'} ` +
            `${target.transferContent}. Vui lòng kiểm tra và xác nhận.`,
          relatedType: 'payment',
          relatedId: payment.id,
        },
        { transaction },
      );

      await recordActivity(
        {
          userId: actorId,
          actionType: 'payment.create',
          entityType: 'payment',
          entityId: payment.id,
          description: `Báo thanh toán ${formatMoney(input.amount)}.`,
          newData: {
            paymentCode: payment.paymentCode,
            depositId: payment.depositId,
            billId: payment.billId,
            method: input.method,
            status: 'awaiting_confirmation',
          },
          context,
        },
        { transaction },
      );

      return payment.id;
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      if (isIdempotencyKeyConflict(error)) {
        const existing = (await Payment.findOne({
          where: { idempotencyKey },
        })) as PaymentInstance | null;

        if (existing !== null) {
          if (existing.payerId !== actorId || !sameTarget(existing, input)) {
            throw appError('IDEMPOTENCY_KEY_REUSED');
          }

          return { payment: await loadPaymentView(existing.id), replayed: true };
        }

        throw appError('IDEMPOTENCY_IN_PROGRESS');
      }

      throw mapUniqueConstraintError(error);
    }

    throw error;
  }

  return { payment: await loadPaymentView(paymentId), replayed: false };
};

export const listMyPayments = async (
  payerId: number,
  filter: { cursor?: string; status?: PaymentStatus; limit: number },
) => {
  const cursor = filter.cursor === undefined ? undefined : decodeCursor(filter.cursor);
  const rows = await repository.listPaymentsForPayer(payerId, {
    cursor,
    status: filter.status,
    limit: filter.limit + 1,
  });
  const hasMore = rows.length > filter.limit;
  const items = hasMore ? rows.slice(0, filter.limit) : rows;
  const last = items[items.length - 1];

  return {
    items: await Promise.all(items.map(toView)),
    nextCursor:
      hasMore && last !== undefined ? encodeCursor(last.createdAt, last.id) : null,
  };
};

export const listHousePayments = async (
  houseId: number,
  filter: { cursor?: string; status?: PaymentStatus; limit: number },
) => {
  const cursor = filter.cursor === undefined ? undefined : decodeCursor(filter.cursor);
  const rows = await repository.listPaymentsForHouse(houseId, {
    cursor,
    status: filter.status,
    limit: filter.limit + 1,
  });
  const hasMore = rows.length > filter.limit;
  const items = hasMore ? rows.slice(0, filter.limit) : rows;
  const last = items[items.length - 1];

  return {
    items: await Promise.all(items.map(toView)),
    nextCursor:
      hasMore && last !== undefined ? encodeCursor(last.createdAt, last.id) : null,
  };
};

export const getPaymentDetail = async (paymentId: number) => loadPaymentView(paymentId);

export const confirmPayment = async (
  actorId: number,
  paymentId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const payment = (await Payment.findByPk(paymentId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as PaymentInstance | null;

    if (payment === null) {
      throw appError('PAYMENT_NOT_FOUND');
    }

    if (payment.status === 'success') {
      return;
    }

    if (payment.status !== 'awaiting_confirmation') {
      throw appError('PAYMENT_INVALID_STATE');
    }

    const confirmedAt = new Date();
    const [updated] = await Payment.update(
      {
        status: 'success',
        confirmedBy: actorId,
        confirmedAt,
        paidAt: confirmedAt,
        rejectReason: null,
      },
      {
        where: { id: payment.id, status: 'awaiting_confirmation' },
        transaction,
      },
    );

    if (updated !== 1) {
      throw appError('PAYMENT_INVALID_STATE');
    }

    if (payment.depositId !== null) {
      const deposit = (await Deposit.findByPk(payment.depositId, {
        transaction,
        lock: Transaction.LOCK.UPDATE,
      })) as DepositInstance | null;

      if (deposit === null) {
        throw appError('DEPOSIT_NOT_FOUND');
      }

      // The hold already expired: never resurrect the room. The landlord should
      // reject this payment instead of confirming it.
      if (deposit.status === 'expired') {
        throw appError('DEPOSIT_EXPIRED');
      }

      if (deposit.status !== 'pending') {
        throw appError('DEPOSIT_INVALID_STATE');
      }

      // The expiry job runs periodically, so a hold can be past its deadline
      // while still marked 'pending'. Never resurrect the room in that window.
      if (deposit.expiredAt.getTime() <= confirmedAt.getTime()) {
        throw appError('DEPOSIT_EXPIRED');
      }

      await deposit.update({ status: 'held' }, { transaction });
    } else if (payment.billId !== null) {
      const bill = (await Bill.findByPk(payment.billId, {
        transaction,
        lock: Transaction.LOCK.UPDATE,
      })) as BillInstance | null;

      if (bill === null) {
        throw appError('BILL_NOT_FOUND');
      }

      if (!OPEN_BILL_STATUSES.includes(bill.status as (typeof OPEN_BILL_STATUSES)[number])) {
        throw appError('BILL_INVALID_STATE');
      }

      if (toMoney(payment.amount).greaterThan(
        toMoney(bill.totalAmount).minus(toMoney(bill.paidAmount)),
      )) {
        throw appError('PAYMENT_EXCEEDS_BALANCE');
      }

      await applyBillAllocation(payment, bill, transaction, confirmedAt);
    } else {
      throw appError('PAYMENT_TARGET_INVALID');
    }

    await notify(
      payment.payerId,
      'payment',
      'Thanh toán đã được xác nhận',
      `Thanh toán ${formatMoney(payment.amount)} đã được chủ trọ xác nhận.`,
      'payment',
      payment.id,
      ['in_app', 'push', 'sms'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'payment.confirm',
        entityType: 'payment',
        entityId: payment.id,
        description: `Xác nhận thanh toán ${formatMoney(payment.amount)}.`,
        oldData: { status: 'awaiting_confirmation' },
        newData: {
          status: 'success',
          depositId: payment.depositId,
          billId: payment.billId,
        },
        context,
      },
      { transaction },
    );
  });

  return loadPaymentView(paymentId);
};

export const rejectPayment = async (
  actorId: number,
  paymentId: number,
  input: RejectPaymentInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const payment = (await Payment.findByPk(paymentId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as PaymentInstance | null;

    if (payment === null) {
      throw appError('PAYMENT_NOT_FOUND');
    }

    if (payment.status !== 'awaiting_confirmation') {
      throw appError('PAYMENT_INVALID_STATE');
    }

    await payment.update(
      {
        status: 'failed',
        confirmedBy: actorId,
        confirmedAt: new Date(),
        rejectReason: input.rejectReason,
      },
      { transaction },
    );

    await notify(
      payment.payerId,
      'payment',
      'Thanh toán bị từ chối',
      `Thanh toán ${formatMoney(payment.amount)} đã bị từ chối. Lý do: ${input.rejectReason}`,
      'payment',
      payment.id,
      ['in_app', 'push', 'sms'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'payment.reject',
        entityType: 'payment',
        entityId: payment.id,
        description: `Từ chối thanh toán ${formatMoney(payment.amount)}.`,
        oldData: { status: 'awaiting_confirmation' },
        newData: { status: 'failed', rejectReason: input.rejectReason },
        context,
      },
      { transaction },
    );
  });

  return loadPaymentView(paymentId);
};

export const cancelPayment = async (
  actorId: number,
  paymentId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const payment = (await Payment.findByPk(paymentId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as PaymentInstance | null;

    if (payment === null) {
      throw appError('PAYMENT_NOT_FOUND');
    }

    if (payment.payerId !== actorId) {
      throw appError('PAYMENT_PAYER_INVALID');
    }

    if (!['pending', 'awaiting_confirmation'].includes(payment.status)) {
      throw appError('PAYMENT_INVALID_STATE');
    }

    await payment.update({ status: 'canceled' }, { transaction });

    const row = await repository.findPaymentRow(payment.id);
    const houseId = row?.houseId ?? null;

    if (houseId !== null) {
      await notifyHouseMembers(
        {
          houseId,
          type: 'payment',
          title: 'Người thuê đã hủy báo thanh toán',
          message: `Người thuê đã hủy báo thanh toán ${formatMoney(payment.amount)}.`,
          relatedType: 'payment',
          relatedId: payment.id,
        },
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'payment.cancel',
        entityType: 'payment',
        entityId: payment.id,
        description: `Hủy báo thanh toán ${formatMoney(payment.amount)}.`,
        newData: { status: 'canceled' },
        context,
      },
      { transaction },
    );
  });

  return loadPaymentView(paymentId);
};

export const createCashPayment = async (
  actorId: number,
  houseId: number,
  input: CreateCashPaymentInput,
  context: RequestContext,
) => {
  const paymentId = await withTransactionRetry(async (transaction) => {
    const target = await loadTarget(input, transaction);

    if (target.house.id !== houseId) {
      throw appError(target.kind === 'deposit' ? 'DEPOSIT_NOT_FOUND' : 'BILL_NOT_FOUND');
    }

    assertModeAllowed(target, 'direct');
    assertPaymentAmount(target, target.amount);

    if (toMoney(target.amount).lessThanOrEqualTo(0)) {
      throw appError('PAYMENT_AMOUNT_INVALID');
    }

    let payment: PaymentInstance;

    try {
      payment = await insertPayment({
        target,
        actorId,
        amount: target.amount,
        method: 'cash',
        collectionMode: 'direct',
        idempotencyKey: generateBusinessCode('PAY', new Date()),
        transferContent: target.transferContent,
        status: 'success',
        transaction,
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw mapUniqueConstraintError(error);
      }
      throw error;
    }

    if (target.kind === 'deposit') {
      await target.deposit.update({ status: 'held' }, { transaction });
    } else {
      await applyBillAllocation(payment, target.bill, transaction, new Date());
    }

    await notify(
      target.payerId,
      'payment',
      'Đã nhận thanh toán tiền mặt',
      `Chủ trọ đã ghi nhận thanh toán tiền mặt ${formatMoney(target.amount)}.`,
      'payment',
      payment.id,
      ['in_app', 'push'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'payment.cash',
        entityType: 'payment',
        entityId: payment.id,
        description: `Ghi nhận thanh toán tiền mặt ${formatMoney(target.amount)}.`,
        newData: {
          paymentCode: payment.paymentCode,
          depositId: payment.depositId,
          billId: payment.billId,
          status: 'success',
        },
        context,
      },
      { transaction },
    );

    return payment.id;
  });

  return loadPaymentView(paymentId);
};

export const remindStalePayments = async (now = new Date()): Promise<number> => {
  const threshold = new Date(now.getTime() - REMINDER_THRESHOLD_MS);
  const stale = (await Payment.findAll({
    where: {
      status: 'awaiting_confirmation',
      createdAt: { [Op.lt]: threshold },
    },
    attributes: ['id'],
    order: [['id', 'ASC']],
    limit: REMINDER_BATCH_SIZE,
  })) as unknown as { id: number }[];

  let reminded = 0;

  for (const row of stale) {
    try {
      const created = await withTransactionRetry(async (transaction) => {
        const payment = (await Payment.findByPk(row.id, {
          attributes: ['id', 'amount', 'payerId', 'depositId', 'billId'],
          transaction,
        })) as PaymentInstance | null;

        if (payment === null) {
          return 0;
        }

        const detail = await repository.findPaymentRow(payment.id);

        if (detail === null || detail.houseId === null) {
          return 0;
        }

        return notifyHouseMembers(
          {
            houseId: detail.houseId,
            type: 'payment',
            title: 'Thanh toán chưa được xác nhận',
            message:
              `Khoản thanh toán ${formatMoney(payment.amount)} đã chờ xác nhận ` +
              'hơn 2 giờ. Vui lòng kiểm tra và xử lý.',
            relatedType: 'payment',
            relatedId: payment.id,
          },
          { transaction, dedupePerDay: true },
        );
      });

      if (created > 0) {
        reminded += 1;
      }
    } catch {
      logger.error('payment_reminder_failed', {
        operation: 'payment_reminder',
        reason: 'item_error',
      });
    }
  }

  return reminded;
};

let reminderTimer: NodeJS.Timeout | undefined;

const runReminderJob = (): void => {
  void remindStalePayments().catch(() => {
    logger.error('payment_reminder_failed', {
      operation: 'payment_reminder',
      reason: 'job_error',
    });
  });
};

export const startPaymentReminderJob = (): void => {
  if (reminderTimer !== undefined) {
    return;
  }

  reminderTimer = setInterval(runReminderJob, REMINDER_INTERVAL_MS);
  reminderTimer.unref();
};

export const stopPaymentReminderJob = (): void => {
  if (reminderTimer !== undefined) {
    clearInterval(reminderTimer);
    reminderTimer = undefined;
  }
};
