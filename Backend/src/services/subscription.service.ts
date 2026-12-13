import type { Transaction } from 'sequelize';
import Decimal from 'decimal.js';
import { sequelize } from '../config/database';
import { AppSetting, House, Room } from '../models';
import * as repository from '../repositories/subscription.repository';
import { appError } from '../utils/AppError';
import { getVietnamTimeParts } from '../utils/dateTime';
import { formatMoney, toMoney } from '../utils/money';

const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (value: number): string => String(value).padStart(2, '0');

const todayInVietnam = (): string => {
  const { year, month, day } = getVietnamTimeParts(new Date());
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
  const end = formatDateOnly(
    new Date(Date.UTC(year, month, 0)),
  );
  return { start, end };
};

const nextPeriod = (periodEnd: string): { start: string; end: string } => {
  const nextStart = addDays(periodEnd, 1);
  return currentPeriod(nextStart);
};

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
    pricePerRoom: formatMoney(row?.subscriptionPricePerRoom ?? '10000'),
    warnDaysBefore: Math.max(0, Number(row?.subscriptionWarnDaysBefore ?? 3)),
    graceDays: Math.max(0, Number(row?.subscriptionGraceDays ?? 3)),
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
) => ({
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
});

const ensureInvoice = async (
  subscription: repository.SubscriptionInstance,
  settings: Settings,
  transaction: Transaction,
) => {
  const totals = computeInvoiceTotals(subscription.monthlyAmount, settings.vatPercent);
  const existing = await repository.getInvoice(
    subscription.id,
    subscription.currentPeriodStart,
    transaction,
    true,
  );

  if (existing !== null) {
    if (existing.status !== 'paid') {
      await repository.saveInvoice(
        existing,
        {
          roomCount: subscription.roomCount,
          pricePerRoom: subscription.pricePerRoom,
          amount: totals.amount,
          vatPercent: settings.vatPercent,
          vatAmount: totals.vatAmount,
          totalAmount: totals.totalAmount,
        },
        transaction,
      );
    }
    await repository.ensureInvoiceItem(
      existing.id,
      subscription.houseId,
      subscription.roomCount,
      totals.amount,
      transaction,
    );
    return existing;
  }

  const invoice = await repository.createInvoice(
    {
      subscriptionId: subscription.id,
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

  return invoice;
};

const recalculateStatus = async (
  subscription: repository.SubscriptionInstance,
  settings: Settings,
  today: string,
  transaction: Transaction,
): Promise<repository.SubscriptionInstance> => {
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
    const nextTotals = computeInvoiceTotals(subscription.monthlyAmount, settings.vatPercent);
    const nextInvoice = await repository.createInvoice(
      {
        subscriptionId: subscription.id,
        periodStart: next.start,
        periodEnd: next.end,
        roomCount: subscription.roomCount,
        pricePerRoom: subscription.pricePerRoom,
        amount: nextTotals.amount,
        vatPercent: settings.vatPercent,
        vatAmount: nextTotals.vatAmount,
        totalAmount: nextTotals.totalAmount,
        status: 'pending',
        dueDate: next.end,
      },
      transaction,
    );
    await repository.ensureInvoiceItem(
      nextInvoice.id,
      subscription.houseId,
      subscription.roomCount,
      nextTotals.amount,
      transaction,
    );
  }

  const invoice = await ensureInvoice(subscription, settings, transaction);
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
    }
    return subscription;
  }

  if (today >= warnFrom && subscription.status !== 'warning') {
    await repository.saveSubscription(
      subscription,
      { status: 'warning', lockedAt: null },
      transaction,
    );
  }

  return subscription;
};

const syncHouse = async (
  houseId: number,
  settings: Settings,
  today: string,
): Promise<boolean> => {
  const house = (await House.findByPk(houseId, {
    attributes: ['id', 'landlordId'],
  })) as { id: number; landlordId: number } | null;

  if (house === null) return false;

  const roomCount = await Room.count({ where: { houseId } });

  if (roomCount === 0) return false;

  const monthlyAmount = formatMoney(
    toMoney(settings.pricePerRoom).mul(roomCount),
  );

  await sequelize.transaction(async (transaction) => {
    let subscription = await repository.getSubscriptionByHouseId(
      houseId,
      transaction,
      true,
    );

    if (subscription === null) {
      const period = currentPeriod(today);
      subscription = await repository.createSubscription(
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
      const changes: Partial<{
        landlordId: number;
        pricePerRoom: string;
        roomCount: number;
        monthlyAmount: string;
        warnDaysBefore: number;
        graceDays: number;
      }> = {};

      if (subscription.landlordId !== house.landlordId) {
        changes.landlordId = house.landlordId;
      }
      if (!toMoney(subscription.pricePerRoom).equals(settings.pricePerRoom)) {
        changes.pricePerRoom = settings.pricePerRoom;
      }
      if (subscription.roomCount !== roomCount) {
        changes.roomCount = roomCount;
      }
      if (!toMoney(subscription.monthlyAmount).equals(monthlyAmount)) {
        changes.monthlyAmount = monthlyAmount;
      }
      if (subscription.warnDaysBefore !== settings.warnDaysBefore) {
        changes.warnDaysBefore = settings.warnDaysBefore;
      }
      if (subscription.graceDays !== settings.graceDays) {
        changes.graceDays = settings.graceDays;
      }

      if (Object.keys(changes).length > 0) {
        await repository.saveSubscription(subscription, changes, transaction);
      }
    }

    await recalculateStatus(subscription, settings, today, transaction);
  });

  return true;
};

export const syncSubscriptions = async (houseId?: number) => {
  const settings = await loadSettings();
  const today = todayInVietnam();

  if (houseId !== undefined) {
    const synced = await syncHouse(houseId, settings, today);
    return { synced: synced ? 1 : 0 };
  }

  const houses = (await House.findAll({
    attributes: ['id'],
  })) as unknown as Array<{ id: number }>;

  let synced = 0;

  for (const house of houses) {
    if (await syncHouse(house.id, settings, today)) {
      synced += 1;
    }
  }

  return { synced };
};

export const listLandlordSubscriptions = async (
  landlordId: number,
  houseIds?: number[],
) => {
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
}) => {
  const { rows, count } = await repository.listSubscriptionsPage(query);
  return {
    items: await Promise.all(
      rows.map((subscription) => serializeSubscription(subscription, false)),
    ),
    total: count,
  };
};

export const getAdminSubscription = async (subscriptionId: number) => {
  const subscription = await repository.getSubscriptionById(subscriptionId);

  if (subscription === null) {
    throw appError('SUBSCRIPTION_NOT_FOUND');
  }

  return serializeSubscription(subscription, true);
};

export const listAdminSubscriptionInvoices = async (query: {
  page: number;
  limit: number;
  status?: string;
  houseId?: number;
  landlordId?: number;
}) => {
  const { rows, total } = await repository.listAdminInvoicesPage(query);
  return {
    items: rows.map((row) => ({
      id: row.id,
      subscriptionId: row.subscriptionId,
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
