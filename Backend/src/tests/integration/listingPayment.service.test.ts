import { createHmac } from 'node:crypto';

import Decimal from 'decimal.js';
import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../../config/env';
import { sequelize } from '../../config/database';
import {
  createListingOrder,
  handleVnpayIpn,
  reconcilePendingOrders,
  submitListing,
} from '../../services/listing.service';
import { runExpireJob } from '../../services/listingJobs.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createListing,
  createListingBoostPrice,
  createListingPackage,
  createRoom,
  createUser,
  ensureLandlordProfile,
  updateRow,
} from '../helpers/factories';

const VNPAY_HASH_SECRET = 'integration-test-vnpay-secret';

interface ListingRow {
  status: string;
  tier: string;
  packageId: number | null;
  expiresAt: Date | null;
  boostUntil: Date | null;
}

interface OrderRow {
  id: number;
  status: string;
  gatewayTxnId: string | null;
  paidAt: Date | null;
  overpaidReason: string | null;
}

const getListing = async (listingId: number): Promise<ListingRow> => {
  const rows = await sequelize.query<ListingRow>(
    'SELECT status, tier, packageId, expiresAt, boostUntil FROM listings WHERE id = ?',
    { replacements: [listingId], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Listing ${listingId} not found`);
  return row;
};

const roomIsListed = async (roomId: number): Promise<boolean> => {
  const rows = await sequelize.query<{ isListed: number }>(
    'SELECT isListed FROM rooms WHERE id = ?',
    { replacements: [roomId], type: QueryTypes.SELECT },
  );
  return Number(rows[0]?.isListed) === 1;
};

const getOrder = async (orderCode: string): Promise<OrderRow> => {
  const rows = await sequelize.query<OrderRow>(
    'SELECT id, status, gatewayTxnId, paidAt, overpaidReason FROM listing_orders WHERE orderCode = ?',
    { replacements: [orderCode], type: QueryTypes.SELECT },
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`Order ${orderCode} not found`);
  return row;
};

const countRows = async (sql: string, replacements: unknown[]): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });
  return Number(rows[0]?.total ?? 0);
};

const signQuery = (params: Record<string, string>): Record<string, string> => {
  const hashData = Object.keys(params)
    .filter((key) => params[key] !== '')
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/g, '+')}`)
    .join('&');

  const secureHash = createHmac('sha512', VNPAY_HASH_SECRET)
    .update(Buffer.from(hashData, 'utf8'))
    .digest('hex');

  return { ...params, vnp_SecureHash: secureHash, vnp_SecureHashType: 'HmacSHA512' };
};

const buildIpnQuery = (input: {
  orderCode: string;
  totalAmount: string;
  responseCode?: string;
  transactionStatus?: string;
  transactionNo?: string;
  amountOverride?: string;
}): Record<string, string> => {
  const amount =
    input.amountOverride ??
    new Decimal(input.totalAmount)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .times(100)
      .toFixed(0);

  return signQuery({
    vnp_TmnCode: 'TESTTMN',
    vnp_TxnRef: input.orderCode,
    vnp_ResponseCode: input.responseCode ?? '00',
    vnp_TransactionStatus: input.transactionStatus ?? '00',
    vnp_TransactionNo: input.transactionNo ?? 'TXN123456',
    vnp_Amount: amount,
    vnp_OrderInfo: `Thanh toan tin dang ${input.orderCode}`,
  });
};

const setQueryUrl = (value: string): void => {
  (env.payment.vnpay as unknown as { queryUrl: string }).queryUrl = value;
};

const createOwnedListing = async (overrides: {
  tier?: 'normal' | 'vip';
  durationDays?: number;
  price?: string;
  status?: 'draft' | 'published' | 'expired';
  withRoom?: boolean;
}) => {
  const userId = await createUser(sequelize);
  await ensureLandlordProfile(sequelize, userId);
  const packageId = await createListingPackage(sequelize, {
    tier: overrides.tier ?? 'vip',
    durationDays: overrides.durationDays ?? 30,
    price: overrides.price ?? '100000.00',
  });
  let houseId: number | null = null;
  let roomId: number | null = null;
  if (overrides.withRoom === true) {
    houseId = await createHouse(sequelize, userId, { listingStatus: 'published' });
    roomId = await createRoom(sequelize, houseId, { isListed: false });
  }
  const listingId = await createListing(sequelize, userId, {
    category: 'phong_tro',
    status: overrides.status ?? 'draft',
    houseId,
    roomId,
  });

  return { userId, packageId, listingId, roomId };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('listing order payment flow', () => {
  it('reuses the existing order when the idempotency key is repeated', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});

    const first = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-key-1',
      ipAddress: '127.0.0.1',
    });
    const second = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-key-1',
      ipAddress: '127.0.0.1',
    });

    expect(second.order.id).toBe(first.order.id);
    expect(second.order.orderCode).toBe(first.order.orderCode);
    expect(second.paymentUrl).toBeTruthy();
    expect(
      await countRows('SELECT COUNT(*) AS total FROM listing_orders', []),
    ).toBe(1);
    expect((await getListing(listingId)).status).toBe('pending_payment');
  });

  it('reuses the existing pending order for another idempotency key on the same package', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'normal',
      price: '50000.00',
    });

    const first = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-reuse-1',
      ipAddress: '127.0.0.1',
    });
    const second = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-reuse-2',
      ipAddress: '127.0.0.1',
    });

    expect(second.order.id).toBe(first.order.id);
    expect(second.order.orderCode).toBe(first.order.orderCode);
    expect(
      await countRows('SELECT COUNT(*) AS total FROM listing_orders', []),
    ).toBe(1);
    expect((await getListing(listingId)).status).toBe('pending_payment');
  });

  it('replaces an expired pending order when a new attempt starts', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'normal',
      price: '50000.00',
    });
    const first = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-expired-1',
      ipAddress: '127.0.0.1',
    });
    await updateRow(sequelize, 'listing_orders', first.order.id, {
      expiresAt: new Date(Date.now() - 60_000),
    });

    const second = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-expired-2',
      ipAddress: '127.0.0.1',
    });

    expect(second.order.id).not.toBe(first.order.id);
    expect((await getOrder(first.order.orderCode)).status).toBe('failed');
    expect((await getOrder(second.order.orderCode)).status).toBe('pending');
    expect(
      await countRows(
        "SELECT COUNT(*) AS total FROM listing_orders WHERE status = 'pending'",
        [],
      ),
    ).toBe(1);
    expect((await getListing(listingId)).status).toBe('pending_payment');
  });

  it('revives a failed order when a late successful IPN arrives', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'normal',
      price: '50000.00',
    });
    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-late-revive',
      ipAddress: '127.0.0.1',
    });

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        responseCode: '24',
        transactionNo: 'TXN-LATE-FAILED',
      }),
    );
    expect((await getOrder(order.orderCode)).status).toBe('failed');
    expect((await getListing(listingId)).status).toBe('draft');

    const revived = await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        transactionNo: 'TXN-LATE-REVIVED',
      }),
    );

    expect(revived).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect((await getOrder(order.orderCode)).status).toBe('success');
    const listing = await getListing(listingId);
    expect(listing.status).toBe('pending_review');
    expect(listing.tier).toBe('normal');
  });

  it('flags an older late payment as overpaid after a newer order succeeded', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'normal',
      price: '50000.00',
    });
    const first = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-older-1',
      ipAddress: '127.0.0.1',
    });
    await updateRow(sequelize, 'listing_orders', first.order.id, {
      expiresAt: new Date(Date.now() - 60_000),
    });
    const newer = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-older-2',
      ipAddress: '127.0.0.1',
    });

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: newer.order.orderCode,
        totalAmount: newer.order.totalAmount,
        transactionNo: 'TXN-NEWER',
      }),
    );
    expect((await getOrder(newer.order.orderCode)).status).toBe('success');
    expect((await getListing(listingId)).status).toBe('pending_review');

    const late = await handleVnpayIpn(
      buildIpnQuery({
        orderCode: first.order.orderCode,
        totalAmount: first.order.totalAmount,
        transactionNo: 'TXN-OLDER-LATE',
      }),
    );

    expect(late).toEqual({
      RspCode: '02',
      Message: 'Order already confirmed',
    });
    const oldOrder = await getOrder(first.order.orderCode);
    expect(oldOrder.status).toBe('success');
    expect(oldOrder.overpaidReason).toBe('newer_order_succeeded');
    expect((await getListing(listingId)).status).toBe('pending_review');
  });

  it('publishes a VIP listing and records the IPN exactly once', async () => {
    const { userId, packageId, listingId, roomId } = await createOwnedListing({
      tier: 'vip',
      durationDays: 30,
      price: '100000.00',
      withRoom: true,
    });

    expect(await roomIsListed(roomId as number)).toBe(false);

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-vip-success',
      ipAddress: '127.0.0.1',
    });

    const ipn = buildIpnQuery({
      orderCode: order.orderCode,
      totalAmount: order.totalAmount,
      transactionNo: 'TXN-VIP-1',
    });

    await expect(handleVnpayIpn(ipn)).resolves.toEqual({
      RspCode: '00',
      Message: 'Confirm Success',
    });

    const listing = await getListing(listingId);
    expect(listing.status).toBe('published');
    expect(listing.tier).toBe('vip');
    expect(listing.expiresAt).not.toBeNull();
    expect(listing.boostUntil).not.toBeNull();
    expect(await roomIsListed(roomId as number)).toBe(true);

    const paidOrder = await getOrder(order.orderCode);
    expect(paidOrder.status).toBe('success');
    expect(paidOrder.gatewayTxnId).toBe('TXN-VIP-1');
    expect(paidOrder.paidAt).not.toBeNull();

    expect(
      await countRows(
        "SELECT COUNT(*) AS total FROM payment_webhook_events WHERE status = 'processed'",
        [],
      ),
    ).toBe(1);

    await expect(handleVnpayIpn(ipn)).resolves.toEqual({
      RspCode: '02',
      Message: 'Order already confirmed',
    });

    expect((await getOrder(order.orderCode)).status).toBe('success');
    expect(
      await countRows('SELECT COUNT(*) AS total FROM payment_webhook_events', []),
    ).toBe(1);
  });

  it('moves a normal listing to pending review after payment', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'normal',
      durationDays: 30,
      price: '50000.00',
    });

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-normal-success',
      ipAddress: '127.0.0.1',
    });

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        transactionNo: 'TXN-NORMAL-1',
      }),
    );

    const listing = await getListing(listingId);
    expect(listing.status).toBe('pending_review');
    expect(listing.tier).toBe('normal');
  });

  it('rejects an IPN with an invalid signature and leaves the order pending', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-bad-signature',
      ipAddress: '127.0.0.1',
    });

    const result = await handleVnpayIpn({
      ...buildIpnQuery({ orderCode: order.orderCode, totalAmount: order.totalAmount }),
      vnp_SecureHash: 'deadbeef',
    });

    expect(result.RspCode).toBe('97');
    expect((await getOrder(order.orderCode)).status).toBe('pending');
    expect((await getListing(listingId)).status).toBe('pending_payment');
  });

  it('rejects an IPN whose amount does not match the order', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-bad-amount',
      ipAddress: '127.0.0.1',
    });

    const result = await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        amountOverride: '1',
      }),
    );

    expect(result.RspCode).toBe('04');
    expect((await getOrder(order.orderCode)).status).toBe('pending');
  });

  it('rejects an IPN whose response code is successful but transaction status failed', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-bad-transaction-status',
      ipAddress: '127.0.0.1',
    });

    const result = await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        transactionStatus: '01',
      }),
    );

    expect(result.RspCode).toBe('99');
    expect((await getOrder(order.orderCode)).status).toBe('pending');
    expect((await getListing(listingId)).status).toBe('pending_payment');
  });

  it('marks the order failed and returns the listing to draft on a failed payment', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-failed-payment',
      ipAddress: '127.0.0.1',
    });

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        responseCode: '24',
        transactionNo: 'TXN-FAILED-1',
      }),
    );

    expect((await getOrder(order.orderCode)).status).toBe('failed');
    expect((await getListing(listingId)).status).toBe('draft');
  });

  it('extends boostUntil for a boost order without changing listing status', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'vip',
      durationDays: 30,
      price: '100000.00',
      status: 'published',
    });
    await createListingBoostPrice(sequelize, packageId, {
      price: '30000.00',
      durationDays: 7,
    });

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      type: 'boost',
      idempotencyKey: 'idem-boost',
      ipAddress: '127.0.0.1',
    });

    expect(order.orderType).toBe('boost');

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        transactionNo: 'TXN-BOOST-1',
      }),
    );

    const listing = await getListing(listingId);
    expect(listing.status).toBe('published');
    expect(listing.boostUntil).not.toBeNull();

    const boostDays = new Decimal(
      (new Date(listing.boostUntil as unknown as string).getTime() - Date.now()) /
        (24 * 60 * 60 * 1000),
    ).toDecimalPlaces(0);
    expect(boostDays.toNumber()).toBeGreaterThanOrEqual(6);
    expect(boostDays.toNumber()).toBeLessThanOrEqual(8);
  });

  it('auto-publishes a VIP unlinked listing without landlord KYC', async () => {
    const userId = await createUser(sequelize);
    const packageId = await createListingPackage(sequelize, {
      tier: 'vip',
      durationDays: 30,
      price: '100000.00',
    });
    const listingId = await createListing(sequelize, userId, {
      category: 'phong_tro',
      status: 'draft',
    });

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-vip-unlinked',
      ipAddress: '127.0.0.1',
    });

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        transactionNo: 'TXN-VIP-UNLINKED',
      }),
    );

    const listing = await getListing(listingId);
    expect(listing.status).toBe('published');
    expect(listing.tier).toBe('vip');
    expect(
      await countRows(
        "SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = 'listing.vip_auto_publish'",
        [],
      ),
    ).toBe(1);
  });

  it('sends a house-linked VIP listing to review when the landlord is not approved', async () => {
    const userId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, userId, { listingStatus: 'published' });
    await ensureLandlordProfile(sequelize, userId, 'pending');
    const packageId = await createListingPackage(sequelize, {
      tier: 'vip',
      durationDays: 30,
      price: '100000.00',
    });
    const listingId = await createListing(sequelize, userId, {
      category: 'phong_tro',
      status: 'draft',
      houseId,
    });

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-vip-unapproved',
      ipAddress: '127.0.0.1',
    });

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        transactionNo: 'TXN-VIP-UNAPPROVED',
      }),
    );

    const listing = await getListing(listingId);
    expect(listing.status).toBe('pending_review');
    expect(listing.tier).toBe('vip');
    expect(
      await countRows(
        "SELECT COUNT(*) AS total FROM activity_logs WHERE actionType = 'listing.vip_auto_publish'",
        [],
      ),
    ).toBe(0);
  });

  it('renews a published listing and extends its expiry from the current expiry date', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'normal',
      durationDays: 30,
      price: '50000.00',
      status: 'published',
    });
    const currentExpiry = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    await updateRow(sequelize, 'listings', listingId, { expiresAt: currentExpiry });

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      type: 'renew',
      idempotencyKey: 'idem-renew-published',
      ipAddress: '127.0.0.1',
    });

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        transactionNo: 'TXN-RENEW-PUBLISHED',
      }),
    );

    const listing = await getListing(listingId);
    expect(listing.status).toBe('published');
    const extendedDays = new Decimal(
      (new Date(listing.expiresAt as unknown as string).getTime() -
        currentExpiry.getTime()) /
        (24 * 60 * 60 * 1000),
    ).toDecimalPlaces(0);
    expect(extendedDays.toNumber()).toBe(30);
  });

  it('keeps an expired listing expired when a renewal order fails', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'normal',
      durationDays: 30,
      price: '50000.00',
      status: 'expired',
    });
    await updateRow(sequelize, 'listings', listingId, {
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      type: 'renew',
      idempotencyKey: 'idem-renew-failed-expired',
      ipAddress: '127.0.0.1',
    });
    expect((await getListing(listingId)).status).toBe('pending_payment');

    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: order.orderCode,
        totalAmount: order.totalAmount,
        responseCode: '24',
        transactionNo: 'TXN-RENEW-FAILED-EXPIRED',
      }),
    );

    expect((await getOrder(order.orderCode)).status).toBe('failed');
    expect((await getListing(listingId)).status).toBe('expired');
  });

  it('does not let a failed renewal bypass payment using a previous paid order', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({
      tier: 'vip',
      durationDays: 30,
      price: '100000.00',
    });

    const { order: firstOrder } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-bypass-first-payment',
      ipAddress: '127.0.0.1',
    });
    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: firstOrder.orderCode,
        totalAmount: firstOrder.totalAmount,
        transactionNo: 'TXN-BYPASS-FIRST',
      }),
    );
    expect((await getListing(listingId)).status).toBe('published');

    await updateRow(sequelize, 'listings', listingId, { status: 'hidden' });

    const { order: renewalOrder } = await createListingOrder({
      userId,
      listingId,
      packageId,
      type: 'renew',
      idempotencyKey: 'idem-bypass-renewal-payment',
      ipAddress: '127.0.0.1',
    });
    await handleVnpayIpn(
      buildIpnQuery({
        orderCode: renewalOrder.orderCode,
        totalAmount: renewalOrder.totalAmount,
        responseCode: '24',
        transactionNo: 'TXN-BYPASS-RENEWAL',
      }),
    );

    const failed = await getListing(listingId);
    expect(failed.status).toBe('draft');
    expect(failed.packageId).toBeNull();

    await expect(submitListing(userId, listingId)).rejects.toMatchObject({
      code: 'LISTING_INVALID_STATE',
    });
  });

  it('does not issue a fresh payment URL for an expired pending order on idempotent replay', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});

    const first = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-expired-replay',
      ipAddress: '127.0.0.1',
    });
    expect(first.paymentUrl).toBeTruthy();

    await updateRow(sequelize, 'listing_orders', first.order.id, {
      expiresAt: new Date(Date.now() - 60_000),
    });

    const replay = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-expired-replay',
      ipAddress: '127.0.0.1',
    });

    expect(replay.order.id).toBe(first.order.id);
    expect(replay.paymentUrl).toBeNull();
  });

  it('expires published listings whose expiry has passed', async () => {
    const userId = await createUser(sequelize);
    const listingId = await createListing(sequelize, userId, {
      status: 'published',
      expiresAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    await runExpireJob();

    expect((await getListing(listingId)).status).toBe('expired');
  });

  it('fails pending orders past expiry when VNPay query is not configured', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});

    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-reconcile',
      ipAddress: '127.0.0.1',
    });

    await updateRow(sequelize, 'listing_orders', order.id, {
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    await expect(reconcilePendingOrders()).resolves.toEqual({
      confirmed: 0,
      failed: 1,
      skipped: 0,
    });

    expect((await getOrder(order.orderCode)).status).toBe('failed');
    expect((await getListing(listingId)).status).toBe('draft');
  });

  it('fails a pending order past the reconcile grace period when VNPay query is unreachable', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});
    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-reconcile-grace',
      ipAddress: '127.0.0.1',
    });

    await updateRow(sequelize, 'listing_orders', order.id, {
      expiresAt: new Date(Date.now() - 20 * 60 * 1000),
    });

    const previousQueryUrl = env.payment.vnpay.queryUrl;
    setQueryUrl('https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('query unavailable')));

    try {
      await expect(reconcilePendingOrders()).resolves.toEqual({
        confirmed: 0,
        failed: 1,
        skipped: 0,
      });
    } finally {
      setQueryUrl(previousQueryUrl);
      vi.unstubAllGlobals();
    }

    expect((await getOrder(order.orderCode)).status).toBe('failed');
    expect((await getListing(listingId)).status).toBe('draft');
  });

  it('keeps a just-expired pending order while inside the reconcile grace period', async () => {
    const { userId, packageId, listingId } = await createOwnedListing({});
    const { order } = await createListingOrder({
      userId,
      listingId,
      packageId,
      idempotencyKey: 'idem-reconcile-grace-window',
      ipAddress: '127.0.0.1',
    });

    await updateRow(sequelize, 'listing_orders', order.id, {
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    const previousQueryUrl = env.payment.vnpay.queryUrl;
    setQueryUrl('https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('query unavailable')));

    try {
      await expect(reconcilePendingOrders()).resolves.toEqual({
        confirmed: 0,
        failed: 0,
        skipped: 1,
      });
    } finally {
      setQueryUrl(previousQueryUrl);
      vi.unstubAllGlobals();
    }

    expect((await getOrder(order.orderCode)).status).toBe('pending');
    expect((await getListing(listingId)).status).toBe('pending_payment');
  });
});
