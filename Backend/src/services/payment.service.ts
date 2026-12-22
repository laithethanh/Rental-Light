import { Op, Transaction, UniqueConstraintError } from 'sequelize';
import { env } from '../config/env';
import {
  AppSetting,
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
import { getVietnamTimeParts } from '../utils/dateTime';
import { formatMoney, formatVnd, moneyEquals, toMoney } from '../utils/money';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { withTransactionRetry } from '../utils/transaction';
import { logger } from '../utils/logger';
import { buildMediaUrl } from './media/cloudinary.client';
import { attachMedia } from './media/mediaAttachment.service';
import { recordActivity } from './activityLog.service';
import { notify, notifyHouseMembers } from './notification.service';
import type { RequestContext } from './session.service';
import type {
  BillPaymentsQuery,
  CashBillPaymentInput,
  CreateCashPaymentInput,
  CreatePaymentInput,
  ReceivablesQuery,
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
const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_BILL_STATUSES = ['unpaid', 'partial', 'overdue'] as const;

const pad = (value: number): string => String(value).padStart(2, '0');

const dateOnlyInVietnam = (value: Date | string): string => {
  const date = value instanceof Date ? value : new Date(value);
  const parts = getVietnamTimeParts(date);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
};

const todayInVietnam = (): string => dateOnlyInVietnam(new Date());

const addDaysToDateOnly = (value: string, days: number): string =>
  new Date(Date.parse(`${value}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

const daysBetween = (from: string, to: string): number =>
  Math.floor(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );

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

const toAllocationView = (allocation: repository.PaymentAllocationRow) => ({
  id: allocation.id,
  paymentId: allocation.paymentId,
  billId: allocation.billId,
  billCode: allocation.billCode,
  billStatus: allocation.billStatus,
  periodStart: dateOnlyInVietnam(allocation.periodStart),
  periodEnd: dateOnlyInVietnam(allocation.periodEnd),
  dueDate: dateOnlyInVietnam(allocation.dueDate),
  amount: formatMoney(allocation.amount),
  billTotalAmount: formatMoney(allocation.totalAmount),
  billPaidAmount: formatMoney(allocation.paidAmount),
});

const legacyAllocationOf = (
  row: repository.PaymentRow,
): repository.PaymentAllocationRow[] => {
  if (
    row.billId === null ||
    row.billCode === null ||
    row.legacyBillStatus === null ||
    row.legacyPeriodStart === null ||
    row.legacyPeriodEnd === null ||
    row.legacyDueDate === null ||
    row.legacyTotalAmount === null ||
    row.legacyPaidAmount === null
  ) {
    return [];
  }

  return [
    {
      id: null,
      paymentId: row.id,
      billId: row.billId,
      amount: row.amount,
      createdAt: row.createdAt,
      billCode: row.billCode,
      billStatus: row.legacyBillStatus,
      periodStart: row.legacyPeriodStart,
      periodEnd: row.legacyPeriodEnd,
      dueDate: row.legacyDueDate,
      totalAmount: row.legacyTotalAmount,
      paidAmount: row.legacyPaidAmount,
    },
  ];
};

const toView = (
  row: repository.PaymentRow,
  allocations: repository.PaymentAllocationRow[],
  proofImageUrl: string | null,
) => {
  const allocationViews = allocations.map(toAllocationView);
  const primaryBillId = row.billId ?? allocationViews[0]?.billId ?? null;
  const primaryBillCode =
    row.billId !== null ? row.billCode : (allocationViews[0]?.billCode ?? null);

  return {
    id: row.id,
    paymentCode: row.paymentCode,
    amount: formatMoney(row.amount),
    status: row.status,
    method: row.method,
    transferContent: row.transferContent,
    targetType: row.depositId !== null ? 'deposit' : 'bill',
    depositId: row.depositId,
    billId: primaryBillId,
    deposit:
      row.depositId === null
        ? null
        : { id: row.depositId, depositCode: row.depositCode },
    bill:
      primaryBillId === null
        ? null
        : { id: primaryBillId, billCode: primaryBillCode },
    allocations: allocationViews,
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
    proofImageUrl,
    confirmedBy: row.confirmedBy,
    confirmedAt: row.confirmedAt,
    rejectReason: row.rejectReason,
    paidAt: row.paidAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
};

const proofUrlsForRows = async (
  rows: repository.PaymentRow[],
): Promise<Map<number, string>> => {
  const mediaIds = [
    ...new Set(
      rows
        .map((row) => row.proofImageMediaId)
        .filter((id): id is number => id !== null),
    ),
  ];

  if (!env.cloudinary.configured || mediaIds.length === 0) {
    return new Map();
  }

  const mediaRows = (await MediaAsset.findAll({
    where: { id: { [Op.in]: mediaIds } },
  })) as unknown as (Parameters<typeof buildMediaUrl>[0] & { id: number })[];

  return new Map(
    mediaRows.map((media) => [media.id, buildMediaUrl(media)]),
  );
};

const allocationsForRow = (
  row: repository.PaymentRow,
  grouped: Map<number, repository.PaymentAllocationRow[]>,
): repository.PaymentAllocationRow[] => {
  const allocations = grouped.get(row.id);

  return allocations !== undefined && allocations.length > 0
    ? allocations
    : legacyAllocationOf(row);
};

const toViews = async (rows: repository.PaymentRow[]) => {
  const [allocationRows, proofUrls] = await Promise.all([
    repository.listAllocationsForPayments(rows.map((row) => row.id)),
    proofUrlsForRows(rows),
  ]);

  const grouped = new Map<number, repository.PaymentAllocationRow[]>();

  for (const allocation of allocationRows) {
    const list = grouped.get(allocation.paymentId);

    if (list === undefined) {
      grouped.set(allocation.paymentId, [allocation]);
    } else {
      list.push(allocation);
    }
  }

  return rows.map((row) =>
    toView(
      row,
      allocationsForRow(row, grouped),
      proofUrls.get(row.proofImageMediaId ?? -1) ?? null,
    ),
  );
};

const loadPaymentViewWithRow = async (paymentId: number) => {
  const row = await repository.findPaymentRow(paymentId);

  if (row === null) {
    throw appError('PAYMENT_NOT_FOUND');
  }

  const allocations = await repository.listAllocationsForPayment(row.id);

  return {
    row,
    view: toView(
      row,
      allocations.length > 0 ? allocations : legacyAllocationOf(row),
      await proofUrlOf(row.proofImageMediaId),
    ),
  };
};

const loadPaymentView = async (paymentId: number) =>
  (await loadPaymentViewWithRow(paymentId)).view;

export const getAdminPaymentDetail = async (paymentId: number) => {
  const { row, view } = await loadPaymentViewWithRow(paymentId);

  return {
    ...view,
    landlord: {
      id: row.landlordId,
      fullName: row.landlordName,
      phone: row.landlordPhone,
    },
  };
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

interface AllocationInput {
  billId: number;
  amount: string;
}

type NormalizedPaymentTarget =
  | { kind: 'deposit'; depositId: number }
  | { kind: 'bill'; allocations: AllocationInput[] };

const normalizePaymentTarget = (
  input: CreatePaymentInput,
): NormalizedPaymentTarget => {
  if (input.depositId !== undefined) {
    return { kind: 'deposit', depositId: input.depositId };
  }

  const allocations =
    input.allocations !== undefined
      ? input.allocations
      : [{ billId: input.billId as number, amount: input.amount }];

  return {
    kind: 'bill',
    allocations: allocations
      .map((allocation) => ({
        billId: allocation.billId,
        amount: formatMoney(allocation.amount),
      }))
      .sort((left, right) => left.billId - right.billId),
  };
};

const sameTarget = async (
  payment: PaymentInstance,
  target: NormalizedPaymentTarget,
): Promise<boolean> => {
  if (target.kind === 'deposit') {
    return payment.depositId === target.depositId && payment.billId === null;
  }

  if (payment.depositId !== null) {
    return false;
  }

  if (payment.billId !== null) {
    return (
      target.allocations.length === 1 &&
      target.allocations[0]?.billId === payment.billId &&
      moneyEquals(target.allocations[0]?.amount ?? '0', payment.amount)
    );
  }

  const existing = await repository.listAllocationsForPayment(payment.id);

  return (
    existing.length === target.allocations.length &&
    target.allocations.every(
      (allocation, index) =>
        existing[index]?.billId === allocation.billId &&
        moneyEquals(existing[index]?.amount ?? '0', allocation.amount),
    )
  );
};

const normalizeIdempotencyKey = (rawIdempotencyKey: string): string => {
  const idempotencyKey = rawIdempotencyKey.trim();

  if (idempotencyKey.length === 0) {
    throw appError('IDEMPOTENCY_KEY_REQUIRED');
  }

  if (idempotencyKey.length > 64) {
    throw appError('VALIDATION_ERROR', {
      details: [{ path: 'Idempotency-Key', message: 'Khóa tối đa 64 ký tự.' }],
    });
  }

  return idempotencyKey;
};

const findReplay = async (
  actorId: number,
  target: NormalizedPaymentTarget,
  idempotencyKey: string,
) => {
  const existing = (await Payment.findOne({
    where: { idempotencyKey },
  })) as PaymentInstance | null;

  if (existing === null) {
    return null;
  }

  const actorOwnsPayment =
    existing.payerId === actorId || existing.confirmedBy === actorId;

  if (!actorOwnsPayment || !(await sameTarget(existing, target))) {
    throw appError('IDEMPOTENCY_KEY_REUSED');
  }

  return loadPaymentView(existing.id);
};

const sameCashTarget = async (
  payment: PaymentInstance,
  input: CreateCashPaymentInput,
): Promise<boolean> => {
  if (input.depositId !== undefined) {
    return payment.depositId === input.depositId && payment.billId === null;
  }

  if (payment.depositId !== null) {
    return false;
  }

  if (payment.billId !== null) {
    return payment.billId === input.billId;
  }

  const allocations = await repository.listAllocationsForPayment(payment.id);

  return (
    allocations.length === 1 && allocations[0]?.billId === input.billId
  );
};

const findCashReplay = async (
  actorId: number,
  input: CreateCashPaymentInput,
  idempotencyKey: string,
) => {
  const existing = (await Payment.findOne({
    where: { idempotencyKey },
  })) as PaymentInstance | null;

  if (existing === null) {
    return null;
  }

  const actorOwnsPayment =
    existing.payerId === actorId || existing.confirmedBy === actorId;

  if (!actorOwnsPayment || !(await sameCashTarget(existing, input))) {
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

interface BillAllocationTarget {
  kind: 'bill';
  allocations: { bill: BillInstance; amount: string }[];
  room: RoomInstance;
  house: HouseInstance;
  payerId: number;
  landlordId: number;
  amount: string;
  transferContent: string;
}

type Target = DepositTarget | BillAllocationTarget;

const isOpenBillStatus = (status: string): boolean =>
  OPEN_BILL_STATUSES.includes(status as (typeof OPEN_BILL_STATUSES)[number]);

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
    attributes: [
      'id',
      'name',
      'landlordId',
      'defaultBankAccountId',
      'allowDirectPayment',
    ],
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

const loadBillAllocationTarget = async (
  allocations: AllocationInput[],
  transaction: Transaction,
  options: { validateBalance: boolean },
): Promise<BillAllocationTarget> => {
  if (allocations.length === 0) {
    throw appError('PAYMENT_TARGET_INVALID');
  }

  const requestedAmounts = new Map<number, string>();

  for (const allocation of allocations) {
    if (requestedAmounts.has(allocation.billId)) {
      throw appError('ALLOCATION_DUPLICATE');
    }

    requestedAmounts.set(allocation.billId, formatMoney(allocation.amount));
  }

  const billIds = [...requestedAmounts.keys()];
  const bills = (await Bill.findAll({
    where: { id: { [Op.in]: billIds } },
    order: [['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  })) as unknown as BillInstance[];

  if (bills.length !== billIds.length) {
    throw appError('BILL_NOT_FOUND');
  }

  const contractIds = [...new Set(bills.map((bill) => bill.contractId))];

  if (contractIds.length !== 1) {
    throw appError('PAYMENT_TARGET_INVALID');
  }

  const contracts = (await Contract.findAll({
    where: { id: { [Op.in]: contractIds } },
    attributes: ['id', 'roomId', 'tenantId', 'landlordId', 'status'],
    transaction,
  })) as unknown as ContractInstance[];
  const contractById = new Map(contracts.map((contract) => [contract.id, contract]));
  const ownerCache = new Map<
    number,
    { room: RoomInstance; house: HouseInstance }
  >();

  let house: HouseInstance | undefined;
  let room: RoomInstance | undefined;
  let payerId: number | undefined;
  let landlordId: number | undefined;
  let total = toMoney('0');
  const resolved: { bill: BillInstance; amount: string }[] = [];
  const billCodes: string[] = [];

  for (const billId of [...requestedAmounts.keys()].sort((left, right) => left - right)) {
    const amount = requestedAmounts.get(billId) as string;
    const bill = bills.find((candidate) => candidate.id === billId);

    if (bill === undefined) {
      throw appError('BILL_NOT_FOUND');
    }

    if (bill.status === 'canceled') {
      throw appError('BILL_CANCELED');
    }

    if (bill.status === 'paid') {
      throw appError('BILL_ALREADY_PAID');
    }

    if (!isOpenBillStatus(bill.status)) {
      throw appError('BILL_INVALID_STATE');
    }

    const contract = contractById.get(bill.contractId);

    if (contract === undefined) {
      throw appError('CONTRACT_NOT_FOUND');
    }

    if (toMoney(amount).lessThanOrEqualTo(0)) {
      throw appError('ALLOCATION_AMOUNT_INVALID');
    }

    if (options.validateBalance) {
      const remaining = toMoney(bill.totalAmount).minus(toMoney(bill.paidAmount));

      if (toMoney(amount).greaterThan(remaining)) {
        throw appError('PAYMENT_EXCEEDS_BALANCE');
      }
    }

    const cachedOwner = ownerCache.get(contract.roomId);
    const resolvedOwner =
      cachedOwner ?? (await roomAndHouseOf(contract.roomId, transaction));

    if (cachedOwner === undefined) {
      ownerCache.set(contract.roomId, resolvedOwner);
    }

    if (payerId === undefined) {
      payerId = contract.tenantId;
    } else if (payerId !== contract.tenantId) {
      throw appError('PAYMENT_TARGET_INVALID');
    }

    if (landlordId === undefined) {
      landlordId = bill.landlordId;
    } else if (landlordId !== bill.landlordId) {
      throw appError('PAYMENT_TARGET_INVALID');
    }

    if (house === undefined || room === undefined) {
      house = resolvedOwner.house;
      room = resolvedOwner.room;
    } else if (house.id !== resolvedOwner.house.id) {
      throw appError('PAYMENT_TARGET_INVALID');
    }

    resolved.push({ bill, amount });
    billCodes.push(bill.billCode);
    total = total.plus(toMoney(amount));
  }

  if (
    house === undefined ||
    room === undefined ||
    payerId === undefined ||
    landlordId === undefined
  ) {
    throw appError('PAYMENT_TARGET_INVALID');
  }

  const sortedCodes = [...billCodes].sort();
  const transferContent =
    sortedCodes.length === 1
      ? `TT ${sortedCodes[0]}`
      : `TT ${sortedCodes[0]} +${sortedCodes.length - 1}`;

  return {
    kind: 'bill',
    allocations: resolved,
    room,
    house,
    payerId,
    landlordId,
    amount: total.toFixed(2),
    transferContent,
  };
};

const loadTarget = async (
  target: NormalizedPaymentTarget,
  transaction: Transaction,
  options: { validateBalance: boolean },
): Promise<Target> =>
  target.kind === 'deposit'
    ? loadDepositTarget(target.depositId, transaction)
    : loadBillAllocationTarget(target.allocations, transaction, options);

const assertDirectAllowed = (target: Target): void => {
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

  if (!moneyEquals(target.amount, amount)) {
    throw appError('PAYMENT_ALLOCATION_INVALID');
  }
};

const insertPayment = async (input: {
  target: Target;
  actorId: number;
  amount: string;
  method: PaymentAttributes['method'];
  idempotencyKey: string;
  transferContent: string | null;
  status: PaymentStatus;
  transaction: Transaction;
}): Promise<PaymentInstance> => {
  const now = new Date();

  return (await Payment.create(
    {
      paymentCode: generateBusinessCode('PAY', now),
      billId: null,
      depositId: input.target.kind === 'deposit' ? input.target.deposit.id : null,
      payerId: input.target.payerId,
      landlordId: input.target.landlordId,
      amount: formatMoney(input.amount),
      method: input.method,
      receiverBankAccountId: input.target.house.defaultBankAccountId ?? null,
      transferContent: input.transferContent,
      proofImageMediaId: null,
      status: input.status,
      idempotencyKey: input.idempotencyKey,
      confirmedBy: input.status === 'success' ? input.actorId : null,
      confirmedAt: input.status === 'success' ? now : null,
      rejectReason: null,
      paidAt: input.status === 'success' ? now : null,
    },
    { transaction: input.transaction },
  )) as PaymentInstance;
};

const markPaymentSuccess = async (
  paymentId: number,
  actorId: number,
  paidAt: Date,
  transaction: Transaction,
): Promise<void> => {
  const [affected] = await Payment.update(
    {
      status: 'success',
      confirmedBy: actorId,
      confirmedAt: paidAt,
      paidAt,
      rejectReason: null,
    },
    {
      where: { id: paymentId, status: 'pending' },
      transaction,
    },
  );

  if (affected !== 1) {
    throw appError('PAYMENT_INVALID_STATE');
  }
};

const createAllocations = async (
  paymentId: number,
  allocations: { bill: BillInstance; amount: string }[],
  transaction: Transaction,
): Promise<void> => {
  for (const allocation of allocations) {
    await PaymentAllocation.create(
      {
        paymentId,
        billId: allocation.bill.id,
        amount: formatMoney(allocation.amount),
      },
      { transaction },
    );
  }
};

const loadPaymentAllocations = async (
  payment: PaymentInstance,
  transaction: Transaction,
): Promise<AllocationInput[]> => {
  const rows = (await PaymentAllocation.findAll({
    where: { paymentId: payment.id },
    attributes: ['billId', 'amount'],
    order: [['billId', 'ASC']],
    transaction,
  })) as unknown as { billId: number; amount: string }[];

  if (rows.length > 0) {
    return rows.map((row) => ({
      billId: row.billId,
      amount: formatMoney(row.amount),
    }));
  }

  if (payment.billId !== null) {
    return [{ billId: payment.billId, amount: formatMoney(payment.amount) }];
  }

  throw appError('PAYMENT_TARGET_INVALID');
};

const lockBillRowsForConfirmation = async (
  allocations: AllocationInput[],
  transaction: Transaction,
): Promise<void> => {
  const billIds = [...new Set(allocations.map((allocation) => allocation.billId))].sort(
    (left, right) => left - right,
  );

  if (billIds.length === 0) {
    return;
  }

  await Bill.findAll({
    where: { id: { [Op.in]: billIds } },
    attributes: ['id'],
    order: [['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
};

export const applySuccessfulPayment = async (
  payment: PaymentInstance,
  allocations: AllocationInput[],
  transaction: Transaction,
  paidAt: Date,
): Promise<void> => {
  if (payment.status === 'success') {
    return;
  }

  if (payment.status !== 'pending' && payment.status !== 'awaiting_confirmation') {
    throw appError('PAYMENT_INVALID_STATE');
  }

  if (allocations.length === 0) {
    throw appError('PAYMENT_TARGET_INVALID');
  }

  const requested = new Map<number, string>();

  for (const allocation of allocations) {
    if (requested.has(allocation.billId)) {
      throw appError('ALLOCATION_DUPLICATE');
    }

    requested.set(allocation.billId, formatMoney(allocation.amount));
  }

  const billIds = [...requested.keys()].sort((left, right) => left - right);
  const bills = (await Bill.findAll({
    where: { id: { [Op.in]: billIds } },
    order: [['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  })) as unknown as BillInstance[];

  if (bills.length !== billIds.length) {
    throw appError('BILL_NOT_FOUND');
  }

  const billById = new Map(bills.map((bill) => [bill.id, bill]));

  const current = (await Payment.findByPk(payment.id, {
    attributes: ['id', 'status'],
    lock: transaction.LOCK.UPDATE,
    transaction,
  })) as PaymentInstance | null;

  if (current === null) {
    throw appError('PAYMENT_NOT_FOUND');
  }

  if (current.status === 'success') {
    return;
  }

  if (current.status !== 'pending' && current.status !== 'awaiting_confirmation') {
    throw appError('PAYMENT_INVALID_STATE');
  }

  let total = toMoney('0');

  for (const billId of billIds) {
    const amount = requested.get(billId) as string;
    const bill = billById.get(billId) as BillInstance;

    if (bill.status === 'canceled') {
      throw appError('BILL_CANCELED');
    }

    if (bill.status === 'paid') {
      throw appError('BILL_ALREADY_PAID');
    }

    if (!isOpenBillStatus(bill.status)) {
      throw appError('BILL_INVALID_STATE');
    }

    const remaining = toMoney(bill.totalAmount).minus(toMoney(bill.paidAmount));

    if (toMoney(amount).greaterThan(remaining)) {
      throw appError('PAYMENT_EXCEEDS_BALANCE');
    }

    total = total.plus(toMoney(amount));
  }

  if (!moneyEquals(total, payment.amount)) {
    throw appError('PAYMENT_ALLOCATION_INVALID');
  }

  const existingRows = (await PaymentAllocation.findAll({
    where: { paymentId: payment.id, billId: { [Op.in]: billIds } },
    attributes: ['billId', 'amount'],
    transaction,
  })) as unknown as { billId: number; amount: string }[];
  const existingByBill = new Map(
    existingRows.map((row) => [row.billId, row.amount]),
  );

  for (const billId of billIds) {
    const amount = requested.get(billId) as string;
    const bill = billById.get(billId) as BillInstance;
    const existingAmount = existingByBill.get(billId);

    if (existingAmount === undefined) {
      await PaymentAllocation.create(
        { paymentId: payment.id, billId, amount: formatMoney(amount) },
        { transaction },
      );
    } else if (!moneyEquals(existingAmount, amount)) {
      throw appError('PAYMENT_ALLOCATION_INVALID');
    }

    const paid = toMoney(bill.paidAmount).plus(toMoney(amount));
    const isPaid = paid.greaterThanOrEqualTo(toMoney(bill.totalAmount));
    const nextStatus = isPaid ? 'paid' : 'partial';

    await bill.update(
      {
        paidAmount: paid.toFixed(2),
        status: nextStatus,
        paidAt: isPaid ? (bill.paidAt ?? paidAt) : bill.paidAt,
      },
      { transaction },
    );
  }
};

export const createPayment = async (
  actorId: number,
  input: CreatePaymentInput,
  rawIdempotencyKey: string,
  context: RequestContext,
) => {
  const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
  const normalized = normalizePaymentTarget(input);
  const replay = await findReplay(actorId, normalized, idempotencyKey);

  if (replay !== null) {
    return { payment: replay, replayed: true };
  }

  let paymentId: number | null = null;

  try {
    paymentId = await withTransactionRetry(async (transaction) => {
      const target = await loadTarget(normalized, transaction, {
        validateBalance: true,
      });

      if (target.payerId !== actorId) {
        throw appError('PAYMENT_PAYER_INVALID');
      }

      assertDirectAllowed(target);

      if (input.method === 'cash' || input.method === 'deposit_offset') {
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
        idempotencyKey,
        transferContent: input.transferContent ?? target.transferContent,
        status: 'awaiting_confirmation',
        transaction,
      });

      if (target.kind === 'bill') {
        await createAllocations(payment.id, target.allocations, transaction);
      }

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
            `Người thuê đã báo thanh toán ${formatVnd(input.amount)} cho ` +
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
          description: `Báo thanh toán ${formatVnd(input.amount)}.`,
          newData: {
            paymentCode: payment.paymentCode,
            depositId: payment.depositId,
            billIds:
              normalized.kind === 'bill'
                ? normalized.allocations.map((allocation) => allocation.billId)
                : [],
            allocations:
              normalized.kind === 'bill' ? normalized.allocations : [],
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
          const actorOwnsPayment =
            existing.payerId === actorId || existing.confirmedBy === actorId;

          if (!actorOwnsPayment || !(await sameTarget(existing, normalized))) {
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
    items: await toViews(items),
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
    items: await toViews(items),
    nextCursor:
      hasMore && last !== undefined ? encodeCursor(last.createdAt, last.id) : null,
  };
};

export const listAdminPayments = async (query: {
  status?: PaymentStatus;
  houseId?: number;
  landlordId?: number;
  page: number;
  limit: number;
}) => {
  const { rows, total } = await repository.listPaymentsForAdmin({
    status: query.status,
    houseId: query.houseId,
    landlordId: query.landlordId,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  const views = await toViews(rows);
  const landlordByPaymentId = new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.landlordId,
        fullName: row.landlordName,
        phone: row.landlordPhone,
      },
    ]),
  );

  return {
    items: views.map((view) => ({
      ...view,
      landlord: landlordByPaymentId.get(view.id) ?? {
        id: view.landlordId,
        fullName: null,
        phone: null,
      },
    })),
    page: query.page,
    limit: query.limit,
    total,
  };
};

export const getPaymentDetail = async (paymentId: number) => loadPaymentView(paymentId);

export const confirmPayment = async (
  actorId: number,
  paymentId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const snapshot = (await Payment.findByPk(paymentId, {
      transaction,
    })) as PaymentInstance | null;

    if (snapshot === null) {
      throw appError('PAYMENT_NOT_FOUND');
    }

    if (snapshot.status === 'success') {
      return;
    }

    if (snapshot.status !== 'awaiting_confirmation') {
      throw appError('PAYMENT_INVALID_STATE');
    }

    const confirmedAt = new Date();
    let allocations: AllocationInput[] = [];
    let deposit: DepositInstance | null = null;

    if (snapshot.depositId !== null) {
      deposit = (await Deposit.findByPk(snapshot.depositId, {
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
    } else {
      allocations = await loadPaymentAllocations(snapshot, transaction);
      await lockBillRowsForConfirmation(allocations, transaction);
    }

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

    if (payment.depositId !== snapshot.depositId) {
      throw appError('PAYMENT_INVALID_STATE');
    }

    if (deposit !== null) {
      await deposit.update({ status: 'held' }, { transaction });
    } else {
      await applySuccessfulPayment(payment, allocations, transaction, confirmedAt);
    }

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

    await notify(
      payment.payerId,
      'payment',
      'Thanh toán đã được xác nhận',
      `Thanh toán ${formatVnd(payment.amount)} đã được chủ trọ xác nhận.`,
      'payment',
      payment.id,
      ['in_app', 'sms'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'payment.confirm',
        entityType: 'payment',
        entityId: payment.id,
        description: `Xác nhận thanh toán ${formatVnd(payment.amount)}.`,
        oldData: { status: 'awaiting_confirmation' },
        newData: {
          status: 'success',
          depositId: payment.depositId,
          billIds: allocations.map((allocation) => allocation.billId),
          allocations,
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
      `Thanh toán ${formatVnd(payment.amount)} đã bị từ chối. Lý do: ${input.rejectReason}`,
      'payment',
      payment.id,
      ['in_app', 'sms'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'payment.reject',
        entityType: 'payment',
        entityId: payment.id,
        description: `Từ chối thanh toán ${formatVnd(payment.amount)}.`,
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
          message: `Người thuê đã hủy báo thanh toán ${formatVnd(payment.amount)}.`,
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
        description: `Hủy báo thanh toán ${formatVnd(payment.amount)}.`,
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
  rawIdempotencyKey: string,
  context: RequestContext,
) => {
  const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
  const replay = await findCashReplay(actorId, input, idempotencyKey);

  if (replay !== null) {
    return { payment: replay, replayed: true };
  }

  let paymentId: number;

  try {
    paymentId = await withTransactionRetry(async (transaction) => {
      let target: Target;

      if (input.depositId !== undefined) {
        target = await loadDepositTarget(input.depositId, transaction);
      } else {
        const billId = input.billId as number;
        const bill = (await Bill.findByPk(billId, {
          transaction,
          lock: Transaction.LOCK.UPDATE,
        })) as BillInstance | null;

        if (bill === null) {
          throw appError('BILL_NOT_FOUND');
        }

        const remaining = toMoney(bill.totalAmount)
          .minus(toMoney(bill.paidAmount))
          .toFixed(2);

        target = await loadBillAllocationTarget(
          [{ billId, amount: remaining }],
          transaction,
          { validateBalance: true },
        );
      }

      if (target.house.id !== houseId) {
        throw appError(target.kind === 'deposit' ? 'DEPOSIT_NOT_FOUND' : 'BILL_NOT_FOUND');
      }

      assertDirectAllowed(target);
      assertPaymentAmount(target, target.amount);

      if (toMoney(target.amount).lessThanOrEqualTo(0)) {
        throw appError('PAYMENT_AMOUNT_INVALID');
      }

      const paidAt = new Date();
      const payment = await insertPayment({
        target,
        actorId,
        amount: target.amount,
        method: 'cash',
        idempotencyKey,
        transferContent: target.transferContent,
        status: 'pending',
        transaction,
      });

      if (target.kind === 'deposit') {
        await target.deposit.update({ status: 'held' }, { transaction });
      } else {
        await createAllocations(payment.id, target.allocations, transaction);
        await applySuccessfulPayment(
          payment,
          target.allocations.map((allocation) => ({
            billId: allocation.bill.id,
            amount: allocation.amount,
          })),
          transaction,
          paidAt,
        );
      }

      await markPaymentSuccess(payment.id, actorId, paidAt, transaction);

      await notify(
        target.payerId,
        'payment',
        'Đã nhận thanh toán tiền mặt',
        `Chủ trọ đã ghi nhận thanh toán tiền mặt ${formatVnd(target.amount)}.`,
        'payment',
        payment.id,
        ['in_app'],
        { transaction },
      );

      await recordActivity(
        {
          userId: actorId,
          actionType: 'payment.cash',
          entityType: 'payment',
          entityId: payment.id,
          description: `Ghi nhận thanh toán tiền mặt ${formatVnd(target.amount)}.`,
          newData: {
            paymentCode: payment.paymentCode,
            depositId: payment.depositId,
            billIds:
              target.kind === 'bill'
                ? target.allocations.map((allocation) => allocation.bill.id)
                : [],
            status: 'success',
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
          const actorOwnsPayment =
            existing.payerId === actorId || existing.confirmedBy === actorId;

          if (!actorOwnsPayment || !(await sameCashTarget(existing, input))) {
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

export const createBillCashPayment = async (
  actorId: number,
  billId: number,
  input: CashBillPaymentInput,
  rawIdempotencyKey: string,
  context: RequestContext,
) => {
  const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
  const normalized: NormalizedPaymentTarget = {
    kind: 'bill',
    allocations: [{ billId, amount: formatMoney(input.amount) }],
  };
  const replay = await findReplay(actorId, normalized, idempotencyKey);

  if (replay !== null) {
    return { payment: replay, replayed: true };
  }

  let paymentId: number;

  try {
    paymentId = await withTransactionRetry(async (transaction) => {
      const target = await loadBillAllocationTarget(
        normalized.allocations,
        transaction,
        { validateBalance: true },
      );

      assertDirectAllowed(target);

      const paidAt = new Date();
      const payment = await insertPayment({
        target,
        actorId,
        amount: input.amount,
        method: 'cash',
        idempotencyKey,
        transferContent: target.transferContent,
        status: 'pending',
        transaction,
      });

      await createAllocations(payment.id, target.allocations, transaction);
      await applySuccessfulPayment(payment, target.allocations.map(
        (allocation) => ({
          billId: allocation.bill.id,
          amount: allocation.amount,
        }),
      ), transaction, paidAt);

      await markPaymentSuccess(payment.id, actorId, paidAt, transaction);

      await notify(
        target.payerId,
        'payment',
        'Đã nhận thanh toán tiền mặt',
        `Chủ trọ đã ghi nhận thanh toán tiền mặt ${formatVnd(input.amount)} cho hóa đơn ${target.transferContent}.`,
        'payment',
        payment.id,
        ['in_app'],
        { transaction },
      );

      await recordActivity(
        {
          userId: actorId,
          actionType: 'payment.cash',
          entityType: 'payment',
          entityId: payment.id,
          description: `Thu tiền mặt ${formatVnd(input.amount)} cho hóa đơn ${target.transferContent}.`,
          newData: {
            paymentCode: payment.paymentCode,
            billIds: target.allocations.map((allocation) => allocation.bill.id),
            note: input.note ?? null,
            status: 'success',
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
          const actorOwnsPayment =
            existing.payerId === actorId || existing.confirmedBy === actorId;

          if (!actorOwnsPayment || !(await sameTarget(existing, normalized))) {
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

export const listBillPayments = async (
  billId: number,
  query: BillPaymentsQuery,
) => {
  const offset = (query.page - 1) * query.limit;
  const { rows, total } = await repository.listPaymentsForBill(billId, {
    limit: query.limit,
    offset,
    status: query.status,
  });

  return {
    items: await toViews(rows),
    page: query.page,
    limit: query.limit,
    total,
  };
};

export const getPaymentReceipt = async (paymentId: number) => {
  const payment = await loadPaymentView(paymentId);

  if (payment.status !== 'success' && payment.status !== 'refunded') {
    throw appError('PAYMENT_RECEIPT_UNAVAILABLE');
  }

  return {
    receipt: {
      paymentCode: payment.paymentCode,
      status: payment.status,
      amount: payment.amount,
      method: payment.method,
      transferContent: payment.transferContent,
      paidAt: payment.paidAt,
      confirmedAt: payment.confirmedAt,
      createdAt: payment.createdAt,
      payer: payment.payer,
      room: payment.room,
      deposit: payment.deposit,
      billId: payment.billId,
      bill: payment.bill,
      allocations: payment.allocations,
    },
  };
};

export const listHouseReceivables = async (
  houseId: number,
  query: ReceivablesQuery,
) => {
  const asOf = todayInVietnam();
  const settings = (await AppSetting.findByPk(1, {
    attributes: ['lateFeeGraceDays'],
  })) as unknown as { lateFeeGraceDays: number } | null;
  const graceDays = Math.max(0, Number(settings?.lateFeeGraceDays ?? 0));
  const overdueBefore = addDaysToDateOnly(asOf, -graceDays);
  const offset = (query.page - 1) * query.limit;
  const [rows, total, summary] = await Promise.all([
    repository.listReceivablesForHouse(houseId, overdueBefore, {
      limit: query.limit,
      offset,
    }),
    repository.countReceivableContracts(houseId),
    repository.sumReceivablesForHouse(houseId, overdueBefore),
  ]);

  const items = rows.map((row) => {
    const due = toMoney(row.totalDue);
    const overdue = toMoney(row.overdueDue);

    const overdueDays =
      row.oldestOverdueDueDate === null
        ? 0
        : Math.max(
            0,
            daysBetween(dateOnlyInVietnam(row.oldestOverdueDueDate), asOf),
          );

    return {
      contractId: row.contractId,
      contractCode: row.contractCode,
      roomId: row.roomId,
      roomNumber: row.roomNumber,
      tenant: {
        id: row.tenantId,
        fullName: row.tenantFullName,
        phone: row.tenantPhone,
      },
      billCount: Number(row.billCount),
      totalDue: formatMoney(due),
      overdueDue: formatMoney(overdue),
      overdueDays,
    };
  });

  return {
    houseId,
    asOf,
    contractCount: total,
    page: query.page,
    limit: query.limit,
    totalDue: formatMoney(toMoney(summary.totalDue)),
    overdueDue: formatMoney(toMoney(summary.overdueDue)),
    items,
  };
};

export const markDepositPaymentsRefunded = async (
  depositId: number,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await Payment.update(
    { status: 'refunded' },
    {
      where: { depositId, status: 'success' },
      transaction,
    },
  );

  return affected;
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
              `Khoản thanh toán ${formatVnd(payment.amount)} đã chờ xác nhận ` +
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

