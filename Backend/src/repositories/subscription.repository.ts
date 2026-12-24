import { Op, QueryTypes, type Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  LandlordSubscription,
  SubscriptionInvoice,
  SubscriptionInvoiceItem,
  SubscriptionPayment,
  type LandlordSubscriptionAttributes,
  type LandlordSubscriptionCreationAttributes,
  type SubscriptionInvoiceAttributes,
  type SubscriptionInvoiceCreationAttributes,
  type SubscriptionPaymentAttributes,
  type SubscriptionPaymentCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';

export type SubscriptionInstance = ModelInstance<
  LandlordSubscriptionAttributes,
  LandlordSubscriptionCreationAttributes
>;
export type SubscriptionInvoiceInstance = ModelInstance<
  SubscriptionInvoiceAttributes,
  SubscriptionInvoiceCreationAttributes
>;
export type SubscriptionPaymentInstance = ModelInstance<
  SubscriptionPaymentAttributes,
  SubscriptionPaymentCreationAttributes
>;

export const getSubscriptionByHouseId = async (
  houseId: number,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionInstance | null> =>
  (await LandlordSubscription.findOne({
    where: { houseId },
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionInstance | null;

export const getSubscriptionById = async (
  subscriptionId: number,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionInstance | null> =>
  (await LandlordSubscription.findByPk(subscriptionId, {
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionInstance | null;

export const listSubscriptionsByLandlord = async (
  landlordId: number,
  houseIds?: number[],
): Promise<SubscriptionInstance[]> =>
  (await LandlordSubscription.findAll({
    where:
      houseIds === undefined
        ? { landlordId }
        : { landlordId, houseId: houseIds },
    order: [['houseId', 'ASC']],
  })) as SubscriptionInstance[];

export interface AdminSubscriptionRow {
  id: number;
  houseId: number;
  landlordId: number;
  pricePerRoom: string;
  roomCount: number;
  monthlyAmount: string;
  status: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  nextDueDate: string;
  warnDaysBefore: number;
  graceDays: number;
  lockedAt: Date | string | null;
  houseName: string | null;
  landlordName: string | null;
  landlordPhone: string | null;
}

export const listAdminSubscriptionsPage = async (query: {
  page: number;
  limit: number;
  status?: string;
  q?: string;
}): Promise<{ rows: AdminSubscriptionRow[]; total: number }> => {
  const clauses: string[] = ['1 = 1'];
  const replacements: Record<string, unknown> = {};

  if (query.status !== undefined) {
    clauses.push('s.status = :status');
    replacements.status = query.status;
  }
  const search = query.q?.trim();
  if (search !== undefined && search !== '') {
    clauses.push(
      '(h.name LIKE :q OR u.fullName LIKE :q OR u.phone LIKE :q OR u.email LIKE :q)',
    );
    replacements.q = `%${search}%`;
  }

  const from = `FROM landlord_subscriptions s
    LEFT JOIN houses h ON h.id = s.houseId
    LEFT JOIN users u ON u.id = s.landlordId
    WHERE ${clauses.join(' AND ')}`;

  const rows = await sequelize.query<AdminSubscriptionRow>(
    `SELECT s.id, s.houseId, s.landlordId, s.pricePerRoom, s.roomCount,
            s.monthlyAmount, s.status, s.currentPeriodStart, s.currentPeriodEnd,
            s.nextDueDate, s.warnDaysBefore, s.graceDays, s.lockedAt,
            h.name AS houseName, u.fullName AS landlordName, u.phone AS landlordPhone
       ${from}
      ORDER BY s.nextDueDate ASC, s.id ASC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...replacements,
        limit: query.limit,
        offset: (query.page - 1) * query.limit,
      },
      type: QueryTypes.SELECT,
    },
  );

  const countRows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total ${from}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(countRows[0]?.total ?? 0) };
};

export const listAllSubscriptions = async (): Promise<SubscriptionInstance[]> =>
  (await LandlordSubscription.findAll({
    order: [['houseId', 'ASC']],
  })) as SubscriptionInstance[];

export const listSubscriptionHouseIds = async (): Promise<number[]> => {
  const rows = (await LandlordSubscription.findAll({
    attributes: ['houseId'],
    raw: true,
  })) as unknown as Array<{ houseId: number }>;
  return rows.map((row) => Number(row.houseId));
};

export const listSubscriptionHouseIdsByLandlord = async (
  landlordId: number,
): Promise<number[]> => {
  const rows = (await LandlordSubscription.findAll({
    where: { landlordId },
    attributes: ['houseId'],
    raw: true,
  })) as unknown as Array<{ houseId: number }>;
  return rows.map((row) => Number(row.houseId));
};

export const cancelOpenInvoices = async (
  subscriptionId: number,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await SubscriptionInvoice.update(
    { status: 'canceled' },
    {
      where: {
        subscriptionId,
        status: { [Op.in]: ['pending', 'overdue'] },
      },
      transaction,
    },
  );
  return affected;
};

export const cancelPendingPayments = async (
  subscriptionId: number,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await SubscriptionPayment.update(
    { status: 'canceled' },
    {
      where: { subscriptionId, status: 'pending' },
      transaction,
    },
  );
  return affected;
};

export const cancelOtherPendingPaymentsByInvoice = async (
  invoiceId: number,
  exceptPaymentId: number,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await SubscriptionPayment.update(
    { status: 'canceled' },
    {
      where: {
        invoiceId,
        status: 'pending',
        id: { [Op.ne]: exceptPaymentId },
      },
      transaction,
    },
  );
  return affected;
};

export const createSubscription = async (
  values: LandlordSubscriptionCreationAttributes,
  transaction?: Transaction,
): Promise<SubscriptionInstance> =>
  (await LandlordSubscription.create(values, {
    ...(transaction === undefined ? {} : { transaction }),
  })) as SubscriptionInstance;

export const saveSubscription = async (
  subscription: SubscriptionInstance,
  values: Partial<LandlordSubscriptionAttributes>,
  transaction?: Transaction,
): Promise<void> => {
  await subscription.update(values, {
    ...(transaction === undefined ? {} : { transaction }),
  });
};

export const getInvoice = async (
  subscriptionId: number,
  periodStart: string,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionInvoiceInstance | null> =>
  (await SubscriptionInvoice.findOne({
    where: { subscriptionId, periodStart, kind: 'regular' },
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionInvoiceInstance | null;

export const getAdjustmentInvoice = async (
  subscriptionId: number,
  periodStart: string,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionInvoiceInstance | null> =>
  (await SubscriptionInvoice.findOne({
    where: { subscriptionId, periodStart, kind: 'adjustment' },
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionInvoiceInstance | null;

export const listActiveAdjustmentInvoices = async (
  subscriptionId: number,
  transaction?: Transaction,
): Promise<SubscriptionInvoiceInstance[]> =>
  (await SubscriptionInvoice.findAll({
    where: { subscriptionId, kind: 'adjustment', status: { [Op.ne]: 'canceled' } },
    ...(transaction === undefined ? {} : { transaction }),
  })) as SubscriptionInvoiceInstance[];

export const getInvoiceById = async (
  invoiceId: number,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionInvoiceInstance | null> =>
  (await SubscriptionInvoice.findByPk(invoiceId, {
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionInvoiceInstance | null;

export const listInvoices = async (
  subscriptionId: number,
): Promise<SubscriptionInvoiceInstance[]> =>
  (await SubscriptionInvoice.findAll({
    where: { subscriptionId },
    order: [['periodStart', 'DESC']],
  })) as SubscriptionInvoiceInstance[];

export const createInvoice = async (
  values: SubscriptionInvoiceCreationAttributes,
  transaction?: Transaction,
): Promise<SubscriptionInvoiceInstance> =>
  (await SubscriptionInvoice.create(values, {
    ...(transaction === undefined ? {} : { transaction }),
  })) as SubscriptionInvoiceInstance;

export const saveInvoice = async (
  invoice: SubscriptionInvoiceInstance,
  values: Partial<SubscriptionInvoiceAttributes>,
  transaction?: Transaction,
): Promise<void> => {
  await invoice.update(values, {
    ...(transaction === undefined ? {} : { transaction }),
  });
};

export const ensureInvoiceItem = async (
  invoiceId: number,
  houseId: number,
  roomCount: number,
  amount: string,
  transaction?: Transaction,
): Promise<void> => {
  const [row, created] = await SubscriptionInvoiceItem.findOrCreate({
    where: { invoiceId, houseId },
    defaults: { invoiceId, houseId, roomCount, amount },
    ...(transaction === undefined ? {} : { transaction }),
  });

  if (!created) {
    await row.update(
      { roomCount, amount },
      transaction === undefined ? {} : { transaction },
    );
  }
};

export interface AdminInvoiceRow {
  id: number;
  subscriptionId: number;
  kind: string;
  periodStart: string;
  periodEnd: string;
  roomCount: number;
  pricePerRoom: string;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  totalAmount: string;
  status: string;
  dueDate: string;
  paidAt: Date | string | null;
  createdAt: Date | string;
  houseId: number;
  houseName: string;
  landlordId: number;
  landlordName: string;
  landlordPhone: string | null;
}

export const listAdminInvoicesPage = async (query: {
  page: number;
  limit: number;
  status?: string;
  houseId?: number;
  landlordId?: number;
  q?: string;
}): Promise<{ rows: AdminInvoiceRow[]; total: number }> => {
  const clauses: string[] = ['1 = 1'];
  const replacements: Record<string, unknown> = {};

  if (query.status !== undefined) {
    clauses.push('i.status = :status');
    replacements.status = query.status;
  }
  if (query.houseId !== undefined) {
    clauses.push('s.houseId = :houseId');
    replacements.houseId = query.houseId;
  }
  if (query.landlordId !== undefined) {
    clauses.push('s.landlordId = :landlordId');
    replacements.landlordId = query.landlordId;
  }
  const search = query.q?.trim();
  if (search !== undefined && search !== '') {
    clauses.push(
      '(h.name LIKE :q OR u.fullName LIKE :q OR u.phone LIKE :q OR u.email LIKE :q)',
    );
    replacements.q = `%${search}%`;
  }

  const where = clauses.join(' AND ');
  const from = `FROM subscription_invoices i
    JOIN landlord_subscriptions s ON s.id = i.subscriptionId
    JOIN houses h ON h.id = s.houseId
    JOIN users u ON u.id = s.landlordId
    WHERE ${where}`;

  const rows = await sequelize.query<AdminInvoiceRow>(
    `SELECT i.id, i.subscriptionId, i.kind, i.periodStart, i.periodEnd, i.roomCount,
            i.pricePerRoom, i.amount, i.vatPercent, i.vatAmount, i.totalAmount,
            i.status, i.dueDate, i.paidAt, i.createdAt,
            s.houseId, h.name AS houseName,
            s.landlordId, u.fullName AS landlordName, u.phone AS landlordPhone
       ${from}
      ORDER BY i.createdAt DESC, i.id DESC
      LIMIT :limit OFFSET :offset`,
    {
      replacements: {
        ...replacements,
        limit: query.limit,
        offset: (query.page - 1) * query.limit,
      },
      type: QueryTypes.SELECT,
    },
  );

  const countRows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total ${from}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(countRows[0]?.total ?? 0) };
};

export const getPaymentByIdempotencyKey = async (
  idempotencyKey: string,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionPaymentInstance | null> =>
  (await SubscriptionPayment.findOne({
    where: { idempotencyKey },
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionPaymentInstance | null;

export const getPaymentByCode = async (
  paymentCode: string,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionPaymentInstance | null> =>
  (await SubscriptionPayment.findOne({
    where: { paymentCode },
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionPaymentInstance | null;

export const getPendingPaymentByInvoice = async (
  invoiceId: number,
  transaction?: Transaction,
  lock = false,
): Promise<SubscriptionPaymentInstance | null> =>
  (await SubscriptionPayment.findOne({
    where: { invoiceId, status: 'pending' },
    order: [['id', 'DESC']],
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as SubscriptionPaymentInstance | null;

export const expirePendingPaymentsByInvoice = async (
  invoiceId: number,
  now: Date,
  transaction?: Transaction,
): Promise<number> => {
  const [affected] = await SubscriptionPayment.update(
    { status: 'failed' },
    {
      where: {
        invoiceId,
        status: 'pending',
        expiresAt: { [Op.lte]: now },
      },
      ...(transaction === undefined ? {} : { transaction }),
    },
  );

  return affected;
};

export const expirePendingPayments = async (
  now: Date,
  transaction?: Transaction,
): Promise<number> => {
  const [affected] = await SubscriptionPayment.update(
    { status: 'failed' },
    {
      where: {
        status: 'pending',
        expiresAt: { [Op.lte]: now },
      },
      ...(transaction === undefined ? {} : { transaction }),
    },
  );

  return affected;
};

export const listPendingPaymentsPastExpiry = async (
  limit = 50,
): Promise<SubscriptionPaymentInstance[]> =>
  (await SubscriptionPayment.findAll({
    where: {
      status: 'pending',
      expiresAt: { [Op.lt]: new Date() },
    },
    order: [
      ['expiresAt', 'ASC'],
      ['id', 'ASC'],
    ],
    limit,
  })) as SubscriptionPaymentInstance[];

export const insertPayment = async (
  values: SubscriptionPaymentCreationAttributes,
  transaction?: Transaction,
): Promise<SubscriptionPaymentInstance> =>
  (await SubscriptionPayment.create(values, {
    ...(transaction === undefined ? {} : { transaction }),
  })) as SubscriptionPaymentInstance;

export const savePayment = async (
  payment: SubscriptionPaymentInstance,
  values: Partial<SubscriptionPaymentAttributes>,
  transaction?: Transaction,
): Promise<void> => {
  await payment.update(values, {
    ...(transaction === undefined ? {} : { transaction }),
  });
};
