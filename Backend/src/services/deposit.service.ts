import { Op, Transaction, UniqueConstraintError } from 'sequelize';
import { bankAccountCipher } from '../config/fieldEncryption';
import {
  AppSetting,
  BankAccount,
  Contract,
  Deposit,
  DepositRefundTransfer,
  DEPOSIT_STATUSES,
  House,
  RentalRequest,
  Room,
  User,
  type DepositStatus,
  type DepositRefundTransferAttributes,
  type DepositRefundTransferCreationAttributes,
  type HouseAttributes,
  type HouseCreationAttributes,
  type AppSettingAttributes,
  type AppSettingCreationAttributes,
  type BankAccountAttributes,
  type BankAccountCreationAttributes,
  type RentalRequestAttributes,
  type RentalRequestCreationAttributes,
  type RoomAttributes,
  type RoomCreationAttributes,
  type UserAttributes,
  type UserCreationAttributes,
} from '../models';
import * as repository from '../repositories/deposit.repository';
import * as publicRepository from '../repositories/public.repository';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';
import { generateBusinessCode } from '../utils/businessCode';
import { formatMoney, formatVnd, isPositiveMoneyString, toMoney } from '../utils/money';
import { normalizeVietnamesePhone } from '../utils/phone';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { normalizeIdempotencyKey } from '../utils/idempotency';
import { withTransactionRetry } from '../utils/transaction';
import { buildVietQrImageUrl } from '../utils/vietqr';
import { logger } from '../utils/logger';
import { recordActivity } from './activityLog.service';
import { notify, notifyHouseMembers } from './notification.service';
import { markDepositPaymentsRefunded } from './payment.service';
import { completeRentalRequestFromBooking } from './rentalRequest.service';
import type { RequestContext } from './session.service';
import type {
  CreateHouseDepositInput,
  CreateRefundTransferInput,
  ForfeitDepositInput,
  UpdateRefundTransferInput,
} from '../validators/deposit.validator';

type RoomInstance = ModelInstance<RoomAttributes, RoomCreationAttributes>;
type HouseInstance = ModelInstance<HouseAttributes, HouseCreationAttributes>;
type DepositInstance = ModelInstance<
  import('../models').DepositAttributes,
  import('../models').DepositCreationAttributes
>;
type RefundTransferInstance = ModelInstance<
  DepositRefundTransferAttributes,
  DepositRefundTransferCreationAttributes
>;
type BankAccountInstance = ModelInstance<
  BankAccountAttributes,
  BankAccountCreationAttributes
>;
type AppSettingInstance = ModelInstance<
  AppSettingAttributes,
  AppSettingCreationAttributes
>;
type RentalRequestInstance = ModelInstance<
  RentalRequestAttributes,
  RentalRequestCreationAttributes
>;
type UserInstance = ModelInstance<UserAttributes, UserCreationAttributes>;

const EXPIRY_INTERVAL_MS = 5 * 60 * 1000;
const EXPIRY_BATCH_SIZE = 200;
const OPEN_CONTRACT_STATUSES = ['draft', 'pending_signature', 'active'] as const;
const ACTIVE_DEPOSIT_STATUSES = ['pending', 'held'] as const;
const REFUNDABLE_STATUSES = ['held', 'converted', 'forfeited'] as const;

const encodeCursor = (createdAt: Date, id: number): string =>
  Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');

const decodeCursor = (cursor: string): repository.DepositCursor => {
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

const isDirectPaymentAllowed = (row: repository.DepositRow): boolean =>
  row.allowDirectPayment === true || Number(row.allowDirectPayment) === 1;

const toPaymentView = (payment: repository.DepositPaymentRow) => ({
  ...payment,
  amount: formatMoney(payment.amount),
});

const toListView = (
  row: repository.DepositRow,
  activePayment: repository.DepositPaymentRow | null = null,
) => ({
  id: row.id,
  depositCode: row.depositCode,
  amount: formatMoney(row.amount),
  status: row.status,
  allowDirectPayment: isDirectPaymentAllowed(row),
  contractId: row.contractId,
  expiredAt: row.expiredAt,
  refundAmount: formatMoney(row.refundAmount),
  forfeitedAmount: formatMoney(row.forfeitedAmount),
  refundReason: row.refundReason,
  refundedAt: row.refundedAt,
  refundedBy: row.refundedBy,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  activePayment: activePayment === null ? null : toPaymentView(activePayment),
  room: {
    id: row.roomId,
    roomNumber: row.roomNumber,
    houseId: row.houseId,
    house: {
      id: row.houseId,
      name: row.houseName,
      slug: row.houseSlug,
      address: row.houseAddress,
    },
  },
  tenant: {
    id: row.userId,
    fullName: row.tenantName,
    phone: row.tenantPhone,
  },
});

const readPlainAccountNumber = (stored: string): string =>
  bankAccountCipher.isEncrypted(stored) ? bankAccountCipher.decrypt(stored) : stored;

const buildPaymentInstruction = async (
  row: repository.DepositRow,
): Promise<Record<string, string> | null> => {
  if (
    !isDirectPaymentAllowed(row) ||
    row.status !== 'pending' ||
    row.expiredAt.getTime() <= Date.now()
  ) {
    return null;
  }

  if (row.defaultBankAccountId === null) {
    return null;
  }

  const account = (await BankAccount.findByPk(row.defaultBankAccountId, {
    attributes: ['id', 'bankName', 'bankBin', 'accountNumber', 'accountHolder'],
  })) as BankAccountInstance | null;

  if (account === null) {
    return null;
  }

  const accountNumber = readPlainAccountNumber(account.accountNumber);
  const transferContent = `COC ${row.depositCode}`;

  return {
    method: 'bank_transfer',
    amount: formatMoney(row.amount),
    transferContent,
    bankName: account.bankName,
    bankBin: account.bankBin ?? '',
    accountNumber,
    accountHolder: account.accountHolder,
    qrImageUrl: buildVietQrImageUrl({
      bankBin: account.bankBin,
      bankName: account.bankName,
      accountNumber,
      accountName: account.accountHolder,
      amount: formatMoney(row.amount),
      addInfo: transferContent,
    }),
    expiresAt: row.expiredAt.toISOString(),
  };
};

const buildDetailView = async (row: repository.DepositRow) => {
  const [refundTransfers, payments, paymentInstruction] = await Promise.all([
    repository.listRefundTransfers(row.id),
    repository.listDepositPayments(row.id),
    buildPaymentInstruction(row),
  ]);

  return {
    ...toListView(row),
    paymentInstruction,
    refundTransfers: refundTransfers.map((transfer) => ({
      ...transfer,
      amount: formatMoney(transfer.amount),
    })),
    payments: payments.map((payment) => ({
      ...payment,
      amount: formatMoney(payment.amount),
    })),
  };
};

const loadRoomAndHouse = async (
  roomId: number,
  transaction: Transaction,
): Promise<{ room: RoomInstance; house: HouseInstance }> => {
  const room = (await Room.findByPk(roomId, {
    attributes: [
      'id',
      'roomNumber',
      'houseId',
      'depositAmount',
      'status',
      'version',
    ],
    transaction,
  })) as RoomInstance | null;

  if (room === null) {
    throw appError('ROOM_NOT_FOUND');
  }

  const house = (await House.findByPk(room.houseId, {
    attributes: ['id', 'name', 'landlordId', 'defaultBankAccountId'],
    transaction,
  })) as HouseInstance | null;

  if (house === null) {
    throw appError('HOUSE_NOT_FOUND');
  }

  return { room, house };
};

const assertRoomBookable = async (
  room: RoomInstance,
  transaction: Transaction,
  options: { requirePaidListing?: boolean } = {},
): Promise<void> => {
  if (room.status === 'partially_rented') {
    throw appError('ROOM_NOT_AVAILABLE', {
      message:
        'Phòng đang ở ghép. Hãy đặt lịch xem để chủ trọ thêm bạn vào hợp đồng hiện có.',
    });
  }

  if (room.status !== 'available') {
    throw appError('ROOM_NOT_AVAILABLE');
  }

  if (
    options.requirePaidListing !== false &&
    !(await publicRepository.hasActivePaidListingForRoom(room.id))
  ) {
    throw appError('ROOM_NOT_AVAILABLE');
  }

  const openContract = await Contract.count({
    where: {
      roomId: room.id,
      status: { [Op.in]: [...OPEN_CONTRACT_STATUSES] },
    },
    transaction,
  });

  if (openContract > 0) {
    throw appError('ROOM_NOT_AVAILABLE');
  }

  const activeDeposit = await Deposit.count({
    where: {
      roomId: room.id,
      status: { [Op.in]: [...ACTIVE_DEPOSIT_STATUSES] },
    },
    transaction,
  });

  if (activeDeposit > 0) {
    throw appError('DEPOSIT_ROOM_ALREADY_HELD');
  }
};

const holdHours = async (transaction: Transaction): Promise<number> => {
  const settings = (await AppSetting.findByPk(1, {
    transaction,
  })) as AppSettingInstance | null;
  return settings?.depositHoldHours ?? 24;
};

const reserveRoom = async (room: RoomInstance, transaction: Transaction): Promise<void> => {
  const [reserved] = await Room.update(
    { status: 'reserved', version: room.version + 1 },
    { where: { id: room.id, status: 'available' }, transaction },
  );

  if (reserved !== 1) {
    throw appError('ROOM_NOT_AVAILABLE');
  }
};

const releaseRoomIfIdle = async (
  roomId: number,
  transaction: Transaction,
): Promise<void> => {
  const room = (await Room.findByPk(roomId, {
    transaction,
    lock: Transaction.LOCK.UPDATE,
  })) as RoomInstance | null;

  if (room === null || room.status !== 'reserved') {
    return;
  }

  const openContract = await Contract.count({
    where: {
      roomId,
      status: { [Op.in]: [...OPEN_CONTRACT_STATUSES] },
    },
    transaction,
  });

  if (openContract > 0) {
    return;
  }

  const activeDeposit = await Deposit.count({
    where: {
      roomId,
      status: { [Op.in]: [...ACTIVE_DEPOSIT_STATUSES] },
    },
    transaction,
  });

  if (activeDeposit > 0) {
    return;
  }

  await Room.update(
    { status: 'available', version: room.version + 1 },
    { where: { id: roomId, status: 'reserved' }, transaction },
  );
};

const createDepositRecord = async (input: {
  room: RoomInstance;
  tenantId: number;
  rentalRequestId: number | null;
  transaction: Transaction;
}): Promise<DepositInstance> => {
  if (!isPositiveMoneyString(input.room.depositAmount)) {
    throw appError('DEPOSIT_AMOUNT_INVALID');
  }

  const hours = await holdHours(input.transaction);
  const now = new Date();

  return (await Deposit.create(
    {
      depositCode: generateBusinessCode('DEP', now),
      userId: input.tenantId,
      roomId: input.room.id,
      rentalRequestId: input.rentalRequestId,
      contractId: null,
      amount: formatMoney(input.room.depositAmount),
      status: 'pending',
      expiredAt: new Date(now.getTime() + hours * 60 * 60 * 1000),
      refundAmount: '0.00',
      forfeitedAmount: '0.00',
      refundReason: null,
      refundedAt: null,
      refundedBy: null,
    },
    { transaction: input.transaction },
  )) as DepositInstance;
};

const completeLinkedRentalRequest = async (
  rentalRequestId: number,
  tenantId: number,
  roomId: number,
  transaction: Transaction,
): Promise<void> => {
  const request = (await RentalRequest.findByPk(rentalRequestId, {
    attributes: ['id', 'userId', 'roomId', 'status'],
    transaction,
  })) as RentalRequestInstance | null;

  if (request === null || request.userId !== tenantId || request.roomId !== roomId) {
    throw appError('RENTAL_REQUEST_NOT_FOUND');
  }

  if (!['pending', 'confirmed', 'viewed', 'no_show'].includes(request.status)) {
    throw appError('RENTAL_REQUEST_INVALID_STATE');
  }

  await completeRentalRequestFromBooking(rentalRequestId, transaction);
};

export const createRoomDeposit = async (
  actorId: number,
  roomId: number,
  rentalRequestId: number | null,
  context: RequestContext,
) => {
  const createdId = await withTransactionRetry(async (transaction) => {
    const room = (await Room.findByPk(roomId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as RoomInstance | null;

    if (room === null) {
      throw appError('ROOM_NOT_FOUND');
    }

    await assertRoomBookable(room, transaction);

    const house = (await House.findByPk(room.houseId, {
      attributes: ['id', 'name', 'landlordId', 'allowDirectPayment'],
      transaction,
    })) as HouseInstance | null;

    if (house === null) {
      throw appError('HOUSE_NOT_FOUND');
    }

    if (!house.allowDirectPayment) {
      throw appError('PAYMENT_MODE_NOT_ALLOWED');
    }

    let deposit: DepositInstance;

    try {
      deposit = await createDepositRecord({
        room,
        tenantId: actorId,
        rentalRequestId,
        transaction,
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw mapUniqueConstraintError(error);
      }
      throw error;
    }

    await reserveRoom(room, transaction);

    if (rentalRequestId !== null) {
      await completeLinkedRentalRequest(rentalRequestId, actorId, room.id, transaction);
    }

    const tenant = (await User.findByPk(actorId, {
      attributes: ['id', 'fullName'],
      transaction,
    })) as UserInstance | null;

    await notifyHouseMembers(
      {
        houseId: house.id,
        type: 'deposit',
        title: 'Có khoản cọc giữ phòng mới',
        message:
          `${tenant?.fullName ?? 'Khách'} đã đặt cọc giữ phòng ${room.roomNumber} ` +
          `tại ${house.name}. Hãy chờ khách thanh toán và xác nhận.`,
        relatedType: 'deposit',
        relatedId: deposit.id,
      },
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'deposit.create',
        entityType: 'deposit',
        entityId: deposit.id,
        description: `Tạo cọc giữ phòng ${room.roomNumber} (${house.name}).`,
        newData: {
          depositCode: deposit.depositCode,
          roomId: room.id,
          amount: formatMoney(room.depositAmount),
          rentalRequestId,
        },
        context,
      },
      { transaction },
    );

    return deposit.id;
  });

  const row = await repository.findDepositRow(createdId);

  if (row === null) {
    throw appError('DEPOSIT_NOT_FOUND');
  }

  return buildDetailView(row);
};

export const createHouseDeposit = async (
  actorId: number,
  houseId: number,
  input: CreateHouseDepositInput,
  context: RequestContext,
) => {
  const normalized = normalizeVietnamesePhone(input.phone);

  if (!normalized.ok) {
    throw appError('VALIDATION_ERROR', {
      details: [{ path: 'phone', message: normalized.reason }],
    });
  }

  const createdId = await withTransactionRetry(async (transaction) => {
    const room = (await Room.findByPk(input.roomId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as RoomInstance | null;

    if (room === null || room.houseId !== houseId) {
      throw appError('ROOM_NOT_FOUND');
    }

    const house = (await House.findByPk(houseId, {
      attributes: ['id', 'name', 'landlordId', 'allowDirectPayment'],
      transaction,
    })) as HouseInstance | null;

    if (house === null) {
      throw appError('HOUSE_NOT_FOUND');
    }

    if (!house.allowDirectPayment) {
      throw appError('PAYMENT_MODE_NOT_ALLOWED');
    }

    const tenant = (await User.findOne({
      where: { phone: normalized.value },
      attributes: ['id', 'fullName'],
      transaction,
    })) as UserInstance | null;

    if (tenant === null) {
      throw appError('CONTRACT_TENANT_NOT_FOUND');
    }

    await assertRoomBookable(room, transaction, { requirePaidListing: false });

    let deposit: DepositInstance;

    try {
      deposit = await createDepositRecord({
        room,
        tenantId: tenant.id,
        rentalRequestId: input.rentalRequestId ?? null,
        transaction,
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw mapUniqueConstraintError(error);
      }
      throw error;
    }

    await reserveRoom(room, transaction);

    if (input.rentalRequestId !== undefined && input.rentalRequestId !== null) {
      await completeLinkedRentalRequest(
        input.rentalRequestId,
        tenant.id,
        room.id,
        transaction,
      );
    }

    await notify(
      tenant.id,
      'deposit',
      'Bạn có khoản cọc giữ phòng',
      `${house.name} đã tạo khoản cọc giữ phòng ${room.roomNumber} cho bạn. ` +
        'Vui lòng thanh toán trong thời hạn giữ phòng.',
      'deposit',
      deposit.id,
      ['in_app'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'deposit.create',
        entityType: 'deposit',
        entityId: deposit.id,
        description: `Tạo cọc giữ phòng ${room.roomNumber} cho người thuê ${tenant.id}.`,
        newData: {
          depositCode: deposit.depositCode,
          roomId: room.id,
          tenantId: tenant.id,
          amount: formatMoney(room.depositAmount),
        },
        context,
      },
      { transaction },
    );

    return deposit.id;
  });

  const row = await repository.findDepositRow(createdId);

  if (row === null) {
    throw appError('DEPOSIT_NOT_FOUND');
  }

  return buildDetailView(row);
};

const buildListItems = async (rows: repository.DepositRow[]) => {
  const activePayments = await repository.listActiveDepositPayments(
    rows.map((row) => row.id),
  );
  const activeByDepositId = new Map<number, repository.DepositPaymentRow>();

  for (const payment of activePayments) {
    if (!activeByDepositId.has(payment.depositId)) {
      activeByDepositId.set(payment.depositId, payment);
    }
  }

  return rows.map((row) =>
    toListView(row, activeByDepositId.get(row.id) ?? null),
  );
};

export const listMyDeposits = async (
  userId: number,
  filter: { cursor?: string; status?: DepositStatus; limit: number },
) => {
  const cursor = filter.cursor === undefined ? undefined : decodeCursor(filter.cursor);
  const rows = await repository.listDepositsForTenant(userId, {
    cursor,
    status: filter.status,
    limit: filter.limit + 1,
  });
  const hasMore = rows.length > filter.limit;
  const items = hasMore ? rows.slice(0, filter.limit) : rows;
  const last = items[items.length - 1];

  return {
    items: await buildListItems(items),
    nextCursor:
      hasMore && last !== undefined ? encodeCursor(last.createdAt, last.id) : null,
  };
};

const buildHouseDepositCounts = async (houseId: number) => {
  const [rows, expiring] = await Promise.all([
    repository.countDepositsByStatusForHouse(houseId),
    repository.countExpiringDepositsForHouse(houseId),
  ]);
  const counts: Record<string, number> = { all: 0, expiring };

  for (const status of DEPOSIT_STATUSES) {
    counts[status] = 0;
  }

  for (const row of rows) {
    const count = Number(row.count);
    counts[row.status] = count;
    counts.all = (counts.all ?? 0) + count;
  }

  return counts;
};

export const getHouseDepositCounts = (houseId: number): Promise<Record<string, number>> =>
  buildHouseDepositCounts(houseId);

export const listHouseDeposits = async (
  houseId: number,
  filter: { cursor?: string; status?: DepositStatus; limit: number },
) => {
  const cursor = filter.cursor === undefined ? undefined : decodeCursor(filter.cursor);
  const rows = await repository.listDepositsForHouse(houseId, {
    cursor,
    status: filter.status,
    limit: filter.limit + 1,
  });
  const hasMore = rows.length > filter.limit;
  const items = hasMore ? rows.slice(0, filter.limit) : rows;
  const last = items[items.length - 1];

  return {
    items: await buildListItems(items),
    nextCursor:
      hasMore && last !== undefined ? encodeCursor(last.createdAt, last.id) : null,
  };
};

export const listAdminDeposits = async (query: {
  status?: DepositStatus;
  houseId?: number;
  page: number;
  limit: number;
}) => {
  const { rows, total } = await repository.listDepositsForAdmin({
    status: query.status,
    houseId: query.houseId,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return {
    items: await buildListItems(rows),
    page: query.page,
    limit: query.limit,
    total,
  };
};

export const getDepositDetail = async (depositId: number) => {
  const row = await repository.findDepositRow(depositId);

  if (row === null) {
    throw appError('DEPOSIT_NOT_FOUND');
  }

  return buildDetailView(row);
};

export const cancelDeposit = async (
  actorId: number,
  depositId: number,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const deposit = (await Deposit.findByPk(depositId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as DepositInstance | null;

    if (deposit === null) {
      throw appError('DEPOSIT_NOT_FOUND');
    }

    if (deposit.status !== 'pending') {
      throw appError('DEPOSIT_INVALID_STATE');
    }

    const { room, house } = await loadRoomAndHouse(deposit.roomId, transaction);

    const [canceled] = await Deposit.update(
      { status: 'canceled' },
      { where: { id: deposit.id, status: 'pending' }, transaction },
    );

    if (canceled !== 1) {
      throw appError('DEPOSIT_INVALID_STATE');
    }

    await releaseRoomIfIdle(deposit.roomId, transaction);

    if (deposit.userId === actorId) {
      await notifyHouseMembers(
        {
          houseId: house.id,
          type: 'deposit',
          title: 'Khoản cọc đã bị hủy',
          message: `Người thuê đã hủy cọc giữ phòng ${room.roomNumber} tại ${house.name}.`,
          relatedType: 'deposit',
          relatedId: deposit.id,
        },
        { transaction },
      );
    } else {
      await notify(
        deposit.userId,
        'deposit',
        'Khoản cọc đã bị hủy',
        `Chủ trọ đã hủy cọc giữ phòng ${room.roomNumber} tại ${house.name}.`,
        'deposit',
        deposit.id,
        ['in_app'],
        { transaction },
      );
    }

    await recordActivity(
      {
        userId: actorId,
        actionType: 'deposit.cancel',
        entityType: 'deposit',
        entityId: deposit.id,
        description: `Hủy cọc giữ phòng ${room.roomNumber}.`,
        oldData: { status: deposit.status },
        newData: { status: 'canceled' },
        context,
      },
      { transaction },
    );
  });

  return getDepositDetail(depositId);
};

export const forfeitDeposit = async (
  actorId: number,
  depositId: number,
  input: ForfeitDepositInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const deposit = (await Deposit.findByPk(depositId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as DepositInstance | null;

    if (deposit === null) {
      throw appError('DEPOSIT_NOT_FOUND');
    }

    if (!['held', 'converted'].includes(deposit.status)) {
      throw appError('DEPOSIT_INVALID_STATE');
    }

    const committed = toMoney(
      ((await DepositRefundTransfer.sum('amount', {
        where: {
          depositId,
          status: { [Op.in]: ['pending', 'success'] },
        },
        transaction,
      })) as number | string | null) ?? 0,
    );
    const forfeited = toMoney(input.forfeitedAmount);

    if (committed.plus(forfeited).greaterThan(toMoney(deposit.amount))) {
      throw appError('DEPOSIT_SPLIT_EXCEEDS_AMOUNT');
    }

    const { room, house } = await loadRoomAndHouse(deposit.roomId, transaction);

    await deposit.update(
      {
        status: 'forfeited',
        forfeitedAmount: forfeited.toFixed(2),
        refundReason: input.refundReason,
        refundedAt: new Date(),
        refundedBy: actorId,
      },
      { transaction },
    );

    await markDepositPaymentsRefunded(deposit.id, transaction);
    await releaseRoomIfIdle(deposit.roomId, transaction);

    await notify(
      deposit.userId,
      'deposit',
      'Khoản cọc đã bị tịch thu',
      `Chủ trọ đã tịch thu ${forfeited.toFixed(2)} cho cọc giữ phòng ` +
        `${room.roomNumber} tại ${house.name}. Lý do: ${input.refundReason}`,
      'deposit',
      deposit.id,
      ['in_app', 'sms'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'deposit.forfeit',
        entityType: 'deposit',
        entityId: deposit.id,
        description: `Tịch thu cọc giữ phòng ${room.roomNumber}.`,
        oldData: {
          status: 'held',
          forfeitedAmount: deposit.forfeitedAmount,
        },
        newData: {
          status: 'forfeited',
          forfeitedAmount: forfeited.toFixed(2),
          refundReason: input.refundReason,
        },
        context,
      },
      { transaction },
    );
  });

  return getDepositDetail(depositId);
};

const serializeRefundTransfer = (transfer: RefundTransferInstance) => {
  const plain = transfer.get({ plain: true });

  return {
    id: plain.id,
    depositId: plain.depositId,
    amount: formatMoney(plain.amount),
    transferMethod: plain.transferMethod,
    transferCode: plain.transferCode,
    receiverAccount: plain.receiverAccount,
    status: plain.status,
    confirmedBy: plain.confirmedBy,
    confirmedAt: plain.confirmedAt,
    note: plain.note,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

const replayRefundTransfer = (
  existing: RefundTransferInstance,
  depositId: number,
  input: CreateRefundTransferInput,
) => {
  const samePayload =
    existing.depositId === depositId &&
    toMoney(existing.amount).equals(toMoney(input.amount)) &&
    existing.transferMethod === input.transferMethod &&
    (existing.transferCode ?? null) === (input.transferCode ?? null) &&
    (existing.receiverAccount ?? null) === (input.receiverAccount ?? null) &&
    (existing.note ?? null) === (input.note ?? null);

  if (!samePayload) {
    throw appError('IDEMPOTENCY_KEY_REUSED');
  }

  return { transfer: serializeRefundTransfer(existing), replayed: true };
};

export const createRefundTransfer = async (
  actorId: number,
  depositId: number,
  input: CreateRefundTransferInput,
  rawIdempotencyKey: string,
  context: RequestContext,
) => {
  const idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);

  const existing = (await DepositRefundTransfer.findOne({
    where: { idempotencyKey },
  })) as RefundTransferInstance | null;

  if (existing !== null) {
    return replayRefundTransfer(existing, depositId, input);
  }

  try {
    const transferId = await withTransactionRetry(async (transaction) => {
      const deposit = (await Deposit.findByPk(depositId, {
        transaction,
        lock: Transaction.LOCK.UPDATE,
      })) as DepositInstance | null;

      if (deposit === null) {
        throw appError('DEPOSIT_NOT_FOUND');
      }

      if (!REFUNDABLE_STATUSES.includes(deposit.status as (typeof REFUNDABLE_STATUSES)[number])) {
        throw appError('DEPOSIT_INVALID_STATE');
      }

      const pending = (await DepositRefundTransfer.sum('amount', {
        where: {
          depositId,
          status: { [Op.in]: ['pending', 'success'] },
        },
        transaction,
      })) as number | string | null;
      const requested = toMoney(input.amount);
      const total = toMoney(pending ?? 0).plus(requested).plus(
        toMoney(deposit.forfeitedAmount),
      );

      if (total.greaterThan(toMoney(deposit.amount))) {
        throw appError('DEPOSIT_REFUND_EXCEEDS_AMOUNT');
      }

      const { room, house } = await loadRoomAndHouse(deposit.roomId, transaction);

      const transfer = (await DepositRefundTransfer.create(
        {
          depositId,
          amount: requested.toFixed(2),
          transferMethod: input.transferMethod,
          transferCode: input.transferCode ?? null,
          receiverAccount: input.receiverAccount ?? null,
          status: 'pending',
          idempotencyKey,
          confirmedBy: null,
          confirmedAt: null,
          note: input.note ?? null,
        },
        { transaction },
      )) as RefundTransferInstance;

      await notify(
        deposit.userId,
        'deposit',
        'Có lệnh hoàn cọc',
        `Chủ trọ đã ghi nhận hoàn ${requested.toFixed(2)} cho cọc giữ phòng ` +
          `${room.roomNumber} tại ${house.name}.`,
        'deposit',
        deposit.id,
        ['in_app'],
        { transaction },
      );

      await recordActivity(
        {
          userId: actorId,
          actionType: 'deposit.refund_transfer.create',
          entityType: 'deposit_refund_transfer',
          entityId: transfer.id,
          description: `Ghi nhận hoàn cọc ${requested.toFixed(2)} cho phòng ${room.roomNumber}.`,
          newData: {
            depositId,
            amount: requested.toFixed(2),
            transferMethod: input.transferMethod,
            transferCode: input.transferCode ?? null,
          },
          context,
        },
        { transaction },
      );

      return transfer.id;
    });

    const transfer = (await DepositRefundTransfer.findByPk(transferId)) as
      | RefundTransferInstance
      | null;

    if (transfer === null) {
      throw appError('REFUND_TRANSFER_NOT_FOUND');
    }

    return { transfer: serializeRefundTransfer(transfer), replayed: false };
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const replay = (await DepositRefundTransfer.findOne({
        where: { idempotencyKey },
      })) as RefundTransferInstance | null;

      if (replay !== null) {
        return replayRefundTransfer(replay, depositId, input);
      }

      throw mapUniqueConstraintError(error);
    }

    throw error;
  }
};

export const updateRefundTransfer = async (
  actorId: number,
  transferId: number,
  input: UpdateRefundTransferInput,
  context: RequestContext,
) => {
  const result = await withTransactionRetry(async (transaction) => {
    const snapshot = (await DepositRefundTransfer.findByPk(transferId, {
      transaction,
    })) as RefundTransferInstance | null;

    if (snapshot === null) {
      throw appError('REFUND_TRANSFER_NOT_FOUND');
    }

    const deposit = (await Deposit.findByPk(snapshot.depositId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as DepositInstance | null;

    if (deposit === null) {
      throw appError('DEPOSIT_NOT_FOUND');
    }

    const transfer = (await DepositRefundTransfer.findByPk(transferId, {
      transaction,
      lock: Transaction.LOCK.UPDATE,
    })) as RefundTransferInstance | null;

    if (transfer === null) {
      throw appError('REFUND_TRANSFER_NOT_FOUND');
    }

    if (transfer.status !== 'pending') {
      throw appError('REFUND_TRANSFER_INVALID_STATE');
    }

    if (input.status === 'success' && input.confirmedAt === undefined) {
      throw appError('REFUND_TRANSFER_CONFIRMATION_REQUIRED');
    }

    const confirmedAt = input.status === 'success' ? (input.confirmedAt ?? new Date()) : null;

    await transfer.update(
      {
        status: input.status,
        confirmedBy: input.status === 'success' ? actorId : null,
        confirmedAt,
        note: input.note ?? transfer.note,
      },
      { transaction },
    );

    const successful = (await DepositRefundTransfer.sum('amount', {
      where: { depositId: deposit.id, status: 'success' },
      transaction,
    })) as number | string | null;
    const refunded = toMoney(successful ?? 0);
    const forfeited = toMoney(deposit.forfeitedAmount);
    const isSettled =
      refunded.plus(forfeited).greaterThanOrEqualTo(toMoney(deposit.amount));

    const currentBalance = toMoney(deposit.refundAmount);
    const nextStatus = isSettled
      ? forfeited.greaterThan(0)
        ? 'forfeited'
        : 'refunded'
      : deposit.status;

    if (!currentBalance.equals(refunded) || isSettled) {
      await deposit.update(
        {
          refundAmount: refunded.toFixed(2),
          ...(isSettled
            ? {
                status: nextStatus,
                refundedAt: new Date(),
                refundedBy: actorId,
              }
            : {}),
        },
        { transaction },
      );
    }

    if (isSettled) {
      await markDepositPaymentsRefunded(deposit.id, transaction);
      await releaseRoomIfIdle(deposit.roomId, transaction);
    }

    const { house } = await loadRoomAndHouse(deposit.roomId, transaction);

    await notify(
      deposit.userId,
      'deposit',
      input.status === 'success' ? 'Đã hoàn cọc' : 'Hoàn cọc thất bại',
      input.status === 'success'
        ? `Chủ trọ đã hoàn ${formatVnd(transfer.amount)} cọc tại ${house.name}.`
        : `Lệnh hoàn ${formatVnd(transfer.amount)} cọc tại ${house.name} thất bại.`,
      'deposit',
      deposit.id,
      ['in_app'],
      { transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'deposit.refund_transfer.confirm',
        entityType: 'deposit_refund_transfer',
        entityId: transfer.id,
        description: `Cập nhật lệnh hoàn cọc sang ${input.status}.`,
        oldData: { status: 'pending' },
        newData: {
          status: input.status,
          confirmedAt,
          depositStatus: isSettled ? deposit.status : undefined,
        },
        context,
      },
      { transaction },
    );

    return { transferId: transfer.id, depositId: deposit.id };
  });

  const transfer = await DepositRefundTransfer.findByPk(result.transferId);

  if (transfer === null) {
    throw appError('REFUND_TRANSFER_NOT_FOUND');
  }

  const deposit = await getDepositDetail(result.depositId);
  const plain = transfer.get({ plain: true });

  return {
    transfer: {
      ...plain,
      amount: formatMoney(plain.amount),
    },
    deposit,
  };
};

export const expireDeposits = async (now = new Date()): Promise<number> => {
  const stale = (await Deposit.findAll({
    where: { status: 'pending', expiredAt: { [Op.lt]: now } },
    attributes: ['id'],
    order: [['expiredAt', 'ASC']],
    limit: EXPIRY_BATCH_SIZE,
  })) as unknown as { id: number }[];

  let expired = 0;

  for (const row of stale) {
    try {
      const didExpire = await withTransactionRetry(async (transaction) => {
        const deposit = (await Deposit.findByPk(row.id, {
          transaction,
          lock: Transaction.LOCK.UPDATE,
        })) as DepositInstance | null;

        if (
          deposit === null ||
          deposit.status !== 'pending' ||
          deposit.expiredAt.getTime() >= now.getTime()
        ) {
          return false;
        }

        const [updated] = await Deposit.update(
          { status: 'expired' },
          {
            where: { id: deposit.id, status: 'pending' },
            transaction,
          },
        );

        if (updated !== 1) {
          return false;
        }

        await releaseRoomIfIdle(deposit.roomId, transaction);

        try {
          const { room, house } = await loadRoomAndHouse(deposit.roomId, transaction);

          await notify(
            deposit.userId,
            'deposit',
            'Khoản cọc đã hết hạn',
            `Cọc giữ phòng ${room.roomNumber} tại ${house.name} đã hết hạn vì chưa thanh toán.`,
            'deposit',
            deposit.id,
            ['in_app'],
            { transaction },
          );

          await notifyHouseMembers(
            {
              houseId: house.id,
              type: 'deposit',
              title: 'Khoản cọc đã hết hạn',
              message: `Cọc giữ phòng ${room.roomNumber} tại ${house.name} đã hết hạn.`,
              relatedType: 'deposit',
              relatedId: deposit.id,
            },
            { transaction },
          );
        } catch {
          logger.error('deposit_expiry_failed', {
            operation: 'deposit_expiry',
            reason: 'notify_error',
          });
        }

        return true;
      });

      if (didExpire) {
        expired += 1;
      }
    } catch {
      logger.error('deposit_expiry_failed', {
        operation: 'deposit_expiry',
        reason: 'item_error',
      });
    }
  }

  return expired;
};

let expiryTimer: NodeJS.Timeout | undefined;

const runExpiryJob = (): void => {
  void expireDeposits().catch(() => {
    logger.error('deposit_expiry_failed', {
      operation: 'deposit_expiry',
      reason: 'job_error',
    });
  });
};

export const startDepositExpiryJob = (): void => {
  if (expiryTimer !== undefined) {
    return;
  }

  expiryTimer = setInterval(runExpiryJob, EXPIRY_INTERVAL_MS);
  expiryTimer.unref();
};

export const stopDepositExpiryJob = (): void => {
  if (expiryTimer !== undefined) {
    clearInterval(expiryTimer);
    expiryTimer = undefined;
  }
};

