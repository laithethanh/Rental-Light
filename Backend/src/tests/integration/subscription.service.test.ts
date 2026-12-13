import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  assertHouseSubscriptionWritable,
  isHouseSubscriptionLocked,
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
}

interface InvoiceRow {
  id: number;
  roomCount: number;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  totalAmount: string;
  status: string;
  dueDate: string;
}

const daysFromToday = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const getSubscription = async (houseId: number): Promise<SubscriptionRow> => {
  const rows = await sequelize.query<SubscriptionRow>(
    `SELECT id, roomCount, pricePerRoom, monthlyAmount, status, lockedAt
       FROM landlord_subscriptions WHERE houseId = ?`,
    { replacements: [houseId], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Subscription for house ${houseId} not found`);
  return row;
};

const getInvoice = async (subscriptionId: number): Promise<InvoiceRow> => {
  const rows = await sequelize.query<InvoiceRow>(
    `SELECT id, roomCount, amount, vatPercent, vatAmount, totalAmount, status, dueDate
       FROM subscription_invoices WHERE subscriptionId = ? ORDER BY id ASC LIMIT 1`,
    { replacements: [subscriptionId], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Invoice for subscription ${subscriptionId} not found`);
  return row;
};

const countRows = async (sql: string, replacements: unknown[]): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });
  return Number(rows[0]?.total ?? 0);
};

const createHouseWithRooms = async (roomCount: number) => {
  const landlordId = await createUser(sequelize);
  const houseId = await createHouse(sequelize, landlordId);
  for (let i = 0; i < roomCount; i += 1) {
    await createRoom(sequelize, houseId);
  }
  return { landlordId, houseId };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('landlord subscription billing', () => {
  it('creates a subscription and a VAT invoice for a house', async () => {
    const { houseId } = await createHouseWithRooms(2);

    await expect(syncSubscriptions(houseId)).resolves.toEqual({ synced: 1 });

    const subscription = await getSubscription(houseId);
    expect(subscription.roomCount).toBe(2);
    expect(subscription.pricePerRoom).toBe('10000.00');
    expect(subscription.monthlyAmount).toBe('20000.00');
    expect(subscription.status).toBe('active');

    const invoice = await getInvoice(subscription.id);
    expect(invoice.roomCount).toBe(2);
    expect(invoice.amount).toBe('20000.00');
    expect(invoice.vatPercent).toBe('8.00');
    expect(invoice.vatAmount).toBe('1600.00');
    expect(invoice.totalAmount).toBe('21600.00');
    expect(invoice.status).toBe('pending');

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
  });

  it('recalculates the monthly amount when the room count changes', async () => {
    const { houseId } = await createHouseWithRooms(2);
    await syncSubscriptions(houseId);

    await createRoom(sequelize, houseId);
    await syncSubscriptions(houseId);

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
    const { houseId } = await createHouseWithRooms(1);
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

    await updateRow(sequelize, 'subscription_invoices', invoice.id, {
      status: 'paid',
      paidAt: new Date(),
    });
    await syncSubscriptions(houseId);

    expect((await getSubscription(houseId)).status).toBe('active');
    expect((await getSubscription(houseId)).lockedAt).toBeNull();
    await expect(assertHouseSubscriptionWritable(houseId)).resolves.toBeUndefined();
  });

  it('warns when the due date is within the warning window', async () => {
    const { houseId } = await createHouseWithRooms(1);
    await syncSubscriptions(houseId);

    const subscription = await getSubscription(houseId);
    const invoice = await getInvoice(subscription.id);

    await updateRow(sequelize, 'subscription_invoices', invoice.id, {
      dueDate: daysFromToday(1),
    });
    await syncSubscriptions(houseId);

    expect((await getSubscription(houseId)).status).toBe('warning');
    expect((await getInvoice(subscription.id)).status).toBe('pending');
  });

  it('skips houses without rooms and syncs every house when no id is given', async () => {
    const emptyLandlordId = await createUser(sequelize);
    const emptyHouseId = await createHouse(sequelize, emptyLandlordId);
    await expect(syncSubscriptions(emptyHouseId)).resolves.toEqual({ synced: 0 });

    const { houseId: firstHouse } = await createHouseWithRooms(1);
    const { houseId: secondHouse } = await createHouseWithRooms(1);

    await expect(syncSubscriptions()).resolves.toEqual({ synced: 2 });
    expect((await getSubscription(firstHouse)).status).toBe('active');
    expect((await getSubscription(secondHouse)).status).toBe('active');
  });
});
