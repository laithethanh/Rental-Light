import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  assertHouseSubscriptionWritable,
  getSubscriptionPricing,
  isHouseSubscriptionLocked,
  listLandlordSubscriptions,
  syncSubscriptions,
} from '../../services/subscription.service';
import { resetDatabase } from '../helpers/database';
import { createHouse, createRoom, createUser, updateRow } from '../helpers/factories';

interface SubscriptionRow {
  id: number;
  roomCount: number;
  pricePerRoom: string;
  monthlyAmount: string;
  status: string;
  lockedAt: Date | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  nextDueDate: string;
}

interface InvoiceRow {
  id: number;
  kind: string;
  roomCount: number;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  totalAmount: string;
  status: string;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
}

const FULL_MONTH_NOW = new Date('2026-03-01T00:00:00Z');

const daysFromToday = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const getSubscription = async (houseId: number): Promise<SubscriptionRow> => {
  const rows = await sequelize.query<SubscriptionRow>(
    `SELECT id, roomCount, pricePerRoom, monthlyAmount, status, lockedAt,
            currentPeriodStart, currentPeriodEnd, nextDueDate
       FROM landlord_subscriptions WHERE houseId = ?`,
    { replacements: [houseId], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Subscription for house ${houseId} not found`);
  return row;
};

const getInvoice = async (subscriptionId: number): Promise<InvoiceRow> => {
  const rows = await sequelize.query<InvoiceRow>(
    `SELECT id, kind, roomCount, amount, vatPercent, vatAmount, totalAmount, status, dueDate,
            periodStart, periodEnd
       FROM subscription_invoices WHERE subscriptionId = ? ORDER BY id ASC LIMIT 1`,
    { replacements: [subscriptionId], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Invoice for subscription ${subscriptionId} not found`);
  return row;
};

const getInvoices = async (subscriptionId: number): Promise<InvoiceRow[]> =>
  sequelize.query<InvoiceRow>(
    `SELECT id, kind, roomCount, amount, vatPercent, vatAmount, totalAmount, status, dueDate,
            periodStart, periodEnd
       FROM subscription_invoices WHERE subscriptionId = ? ORDER BY id ASC`,
    { replacements: [subscriptionId], type: QueryTypes.SELECT },
  );

const countRows = async (sql: string, replacements: unknown[]): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });
  return Number(rows[0]?.total ?? 0);
};

const countNotifications = async (
  userId: number,
  title?: string,
): Promise<number> =>
  title === undefined
    ? countRows('SELECT COUNT(*) AS total FROM notifications WHERE userId = ?', [userId])
    : countRows(
        'SELECT COUNT(*) AS total FROM notifications WHERE userId = ? AND title = ?',
        [userId, title],
      );

const createHouseWithRooms = async (roomCount: number) => {
  const landlordId = await createUser(sequelize);
  const houseId = await createHouse(sequelize, landlordId);
  const roomIds: number[] = [];
  for (let i = 0; i < roomCount; i += 1) {
    roomIds.push(await createRoom(sequelize, houseId));
  }
  return { landlordId, houseId, roomIds };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('landlord subscription billing', () => {
  it('creates a subscription and a VAT invoice for a house', async () => {
    const { landlordId, houseId } = await createHouseWithRooms(2);

    await expect(syncSubscriptions(houseId, FULL_MONTH_NOW)).resolves.toEqual({ synced: 1 });

    const subscription = await getSubscription(houseId);
    expect(subscription.roomCount).toBe(2);
    expect(subscription.pricePerRoom).toBe('10000.00');
    expect(subscription.monthlyAmount).toBe('20000.00');
    expect(subscription.status).toBe('active');
    expect(subscription.currentPeriodStart).toBe('2026-03-01');
    expect(subscription.currentPeriodEnd).toBe('2026-03-31');
    expect(subscription.nextDueDate).toBe('2026-03-31');

    const invoice = await getInvoice(subscription.id);
    expect(invoice.roomCount).toBe(2);
    expect(invoice.amount).toBe('20000.00');
    expect(invoice.vatPercent).toBe('8.00');
    expect(invoice.vatAmount).toBe('1600.00');
    expect(invoice.totalAmount).toBe('21600.00');
    expect(invoice.status).toBe('pending');
    expect(invoice.dueDate).toBe('2026-03-31');

    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM subscription_invoice_items WHERE invoiceId = ?',
        [invoice.id],
      ),
    ).toBe(1);
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM subscription_invoice_items WHERE invoiceId = ? AND houseId = ? AND roomCount = 2',
        [invoice.id, houseId],
      ),
    ).toBe(1);

    expect(await countNotifications(landlordId, 'Hóa đơn phí quản lý tháng 03/2026')).toBe(1);
  });

  it('prorates the first invoice by the remaining days of the month', async () => {
    const { landlordId, houseId } = await createHouseWithRooms(1);
    const midMonth = new Date('2026-03-16T00:00:00Z');

    await syncSubscriptions(houseId, midMonth);

    const subscription = await getSubscription(houseId);
    expect(subscription.monthlyAmount).toBe('10000.00');
    expect(subscription.currentPeriodStart).toBe('2026-03-16');
    expect(subscription.currentPeriodEnd).toBe('2026-03-31');
    expect(subscription.nextDueDate).toBe('2026-03-31');

    const invoice = await getInvoice(subscription.id);
    expect(invoice.periodStart).toBe('2026-03-16');
    expect(invoice.periodEnd).toBe('2026-03-31');
    expect(invoice.amount).toBe('5161.00');
    expect(invoice.vatAmount).toBe('412.88');
    expect(invoice.totalAmount).toBe('5573.88');
    expect(invoice.dueDate).toBe('2026-03-31');
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM subscription_invoice_items WHERE invoiceId = ? AND amount = ?',
        [invoice.id, '5161.00'],
      ),
    ).toBe(1);
    expect(await countNotifications(landlordId, 'Hóa đơn phí quản lý tháng 03/2026')).toBe(1);
  });

  it('prorates a fresh invoice from the reactivation day after rooms return within the month', async () => {
    const { houseId, roomIds } = await createHouseWithRooms(1);
    await syncSubscriptions(houseId, FULL_MONTH_NOW);

    const first = await getInvoice((await getSubscription(houseId)).id);
    expect(first.kind).toBe('regular');
    expect(first.periodStart).toBe('2026-03-01');

    await updateRow(sequelize, 'rooms', roomIds[0] as number, { deletedAt: new Date() });
    await syncSubscriptions(houseId, new Date('2026-03-05T00:00:00Z'));

    const canceled = await getSubscription(houseId);
    expect(canceled.status).toBe('canceled');

    await createRoom(sequelize, houseId);
    await syncSubscriptions(houseId, new Date('2026-03-20T00:00:00Z'));

    const reactivated = await getSubscription(houseId);
    expect(reactivated.status).toBe('active');
    expect(reactivated.currentPeriodStart).toBe('2026-03-20');
    expect(reactivated.currentPeriodEnd).toBe('2026-03-31');
    expect(reactivated.nextDueDate).toBe('2026-03-31');

    const invoices = await getInvoices(reactivated.id);
    expect(invoices).toHaveLength(2);
    expect(invoices[0]?.status).toBe('canceled');
    expect(invoices[1]).toMatchObject({
      kind: 'regular',
      periodStart: '2026-03-20',
      periodEnd: '2026-03-31',
      roomCount: 1,
      amount: '3871.00',
      vatAmount: '309.68',
      totalAmount: '4180.68',
      status: 'pending',
    });
  });

  it('creates and updates a prorated adjustment invoice when rooms are added after the period invoice is paid', async () => {
    const { landlordId, houseId } = await createHouseWithRooms(1);
    await syncSubscriptions(houseId, FULL_MONTH_NOW);

    const subscription = await getSubscription(houseId);
    const paidInvoice = await getInvoice(subscription.id);
    await updateRow(sequelize, 'subscription_invoices', paidInvoice.id, {
      status: 'paid',
      paidAt: new Date(),
    });

    await createRoom(sequelize, houseId);
    await syncSubscriptions(houseId, new Date('2026-03-16T00:00:00Z'));

    let invoices = await getInvoices(subscription.id);
    expect(invoices).toHaveLength(2);
    expect(invoices[1]).toMatchObject({
      kind: 'adjustment',
      periodStart: '2026-03-16',
      periodEnd: '2026-03-31',
      roomCount: 1,
      amount: '5161.00',
      vatAmount: '412.88',
      totalAmount: '5573.88',
      status: 'pending',
      dueDate: '2026-03-31',
    });
    expect(await countNotifications(landlordId, 'Hóa đơn phí quản lý bổ sung tháng 03/2026')).toBe(1);

    await syncSubscriptions(houseId, new Date('2026-03-16T00:00:00Z'));
    expect(await getInvoices(subscription.id)).toHaveLength(2);

    await createRoom(sequelize, houseId);
    await syncSubscriptions(houseId, new Date('2026-03-16T00:00:00Z'));

    invoices = await getInvoices(subscription.id);
    expect(invoices).toHaveLength(2);
    expect(invoices[1]).toMatchObject({
      kind: 'adjustment',
      roomCount: 2,
      amount: '10323.00',
      vatAmount: '825.84',
      totalAmount: '11148.84',
    });
    expect(await countNotifications(landlordId, 'Hóa đơn phí quản lý bổ sung tháng 03/2026')).toBe(1);
  });

  it('recalculates the monthly amount when the room count changes', async () => {
    const { houseId } = await createHouseWithRooms(2);
    await syncSubscriptions(houseId, FULL_MONTH_NOW);

    await createRoom(sequelize, houseId);
    await syncSubscriptions(houseId, FULL_MONTH_NOW);

    const subscription = await getSubscription(houseId);
    expect(subscription.roomCount).toBe(3);
    expect(subscription.monthlyAmount).toBe('30000.00');

    const invoice = await getInvoice(subscription.id);
    expect(invoice.roomCount).toBe(3);
    expect(invoice.amount).toBe('30000.00');
    expect(invoice.vatAmount).toBe('2400.00');
    expect(invoice.totalAmount).toBe('32400.00');
  });

  it('marks the invoice and subscription as overdue and locked past the grace period', async () => {
    const { landlordId, houseId } = await createHouseWithRooms(1);
    await syncSubscriptions(houseId);

    const subscription = await getSubscription(houseId);
    const invoice = await getInvoice(subscription.id);

    await updateRow(sequelize, 'subscription_invoices', invoice.id, {
      dueDate: daysFromToday(-10),
    });

    await syncSubscriptions(houseId);

    const locked = await getSubscription(houseId);
    expect(locked.status).toBe('locked');
    expect(locked.lockedAt).not.toBeNull();
    expect((await getInvoice(subscription.id)).status).toBe('overdue');

    await expect(isHouseSubscriptionLocked(houseId)).resolves.toBe(true);
    await expect(assertHouseSubscriptionWritable(houseId)).rejects.toMatchObject({
      code: 'SUBSCRIPTION_LOCKED',
    });
    expect(await countNotifications(landlordId, 'Phí quản lý quá hạn - tạm khóa nhà')).toBe(1);

    await updateRow(sequelize, 'subscription_invoices', invoice.id, {
      status: 'paid',
      paidAt: new Date(),
    });
    await syncSubscriptions(houseId);

    expect((await getSubscription(houseId)).status).toBe('active');
    expect((await getSubscription(houseId)).lockedAt).toBeNull();
    await expect(assertHouseSubscriptionWritable(houseId)).resolves.toBeUndefined();
    expect(await countNotifications(landlordId, 'Đã thanh toán phí quản lý')).toBe(1);
  });

  it('warns when the due date is within the warning window', async () => {
    const { landlordId, houseId } = await createHouseWithRooms(1);
    await syncSubscriptions(houseId);

    const subscription = await getSubscription(houseId);
    const invoice = await getInvoice(subscription.id);

    await updateRow(sequelize, 'subscription_invoices', invoice.id, {
      dueDate: daysFromToday(1),
    });
    await syncSubscriptions(houseId);

    expect((await getSubscription(houseId)).status).toBe('warning');
    expect((await getInvoice(subscription.id)).status).toBe('pending');
    expect(
      await countNotifications(landlordId, 'Phí quản lý sắp đến hạn thanh toán'),
    ).toBe(1);
  });

  it('deactivates when the last room is removed and reactivates when a room is added', async () => {
    const { landlordId, houseId, roomIds } = await createHouseWithRooms(2);
    await syncSubscriptions(houseId, FULL_MONTH_NOW);

    for (const roomId of roomIds) {
      await updateRow(sequelize, 'rooms', roomId, { deletedAt: new Date() });
    }

    await expect(syncSubscriptions(houseId, FULL_MONTH_NOW)).resolves.toEqual({ synced: 1 });

    const canceled = await getSubscription(houseId);
    expect(canceled.status).toBe('canceled');
    expect(canceled.roomCount).toBe(0);
    expect(canceled.monthlyAmount).toBe('0.00');
    expect(canceled.lockedAt).toBeNull();
    expect((await getInvoice(canceled.id)).status).toBe('canceled');
    expect(await countNotifications(landlordId, 'Tạm dừng phí quản lý')).toBe(1);

    await createRoom(sequelize, houseId);
    await syncSubscriptions(houseId, FULL_MONTH_NOW);

    const reactivated = await getSubscription(houseId);
    expect(reactivated.status).toBe('active');
    expect(reactivated.roomCount).toBe(1);
    expect(reactivated.monthlyAmount).toBe('10000.00');

    const reopened = await getInvoice(reactivated.id);
    expect(reopened.status).toBe('pending');
    expect(reopened.amount).toBe('10000.00');
    expect(reopened.dueDate).toBe('2026-03-31');
    expect(await countNotifications(landlordId, 'Hóa đơn phí quản lý tháng 03/2026')).toBe(2);

    await syncSubscriptions(houseId, FULL_MONTH_NOW);
    expect(await countNotifications(landlordId, 'Tạm dừng phí quản lý')).toBe(1);
  });

  it('deactivates subscriptions for deleted houses and includes them in batch sync', async () => {
    const { houseId } = await createHouseWithRooms(1);
    await syncSubscriptions(houseId, FULL_MONTH_NOW);

    await updateRow(sequelize, 'houses', houseId, { deletedAt: new Date() });
    await expect(syncSubscriptions(undefined, FULL_MONTH_NOW)).resolves.toEqual({ synced: 1 });

    const subscription = await getSubscription(houseId);
    expect(subscription.status).toBe('canceled');
    expect(subscription.roomCount).toBe(0);
    expect((await getInvoice(subscription.id)).status).toBe('canceled');
  });

  it('lazily syncs subscriptions when the landlord lists them', async () => {
    const { landlordId, houseId } = await createHouseWithRooms(2);

    const subscriptions = await listLandlordSubscriptions(landlordId);

    expect(subscriptions).toHaveLength(1);
    expect(subscriptions[0]).toMatchObject({
      houseId,
      status: 'active',
      roomCount: 2,
    });
    expect(subscriptions[0]?.invoices).toHaveLength(1);
    expect(await countNotifications(landlordId)).toBe(1);
  });

  it('exposes the current pricing settings', async () => {
    await expect(getSubscriptionPricing()).resolves.toEqual({
      pricePerRoom: '10000.00',
      vatPercent: '8.00',
      warnDaysBefore: 3,
      graceDays: 7,
    });
  });

  it('skips houses without rooms and syncs every house when no id is given', async () => {
    const emptyLandlordId = await createUser(sequelize);
    const emptyHouseId = await createHouse(sequelize, emptyLandlordId);
    await expect(syncSubscriptions(emptyHouseId)).resolves.toEqual({ synced: 0 });

    const { houseId: firstHouse } = await createHouseWithRooms(1);
    const { houseId: secondHouse } = await createHouseWithRooms(1);

    await expect(syncSubscriptions(undefined, FULL_MONTH_NOW)).resolves.toEqual({ synced: 2 });
    expect((await getSubscription(firstHouse)).status).toBe('active');
    expect((await getSubscription(secondHouse)).status).toBe('active');
  });
});
