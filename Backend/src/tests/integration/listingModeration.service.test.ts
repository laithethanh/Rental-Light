import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import * as listingService from '../../services/listing.service';
import {
  updateBoostPriceSchema,
  updateListingPackageSchema,
} from '../../validators/listing.validator';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createListing,
  createListingBoostPrice,
  createListingPackage,
  createRoom,
  createUser,
  daysFromNow,
  updateRow,
} from '../helpers/factories';

const context = { ipAddress: '127.0.0.1', userAgent: 'vitest' } as never;

const countRows = async (sql: string, replacements: unknown[]): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });
  return Number(rows[0]?.total ?? 0);
};

const listingRow = async (listingId: number) => {
  const rows = await sequelize.query<{
    status: string;
    rejectReason: string | null;
    hiddenByAdmin: number;
    hiddenReason: string | null;
    reviewedBy: number | null;
    publishedAt: Date | null;
  }>(
    `SELECT status, rejectReason, hiddenByAdmin, hiddenReason, reviewedBy, publishedAt
       FROM listings WHERE id = ?`,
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

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('admin listing moderation', () => {
  it('approves, rejects and audits listing decisions', async () => {
    const ownerId = await createUser(sequelize);
    const adminId = await createUser(sequelize);
    const listingId = await createListing(sequelize, ownerId, {
      status: 'pending_review',
    });

    const approved = await listingService.approveListing(adminId, listingId, context);
    expect(approved).toMatchObject({
      id: listingId,
      status: 'published',
      hiddenByAdmin: false,
      hiddenReason: null,
    });
    expect((await listingRow(listingId)).reviewedBy).toBe(adminId);
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM notifications WHERE relatedType = ? AND relatedId = ?',
        ['listing', listingId],
      ),
    ).toBe(1);

    const rejectedListingId = await createListing(sequelize, ownerId, {
      status: 'pending_review',
    });
    const rejected = await listingService.rejectListing(
      adminId,
      rejectedListingId,
      '  Thieu thong tin  ',
      context,
    );
    expect(rejected).toMatchObject({
      id: rejectedListingId,
      status: 'rejected',
      rejectReason: 'Thieu thong tin',
    });

    await expect(
      listingService.approveListing(adminId, rejectedListingId, context),
    ).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });
  });

  it('marks the linked room as listed when a paid listing is approved or restored', async () => {
    const ownerId = await createUser(sequelize);
    const adminId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, ownerId, { listingStatus: 'published' });
    const roomId = await createRoom(sequelize, houseId, { isListed: false });
    const listingId = await createListing(sequelize, ownerId, {
      houseId,
      roomId,
      status: 'pending_review',
    });

    expect(await roomIsListed(roomId)).toBe(false);
    await listingService.approveListing(adminId, listingId, context);
    expect(await roomIsListed(roomId)).toBe(true);

    await updateRow(sequelize, 'rooms', roomId, { isListed: false });
    await listingService.adminHideListing(adminId, listingId, null, context);
    await listingService.adminRestoreListing(adminId, listingId, context);
    expect(await roomIsListed(roomId)).toBe(true);
  });

  it('hides a published listing from admin, restores it and blocks owner shortcuts', async () => {
    const ownerId = await createUser(sequelize);
    const adminId = await createUser(sequelize);
    const listingId = await createListing(sequelize, ownerId, {
      status: 'published',
      publishedAt: new Date(),
      expiresAt: daysFromNow(10),
    });

    const hidden = await listingService.adminHideListing(
      adminId,
      listingId,
      '  Vi pham quy dinh  ',
      context,
    );
    expect(hidden).toMatchObject({
      id: listingId,
      status: 'hidden',
      hiddenByAdmin: true,
      hiddenReason: 'Vi pham quy dinh',
    });

    await expect(
      listingService.setListingVisibility(ownerId, listingId, false, context),
    ).rejects.toMatchObject({
      code: 'LISTING_INVALID_STATE',
      details: { reason: 'listing_hidden_by_admin' },
    });
    await expect(
      listingService.updateListing(ownerId, listingId, { title: 'Attempt edit' }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      details: { reason: 'listing_hidden_by_admin' },
    });
    await expect(listingService.submitListing(ownerId, listingId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      details: { reason: 'listing_hidden_by_admin' },
    });
    await expect(listingService.deleteListing(ownerId, listingId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      details: { reason: 'listing_hidden_by_admin' },
    });

    const restored = await listingService.adminRestoreListing(adminId, listingId, context);
    expect(restored).toMatchObject({
      id: listingId,
      status: 'published',
      hiddenByAdmin: false,
      hiddenReason: null,
    });
    expect(
      await countRows(
        `SELECT COUNT(*) AS total FROM activity_logs
          WHERE entityType = 'listing' AND entityId = ? AND actionType IN (?, ?)`,
        [listingId, 'listing.admin_hide', 'listing.admin_restore'],
      ),
    ).toBe(2);

    await listingService.adminHideListing(adminId, listingId, null, context);
    await updateRow(sequelize, 'listings', listingId, {
      expiresAt: new Date(Date.now() - 60_000),
    });
    const restoredExpired = await listingService.adminRestoreListing(adminId, listingId, context);
    expect(restoredExpired.status).toBe('expired');

    await updateRow(sequelize, 'listings', listingId, { status: 'draft' });
    await expect(
      listingService.setListingVisibility(ownerId, listingId, true, context),
    ).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });
  });

  it('lets owners hide and unhide their own valid listings with audit logs', async () => {
    const ownerId = await createUser(sequelize);
    const listingId = await createListing(sequelize, ownerId, {
      status: 'published',
      publishedAt: new Date(),
      expiresAt: daysFromNow(10),
    });

    const hidden = await listingService.setListingVisibility(ownerId, listingId, true, context);
    expect(hidden.status).toBe('hidden');

    const shown = await listingService.setListingVisibility(ownerId, listingId, false, context);
    expect(shown.status).toBe('published');
    expect(
      await countRows(
        `SELECT COUNT(*) AS total FROM activity_logs
          WHERE entityType = 'listing' AND entityId = ? AND actionType IN (?, ?)`,
        [listingId, 'listing.hide', 'listing.show'],
      ),
    ).toBe(2);
  });
});

describe('listing package and boost price auditing', () => {
  it('locks, updates and logs package and boost-price changes', async () => {
    const adminId = await createUser(sequelize);
    const packageId = await createListingPackage(sequelize, {
      name: 'Goi co ban',
      tier: 'normal',
      price: '50000.00',
    });
    await createListingBoostPrice(sequelize, packageId, {
      price: '30000.00',
      durationDays: 7,
    });

    const updatedPackage = await listingService.updatePackage(
      adminId,
      packageId,
      updateListingPackageSchema.parse({ name: 'Goi moi', price: '60000.00' }),
      context,
    );
    expect(updatedPackage).toMatchObject({ id: packageId, name: 'Goi moi', price: '60000.00' });

    const updatedBoost = await listingService.updateBoostPrice(
      adminId,
      packageId,
      updateBoostPriceSchema.parse({ price: '35000.00', durationDays: 10 }),
      context,
    );
    expect(updatedBoost).toMatchObject({ price: '35000.00', durationDays: 10 });

    await expect(
      listingService.updatePackage(
        adminId,
        999999,
        updateListingPackageSchema.parse({ name: 'Missing' }),
        context,
      ),
    ).rejects.toMatchObject({ code: 'LISTING_PACKAGE_NOT_FOUND' });
    await expect(
      listingService.updateBoostPrice(
        adminId,
        999999,
        updateBoostPriceSchema.parse({ price: '10000.00' }),
        context,
      ),
    ).rejects.toMatchObject({ code: 'LISTING_PACKAGE_NOT_FOUND' });

    expect(
      await countRows(
        `SELECT COUNT(*) AS total FROM activity_logs
          WHERE actionType IN (?, ?) AND userId = ?`,
        ['listing_package.update', 'listing_boost_price.update', adminId],
      ),
    ).toBe(2);
  });
});
