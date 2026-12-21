import { UniqueConstraintError, type Transaction } from 'sequelize';
import Decimal from 'decimal.js';
import { AppSetting, House, Room, User } from '../models';
import type { LandlordSubscriptionAttributes } from '../models';
import * as repository from '../repositories/subscription.repository';
import { appError } from '../utils/AppError';
import { getVietnamTimeParts } from '../utils/dateTime';
import { logger } from '../utils/logger';
import { formatMoney, formatVnd, toMoney } from '../utils/money';
import { withTransactionRetry } from '../utils/transaction';
import { notify } from './notification.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PRICE_PER_ROOM = '10000';
const DEFAULT_WARN_DAYS_BEFORE = 3;
const DEFAULT_GRACE_DAYS = 7;
const INVOICE_RELATED_TYPE = 'subscription_invoice';
const SUBSCRIPTION_RELATED_TYPE = 'landlord_subscription';

const pad = (value: number): string => String(value).padStart(2, '0');

const toTodayInVietnam = (now: Date): string => {
  const { year, month, day } = getVietnamTimeParts(now);
  return `${year}-${pad(month)}-${pad(day)}`;
};

const parseDateOnly = (value: string): Date =>
  new Date(`${value.slice(0, 10)}T00:00:00Z`);

const formatDateOnly = (value: Date): string => value.toISOString().slice(0, 10);

const addDays = (value: string, days: number): string =>
  formatDateOnly(new Date(parseDateOnly(value).getTime() + days * DAY_MS));

const currentPeriod = (today: string): { start: string; end: string } => {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const start = `${year}-${pad(month)}-01`;
  const end = formatDateOnly(new Date(Date.UTC(year, month, 0)));
  return { start, end };
};

const activationPeriod = (today: string): { start: string; end: string } => {
  const end = currentPeriod(today).end;
  return { start: today, end };
};

const nextPeriod = (periodEnd: string): { start: string; end: string } => {
  const nextStart = addDays(periodEnd, 1);
  return currentPeriod(nextStart);
};

const daysInMonth = (dateOnly: string): number => {
  const year = Number(dateOnly.slice(0, 4));
  const month = Number(dateOnly.slice(5, 7));
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

const daysInclusive = (start: string, end: string): number =>
  Math.max(
    1,
    Math.round((parseDateOnly(end).getTime() - parseDateOnly(start).getTime()) / DAY_MS) + 1,
  );

const proratedAmount = (
  monthlyAmount: string,
  periodStart: string,
  periodEnd: string,
): string => {
  const monthDays = daysInMonth(periodStart);
  const billableDays = Math.min(monthDays, daysInclusive(periodStart, periodEnd));
  const amount = toMoney(monthlyAmount)
    .times(billableDays)
    .div(monthDays)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  return formatMoney(amount);
};

const monthLabelOf = (dateOnly: string): string =>
  `${pad(Number(dateOnly.slice(5, 7)))}/${dateOnly.slice(0, 4)}`;

interface Settings {
  pricePerRoom: string;
  warnDaysBefore: number;
  graceDays: number;
  vatPercent: string;
}

const loadSettings = async (): Promise<Settings> => {
  const row = (await AppSetting.findByPk(1, {
    attributes: [
      'subscriptionPricePerRoom',
      'subscriptionWarnDaysBefore',
      'subscriptionGraceDays',
      'vatPercent',
    ],
  })) as unknown as
    | {
        subscriptionPricePerRoom: string | null;
        subscriptionWarnDaysBefore: number | null;
        subscriptionGraceDays: number | null;
        vatPercent: string | null;
      }
    | null;

  return {
    pricePerRoom: formatMoney(row?.subscriptionPricePerRoom ?? DEFAULT_PRICE_PER_ROOM),
    warnDaysBefore: Math.max(0, Number(row?.subscriptionWarnDaysBefore ?? DEFAULT_WARN_DAYS_BEFORE)),
    graceDays: Math.max(0, Number(row?.subscriptionGraceDays ?? DEFAULT_GRACE_DAYS)),
    vatPercent: formatMoney(row?.vatPercent ?? '0'),
  };
};

const computeInvoiceTotals = (
  amount: string,
  vatPercent: string,
): { amount: string; vatAmount: string; totalAmount: string } => {
  const base = toMoney(amount);
  const vat = base
    .times(toMoney(vatPercent))
    .div(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    amount: formatMoney(base),
    vatAmount: formatMoney(vat),
    totalAmount: formatMoney(base.plus(vat)),
  };
};

const serializeInvoice = (invoice: repository.SubscriptionInvoiceInstance) => ({
  id: invoice.id,
  subscriptionId: invoice.subscriptionId,
  kind: invoice.kind,
  periodStart: invoice.periodStart,
  periodEnd: invoice.periodEnd,
  roomCount: invoice.roomCount,
  pricePerRoom: invoice.pricePerRoom,
  amount: invoice.amount,
  vatPercent: invoice.vatPercent,
  vatAmount: invoice.vatAmount,
  totalAmount: invoice.totalAmount,
  status: invoice.status,
  dueDate: invoice.dueDate,
  paidAt: invoice.paidAt,
  createdAt: invoice.createdAt,
});

const serializeSubscription = async (
  subscription: repository.SubscriptionInstance,
  withInvoices = false,
  withIdentity = false,
) => {
  const base = {
    id: subscription.id,
    houseId: subscription.houseId,
    landlordId: subscription.landlordId,
    pricePerRoom: subscription.pricePerRoom,
    roomCount: subscription.roomCount,
    monthlyAmount: subscription.monthlyAmount,
    status: subscription.status,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    nextDueDate: subscription.nextDueDate,
    warnDaysBefore: subscription.warnDaysBefore,
    graceDays: subscription.graceDays,
    lockedAt: subscription.lockedAt,
    invoices: withInvoices
      ? (await repository.listInvoices(subscription.id)).map(serializeInvoice)
      : undefined,
  };

  if (!withIdentity) return base;

  const [house, landlord] = await Promise.all([
    House.findByPk(subscription.houseId, { attributes: ['id', 'name'] }),
    User.findByPk(subscription.landlordId, {
      attributes: ['id', 'fullName', 'phone'],
    }),
  ]);

  return {
    ...base,
    house:
      house === null
        ? null
        : {
            id: Number(house.getDataValue('id')),
            name: house.getDataValue('name') as string,
          },
    landlord:
      landlord === null
        ? null
        : {
            id: Number(landlord.getDataValue('id')),
            fullName: landlord.getDataValue('fullName') as string,
            phone: (landlord.getDataValue('phone') as string | null) ?? null,
          },
  };
};

const notifySubscriptionEvent = async (
  subscription: repository.SubscriptionInstance,
  transaction: Transaction,
  event: 'created' | 'warning' | 'locked' | 'paid',
  invoice?: repository.SubscriptionInvoiceInstance,
): Promise<void> => {
  const type = 'payment' as const;
  const channels = ['in_app', 'push'] as const;

  if (event === 'created' && invoice !== undefined) {
    const monthLabel = monthLabelOf(invoice.periodStart);
    const isAdjustment = invoice.kind === 'adjustment';
    await notify(
      subscription.landlordId,
      type,
      `${isAdjustment ? 'Hóa đơn phí quản lý bổ sung' : 'Hóa đơn phí quản lý'} tháng ${monthLabel}`,
      `${isAdjustment ? 'Hóa đơn bổ sung' : 'Hóa đơn'} kỳ ${invoice.periodStart} - ${invoice.periodEnd}: ${formatVnd(invoice.totalAmount)}, hạn thanh toán ${invoice.dueDate}.`,
      INVOICE_RELATED_TYPE,
      invoice.id,
      [...channels],
      { transaction },
    );
    return;
  }

  if (event === 'warning' && invoice !== undefined) {
    const monthLabel = monthLabelOf(invoice.periodStart);
    await notify(
      subscription.landlordId,
      type,
      'Phí quản lý sắp đến hạn thanh toán',
      `Hóa đơn phí quản lý tháng ${monthLabel} (${formatVnd(invoice.totalAmount)}) sẽ đến hạn ngày ${invoice.dueDate}. Vui lòng thanh toán để tránh bị tạm khóa.`,
      INVOICE_RELATED_TYPE,
      invoice.id,
      [...channels],
      { transaction },
    );
    return;
  }

  if (event === 'locked' && invoice !== undefined) {
    const monthLabel = monthLabelOf(invoice.periodStart);
    await notify(
      subscription.landlordId,
      type,
      'Phí quản lý quá hạn - tạm khóa nhà',
      `Hóa đơn phí quản lý tháng ${monthLabel} (${formatVnd(invoice.totalAmount)}) đã quá hạn ${subscription.graceDays} ngày. Một số thao tác cấu hình nhà đang bị tạm khóa cho đến khi thanh toán.`,
      INVOICE_RELATED_TYPE,
      invoice.id,
      [...channels],
      { transaction },
    );
    return;
  }

  if (event === 'paid' && invoice !== undefined) {
    const monthLabel = monthLabelOf(invoice.periodStart);
    await notify(
      subscription.landlordId,
      type,
      'Đã thanh toán phí quản lý',
      `Đã ghi nhận thanh toán ${formatVnd(invoice.totalAmount)} cho hóa đơn tháng ${monthLabel}. Gói quản lý đã hoạt động trở lại.`,
      INVOICE_RELATED_TYPE,
      invoice.id,
      [...channels],
      { transaction },
    );
  }
};

const deactivateSubscription = async (
  subscription: repository.SubscriptionInstance,
  transaction: Transaction,
): Promise<void> => {
  const wasCanceled = subscription.status === 'canceled';

  await repository.cancelOpenInvoices(subscription.id, transaction);
  await repository.cancelPendingPayments(subscription.id, transaction);

  const needsSave =
    subscription.status !== 'canceled' ||
    subscription.roomCount !== 0 ||
    !toMoney(subscription.monthlyAmount).equals(0) ||
    subscription.lockedAt !== null;

  if (needsSave) {
    await repository.saveSubscription(
      subscription,
      {
        status: 'canceled',
        roomCount: 0,
        monthlyAmount: '0.00',
        lockedAt: null,
      },
      transaction,
    );
  }

  if (!wasCanceled) {
    await notify(
      subscription.landlordId,
      'payment',
      'Tạm dừng phí quản lý',
      'Nhà hiện không còn phòng quản lý nên phí quản lý đã tạm dừng. Phí sẽ được tính lại khi bạn thêm phòng mới.',
      SUBSCRIPTION_RELATED_TYPE,
      subscription.id,
      ['in_app', 'push'],
      { transaction },
    );
  }
};

interface EnsureInvoiceResult {
  invoice: repository.SubscriptionInvoiceInstance;
  created: boolean;
  reopened: boolean;
}

const syncPaidPeriodAdjustments = async (
  subscription: repository.SubscriptionInstance,
  settings: Settings,
  paidInvoice: repository.SubscriptionInvoiceInstance,
  today: string,
  transaction: Transaction,
): Promise<void> => {
  if (today > subscription.currentPeriodEnd) return;

  const adjustments = await repository.listActiveAdjustmentInvoices(
    subscription.id,
    transaction,
  );
  const coveredRooms = adjustments
    .filter(
      (invoice) =>
        invoice.periodStart >= subscription.currentPeriodStart &&
        invoice.periodStart <= subscription.currentPeriodEnd,
    )
    .reduce((total, invoice) => total + invoice.roomCount, paidInvoice.roomCount);

  if (subscription.roomCount <= coveredRooms) return;

  const extraRooms = subscription.roomCount - coveredRooms;
  const existing = await repository.getAdjustmentInvoice(
    subscription.id,
    today,
    transaction,
    true,
  );

  if (existing !== null && existing.status === 'paid') return;

  const roomCount = (existing?.roomCount ?? 0) + extraRooms;
  const extraMonthlyAmount = formatMoney(
    toMoney(subscription.pricePerRoom).mul(roomCount),
  );
  const amount = proratedAmount(
    extraMonthlyAmount,
    today,
    subscription.currentPeriodEnd,
  );
  const totals = computeInvoiceTotals(amount, settings.vatPercent);

  if (existing !== null) {
    await repository.saveInvoice(
      existing,
      {
        ...(existing.status === 'canceled'
          ? { status: 'pending', dueDate: subscription.nextDueDate, paidAt: null }
          : {}),
        roomCount,
        pricePerRoom: subscription.pricePerRoom,
        amount: totals.amount,
        vatPercent: settings.vatPercent,
        vatAmount: totals.vatAmount,
        totalAmount: totals.totalAmount,
      },
      transaction,
    );
    await repository.ensureInvoiceItem(
      existing.id,
      subscription.houseId,
      roomCount,
      totals.amount,
      transaction,
    );
    return;
  }

  const invoice = await repository.createInvoice(
    {
      subscriptionId: subscription.id,
      kind: 'adjustment',
      periodStart: today,
      periodEnd: subscription.currentPeriodEnd,
      roomCount,
      pricePerRoom: subscription.pricePerRoom,
      amount: totals.amount,
      vatPercent: settings.vatPercent,
      vatAmount: totals.vatAmount,
      totalAmount: totals.totalAmount,
      status: 'pending',
      dueDate: subscription.nextDueDate,
    },
    transaction,
  );
  await repository.ensureInvoiceItem(
    invoice.id,
    subscription.houseId,
    roomCount,
    totals.amount,
    transaction,
  );
  await notifySubscriptionEvent(subscription, transaction, 'created', invoice);
};

const ensureInvoice = async (
  subscription: repository.SubscriptionInstance,
  settings: Settings,
  today: string,
  transaction: Transaction,
): Promise<EnsureInvoiceResult> => {
  const amount = proratedAmount(
    subscription.monthlyAmount,
    subscription.currentPeriodStart,
    subscription.currentPeriodEnd,
  );
  const totals = computeInvoiceTotals(amount, settings.vatPercent);
  const existing = await repository.getInvoice(
    subscription.id,
    subscription.currentPeriodStart,
    transaction,
    true,
  );

  if (existing !== null) {
    if (existing.status === 'paid') {
      await syncPaidPeriodAdjustments(
        subscription,
        settings,
        existing,
        today,
        transaction,
      );
      return { invoice: existing, created: false, reopened: false };
    }

    const reopened = existing.status === 'canceled';
    await repository.saveInvoice(
      existing,
      {
        ...(reopened
          ? { status: 'pending', dueDate: subscription.nextDueDate, paidAt: null }
          : {}),
        roomCount: subscription.roomCount,
        pricePerRoom: subscription.pricePerRoom,
        amount: totals.amount,
        vatPercent: settings.vatPercent,
        vatAmount: totals.vatAmount,
        totalAmount: totals.totalAmount,
      },
      transaction,
    );
    await repository.ensureInvoiceItem(
      existing.id,
      subscription.houseId,
      subscription.roomCount,
      totals.amount,
      transaction,
    );
    return { invoice: existing, created: false, reopened };
  }

  const invoice = await repository.createInvoice(
    {
      subscriptionId: subscription.id,
      kind: 'regular',
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      roomCount: subscription.roomCount,
      pricePerRoom: subscription.pricePerRoom,
      amount: totals.amount,
      vatPercent: settings.vatPercent,
      vatAmount: totals.vatAmount,
      totalAmount: totals.totalAmount,
      status: 'pending',
      dueDate: subscription.nextDueDate,
    },
    transaction,
  );

  await repository.ensureInvoiceItem(
    invoice.id,
    subscription.houseId,
    subscription.roomCount,
    totals.amount,
    transaction,
  );

  return { invoice, created: true, reopened: false };
};

const recalculateStatus = async (
  subscription: repository.SubscriptionInstance,
  settings: Settings,
  today: string,
  transaction: Transaction,
): Promise<repository.SubscriptionInstance> => {
  const previousStatus = subscription.status;

  for (let guard = 0; guard < 24; guard += 1) {
    if (today <= subscription.currentPeriodEnd) break;

    const invoice = await repository.getInvoice(
      subscription.id,
      subscription.currentPeriodStart,
      transaction,
      true,
    );

    if (invoice === null || invoice.status !== 'paid') break;

    const next = nextPeriod(subscription.currentPeriodEnd);
    await repository.saveSubscription(
      subscription,
      {
        currentPeriodStart: next.start,
        currentPeriodEnd: next.end,
        nextDueDate: next.end,
      },
      transaction,
    );
  }

  const { invoice, created, reopened } = await ensureInvoice(
    subscription,
    settings,
    today,
    transaction,
  );

  if (created || reopened) {
    await notifySubscriptionEvent(subscription, transaction, 'created', invoice);
  }

  const graceDeadline = addDays(invoice.dueDate, settings.graceDays);
  const warnFrom = addDays(invoice.dueDate, -settings.warnDaysBefore);

  if (invoice.status === 'paid') {
    if (subscription.status !== 'active' || subscription.lockedAt !== null) {
      await repository.saveSubscription(
        subscription,
        { status: 'active', lockedAt: null },
        transaction,
      );
    }
    if (previousStatus === 'locked' || previousStatus === 'warning') {
      await notifySubscriptionEvent(subscription, transaction, 'paid', invoice);
    }
    return subscription;
  }

  if (today > graceDeadline) {
    if (invoice.status !== 'overdue') {
      await repository.saveInvoice(invoice, { status: 'overdue' }, transaction);
    }
    if (subscription.status !== 'locked') {
      await repository.saveSubscription(
        subscription,
        { status: 'locked', lockedAt: new Date() },
        transaction,
      );
      await notifySubscriptionEvent(subscription, transaction, 'locked', invoice);
    }
    return subscription;
  }

  if (today >= warnFrom) {
    if (subscription.status !== 'warning') {
      await repository.saveSubscription(
        subscription,
        { status: 'warning', lockedAt: null },
        transaction,
      );
      if (previousStatus === 'active') {
        await notifySubscriptionEvent(subscription, transaction, 'warning', invoice);
      }
    }
    return subscription;
  }

  if (subscription.status !== 'active' || subscription.lockedAt !== null) {
    await repository.saveSubscription(
      subscription,
      { status: 'active', lockedAt: null },
      transaction,
    );
  }

  return subscription;
};

const syncHouseTransaction = async (
  houseId: number,
  settings: Settings,
  today: string,
): Promise<boolean> =>
  withTransactionRetry(async (transaction) => {
    const house = (await House.findByPk(houseId, {
      attributes: ['id', 'landlordId'],
      transaction,
    })) as { id: number; landlordId: number } | null;

    const subscription = await repository.getSubscriptionByHouseId(
      houseId,
      transaction,
      true,
    );

    if (house === null) {
      if (subscription === null) return false;
      await deactivateSubscription(subscription, transaction);
      return true;
    }

    const roomCount = await Room.count({ where: { houseId }, transaction });

    if (roomCount === 0) {
      if (subscription === null) return false;
      await deactivateSubscription(subscription, transaction);
      return true;
    }

    const monthlyAmount = formatMoney(toMoney(settings.pricePerRoom).mul(roomCount));
    let current = subscription;

    if (current === null) {
      const period = activationPeriod(today);
      current = await repository.createSubscription(
        {
          houseId,
          landlordId: house.landlordId,
          pricePerRoom: settings.pricePerRoom,
          roomCount,
          monthlyAmount,
          status: 'active',
          currentPeriodStart: period.start,
          currentPeriodEnd: period.end,
          nextDueDate: period.end,
          warnDaysBefore: settings.warnDaysBefore,
          graceDays: settings.graceDays,
          lockedAt: null,
        },
        transaction,
      );
    } else {
      const changes: Partial<LandlordSubscriptionAttributes> = {};

      if (current.landlordId !== house.landlordId) {
        changes.landlordId = house.landlordId;
      }
      if (!toMoney(current.pricePerRoom).equals(settings.pricePerRoom)) {
        changes.pricePerRoom = settings.pricePerRoom;
      }
      if (current.roomCount !== roomCount) {
        changes.roomCount = roomCount;
      }
      if (!toMoney(current.monthlyAmount).equals(monthlyAmount)) {
        changes.monthlyAmount = monthlyAmount;
      }
      if (current.warnDaysBefore !== settings.warnDaysBefore) {
        changes.warnDaysBefore = settings.warnDaysBefore;
      }
      if (current.graceDays !== settings.graceDays) {
        changes.graceDays = settings.graceDays;
      }
      if (current.status === 'canceled') {
        const period = activationPeriod(today);
        changes.status = 'active';
        changes.lockedAt = null;
        changes.currentPeriodStart = period.start;
        changes.currentPeriodEnd = period.end;
        changes.nextDueDate = period.end;
      }

      if (Object.keys(changes).length > 0) {
        await repository.saveSubscription(current, changes, transaction);
      }
    }

    await recalculateStatus(current, settings, today, transaction);
    return true;
  });

const syncHouse = async (
  houseId: number,
  settings: Settings,
  today: string,
): Promise<boolean> => {
  try {
    return await syncHouseTransaction(houseId, settings, today);
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      return syncHouseTransaction(houseId, settings, today);
    }
    throw error;
  }
};

const syncHouseIdsBestEffort = async (
  houseIds: Iterable<number>,
  settings: Settings,
  today: string,
): Promise<{ synced: number }> => {
  let synced = 0;

  for (const houseId of new Set(houseIds)) {
    try {
      if (await syncHouse(houseId, settings, today)) {
        synced += 1;
      }
    } catch (error) {
      logger.error('subscription_sync_failed', {
        operation: 'subscription_sync',
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
    }
  }

  return { synced };
};

export const syncSubscriptions = async (houseId?: number, now: Date = new Date()) => {
  const settings = await loadSettings();
  const today = toTodayInVietnam(now);

  if (houseId !== undefined) {
    const synced = await syncHouse(houseId, settings, today);
    return { synced: synced ? 1 : 0 };
  }

  const houses = (await House.findAll({
    attributes: ['id'],
  })) as unknown as Array<{ id: number }>;
  const subscriptionHouseIds = await repository.listSubscriptionHouseIds();
  const houseIds = [
    ...houses.map((house) => Number(house.id)),
    ...subscriptionHouseIds,
  ];

  return syncHouseIdsBestEffort(houseIds, settings, today);
};

export const syncLandlordSubscriptions = async (
  landlordId: number,
  now: Date = new Date(),
) => {
  const settings = await loadSettings();
  const today = toTodayInVietnam(now);
  const houses = (await House.findAll({
    where: { landlordId },
    attributes: ['id'],
  })) as unknown as Array<{ id: number }>;
  const subscriptionHouseIds =
    await repository.listSubscriptionHouseIdsByLandlord(landlordId);

  return syncHouseIdsBestEffort(
    [...houses.map((house) => Number(house.id)), ...subscriptionHouseIds],
    settings,
    today,
  );
};

export const getSubscriptionPricing = async () => {
  const settings = await loadSettings();
  return {
    pricePerRoom: settings.pricePerRoom,
    vatPercent: settings.vatPercent,
    warnDaysBefore: settings.warnDaysBefore,
    graceDays: settings.graceDays,
  };
};

export const listLandlordSubscriptions = async (
  landlordId: number,
  houseIds?: number[],
) => {
  try {
    await syncLandlordSubscriptions(landlordId);
  } catch (error) {
    logger.warn('subscription_lazy_sync_failed', {
      operation: 'subscription_lazy_sync',
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
  }

  const subscriptions = await repository.listSubscriptionsByLandlord(
    landlordId,
    houseIds,
  );
  return Promise.all(
    subscriptions.map((subscription) => serializeSubscription(subscription, true)),
  );
};

export const getLandlordSubscription = async (
  landlordId: number,
  houseId: number,
) => {
  const existing = await repository.getSubscriptionByHouseId(houseId);

  if (existing !== null && existing.landlordId !== landlordId) {
    throw appError('SUBSCRIPTION_NOT_FOUND');
  }

  if (existing === null) {
    const house = (await House.findByPk(houseId, {
      attributes: ['id', 'landlordId'],
    })) as { id: number; landlordId: number } | null;

    if (house === null || house.landlordId !== landlordId) {
      throw appError('SUBSCRIPTION_NOT_FOUND');
    }
  }

  try {
    await syncSubscriptions(houseId);
  } catch (error) {
    logger.warn('subscription_lazy_sync_failed', {
      operation: 'subscription_lazy_sync',
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
  }

  const subscription = await repository.getSubscriptionByHouseId(houseId);

  if (subscription === null || subscription.landlordId !== landlordId) {
    throw appError('SUBSCRIPTION_NOT_FOUND');
  }

  return serializeSubscription(subscription, true);
};

export const listAdminSubscriptions = async (query: {
  page: number;
  limit: number;
  status?: string;
  q?: string;
}) => {
  const { rows, total } = await repository.listAdminSubscriptionsPage(query);

  return {
    items: rows.map((row) => ({
      id: row.id,
      houseId: row.houseId,
      landlordId: row.landlordId,
      pricePerRoom: row.pricePerRoom,
      roomCount: row.roomCount,
      monthlyAmount: row.monthlyAmount,
      status: row.status,
      currentPeriodStart: row.currentPeriodStart,
      currentPeriodEnd: row.currentPeriodEnd,
      nextDueDate: row.nextDueDate,
      warnDaysBefore: row.warnDaysBefore,
      graceDays: row.graceDays,
      lockedAt: row.lockedAt,
      house:
        row.houseName === null
          ? null
          : { id: row.houseId, name: row.houseName },
      landlord:
        row.landlordName === null
          ? null
          : {
              id: row.landlordId,
              fullName: row.landlordName,
              phone: row.landlordPhone,
            },
    })),
    total,
  };
};

export const getAdminSubscription = async (subscriptionId: number) => {
  const subscription = await repository.getSubscriptionById(subscriptionId);

  if (subscription === null) {
    throw appError('SUBSCRIPTION_NOT_FOUND');
  }

  return serializeSubscription(subscription, true, true);
};

export const listAdminSubscriptionInvoices = async (query: {
  page: number;
  limit: number;
  status?: string;
  houseId?: number;
  landlordId?: number;
  q?: string;
}) => {
  const { rows, total } = await repository.listAdminInvoicesPage(query);
  return {
    items: rows.map((row) => ({
      id: row.id,
      subscriptionId: row.subscriptionId,
      kind: row.kind,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      roomCount: row.roomCount,
      pricePerRoom: row.pricePerRoom,
      amount: row.amount,
      vatPercent: row.vatPercent,
      vatAmount: row.vatAmount,
      totalAmount: row.totalAmount,
      status: row.status,
      dueDate: row.dueDate,
      paidAt: row.paidAt,
      createdAt: row.createdAt,
      house: { id: row.houseId, name: row.houseName },
      landlord: {
        id: row.landlordId,
        fullName: row.landlordName,
        phone: row.landlordPhone,
      },
    })),
    total,
  };
};

export const assertHouseSubscriptionWritable = async (
  houseId: number,
): Promise<void> => {
  const subscription = await repository.getSubscriptionByHouseId(houseId);

  if (subscription !== null && subscription.status === 'locked') {
    throw appError('SUBSCRIPTION_LOCKED', {
      details: { houseId, subscriptionId: subscription.id },
    });
  }
};

export const isHouseSubscriptionLocked = async (
  houseId: number,
): Promise<boolean> => {
  const subscription = await repository.getSubscriptionByHouseId(houseId);
  return subscription?.status === 'locked';
};
