import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import * as propertyService from '../../services/property.service';
import { listHousesQuerySchema } from '../../validators/property.validator';
import { resetDatabase } from '../helpers/database';
import {
  createBankAccount,
  createHouse,
  createHouseImage,
  createMediaAsset,
  createRoom,
  createUser,
  ensureLandlordProfile,
  updateRow,
} from '../helpers/factories';

const context = { ipAddress: '127.0.0.1', userAgent: 'vitest' } as never;
const listQuery = listHousesQuerySchema.parse({});

const houseRow = async (houseId: number) => {
  const rows = await sequelize.query<{
    listingStatus: string;
    rejectReason: string | null;
    hiddenByAdmin: number;
    hiddenReason: string | null;
    reviewedBy: number | null;
    reviewedAt: Date | null;
  }>(
    'SELECT listingStatus, rejectReason, hiddenByAdmin, hiddenReason, reviewedBy, reviewedAt FROM houses WHERE id = ?',
    { replacements: [houseId], type: QueryTypes.SELECT },
  );

  const row = rows[0];
  if (row === undefined) throw new Error(`House ${houseId} not found`);
  return row;
};

const countRows = async (sql: string, replacements: unknown[]): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(sql, {
    replacements,
    type: QueryTypes.SELECT,
  });

  return Number(rows[0]?.total ?? 0);
};

const createReadyHouse = async (
  options: { listingStatus?: 'draft' | 'published' } = {},
) => {
  const landlordId = await createUser(sequelize);
  const houseId = await createHouse(sequelize, landlordId, {
    listingStatus: options.listingStatus ?? 'draft',
    allowDirectPayment: true,
  });
  const roomId = await createRoom(sequelize, houseId, { isListed: false });
  const bankAccountId = await createBankAccount(sequelize, landlordId, { isDefault: true });
  await updateRow(sequelize, 'houses', houseId, {
    description: 'Nhà đầy đủ tiện nghi',
    latitude: 10.7769,
    longitude: 106.7009,
    defaultBankAccountId: bankAccountId,
  });
  const mediaId = await createMediaAsset(sequelize, landlordId, { purpose: 'house' });
  await createHouseImage(sequelize, houseId, mediaId, { isPrimary: true });

  return { landlordId, houseId, roomId };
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

describe('listing submission and review', () => {
  it('submits a ready listing and approves it, notifying the landlord', async () => {
    const { landlordId, houseId, roomId } = await createReadyHouse();
    const reviewerId = await createUser(sequelize);

    await propertyService.submitHouseForReview(landlordId, houseId, context);
    expect((await houseRow(houseId)).listingStatus).toBe('pending_review');

    await propertyService.reviewHouse(reviewerId, houseId, { decision: 'approve' }, context);

    const reviewed = await houseRow(houseId);
    expect(reviewed).toMatchObject({
      listingStatus: 'published',
      rejectReason: null,
      hiddenByAdmin: 0,
      reviewedBy: reviewerId,
    });
    expect(await roomIsListed(roomId)).toBe(false);
    expect(reviewed.reviewedAt).not.toBeNull();
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM notifications WHERE userId = ? AND relatedType = ? AND relatedId = ?',
        [landlordId, 'house', houseId],
      ),
    ).toBe(1);
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM activity_logs WHERE entityType = ? AND entityId = ? AND actionType = ?',
        ['house', houseId, 'house.review.approve'],
      ),
    ).toBe(1);
  });

  it('reports the exact missing fields when a listing is not ready', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId, {
      listingStatus: 'draft',
      allowDirectPayment: false,
    });
    await updateRow(sequelize, 'houses', houseId, {
      description: 'Thiếu ảnh và phòng',
      latitude: 10.7769,
      longitude: 106.7009,
    });

    await expect(
      propertyService.submitHouseForReview(landlordId, houseId, context),
    ).rejects.toMatchObject({
      code: 'LISTING_NOT_SUBMITTABLE',
      details: { missing: expect.arrayContaining(['primaryImage', 'room']) },
    });
  });

  it('blocks approval when the landlord KYC is not approved', async () => {
    const { landlordId, houseId } = await createReadyHouse();
    const reviewerId = await createUser(sequelize);
    await propertyService.submitHouseForReview(landlordId, houseId, context);
    await ensureLandlordProfile(sequelize, landlordId, 'pending');

    await expect(
      propertyService.reviewHouse(reviewerId, houseId, { decision: 'approve' }, context),
    ).rejects.toMatchObject({ code: 'LANDLORD_KYC_REQUIRED' });
    expect((await houseRow(houseId)).listingStatus).toBe('pending_review');
  });

  it('requires a reason to reject and stores the trimmed reason', async () => {
    const { landlordId, houseId } = await createReadyHouse();
    const reviewerId = await createUser(sequelize);
    await propertyService.submitHouseForReview(landlordId, houseId, context);

    await expect(
      propertyService.reviewHouse(reviewerId, houseId, { decision: 'reject' }, context),
    ).rejects.toMatchObject({ code: 'REASON_REQUIRED' });

    await propertyService.reviewHouse(
      reviewerId,
      houseId,
      { decision: 'reject', rejectReason: '  Thông tin không chính xác  ' },
      context,
    );

    expect(await houseRow(houseId)).toMatchObject({
      listingStatus: 'rejected',
      rejectReason: 'Thông tin không chính xác',
    });
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM activity_logs WHERE entityType = ? AND entityId = ? AND actionType = ?',
        ['house', houseId, 'house.review.reject'],
      ),
    ).toBe(1);
  });

  it('rejects reviewing a house that is not pending review', async () => {
    const { houseId } = await createReadyHouse();
    const reviewerId = await createUser(sequelize);

    await expect(
      propertyService.reviewHouse(reviewerId, houseId, { decision: 'approve' }, context),
    ).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });
  });
});

describe('admin hide and restore', () => {
  it('hides a published house and notifies the landlord', async () => {
    const { landlordId, houseId } = await createReadyHouse({ listingStatus: 'published' });
    const reviewerId = await createUser(sequelize);

    await propertyService.hideHouseByAdmin(reviewerId, houseId, 'Nội dung sai', context);

    expect(await houseRow(houseId)).toMatchObject({
      listingStatus: 'hidden',
      hiddenByAdmin: 1,
      hiddenReason: 'Nội dung sai',
    });
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM activity_logs WHERE entityType = ? AND entityId = ? AND actionType = ?',
        ['house', houseId, 'house.admin_hide'],
      ),
    ).toBe(1);
    expect(
      await countRows(
        'SELECT COUNT(*) AS total FROM notifications WHERE userId = ? AND title = ?',
        [landlordId, 'Nhà đã bị quản trị viên ẩn'],
      ),
    ).toBe(1);
  });

  it('rejects hiding a house that is not published', async () => {
    const { houseId } = await createReadyHouse();
    const reviewerId = await createUser(sequelize);

    await expect(
      propertyService.hideHouseByAdmin(reviewerId, houseId, null, context),
    ).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });
  });

  it('restores an admin-hidden house to published when KYC is approved', async () => {
    const { houseId } = await createReadyHouse({ listingStatus: 'published' });
    const reviewerId = await createUser(sequelize);
    await updateRow(sequelize, 'houses', houseId, { listingStatus: 'hidden', hiddenByAdmin: true });

    await propertyService.restoreHouseByAdmin(reviewerId, houseId, context);

    expect(await houseRow(houseId)).toMatchObject({
      listingStatus: 'published',
      hiddenByAdmin: 0,
      hiddenReason: null,
    });
  });

  it('restores an admin-hidden house to pending review when KYC is not approved', async () => {
    const { landlordId, houseId } = await createReadyHouse({ listingStatus: 'published' });
    const reviewerId = await createUser(sequelize);
    await updateRow(sequelize, 'houses', houseId, { listingStatus: 'hidden', hiddenByAdmin: true });
    await ensureLandlordProfile(sequelize, landlordId, 'pending');

    await propertyService.restoreHouseByAdmin(reviewerId, houseId, context);

    expect((await houseRow(houseId)).listingStatus).toBe('pending_review');
  });

  it('rejects restoring a house that was not hidden by an admin', async () => {
    const { houseId } = await createReadyHouse({ listingStatus: 'published' });
    const reviewerId = await createUser(sequelize);
    await updateRow(sequelize, 'houses', houseId, { listingStatus: 'hidden', hiddenByAdmin: false });

    await expect(
      propertyService.restoreHouseByAdmin(reviewerId, houseId, context),
    ).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });
  });
});

describe('landlord visibility and admin-hidden guards', () => {
  it('toggles landlord visibility between published and hidden', async () => {
    const { landlordId, houseId } = await createReadyHouse({ listingStatus: 'published' });

    await propertyService.setHouseVisibility(landlordId, houseId, 'hidden', context);
    expect((await houseRow(houseId)).listingStatus).toBe('hidden');

    await propertyService.setHouseVisibility(landlordId, houseId, 'published', context);
    expect((await houseRow(houseId)).listingStatus).toBe('published');
  });

  it('rejects an invalid visibility transition', async () => {
    const { landlordId, houseId } = await createReadyHouse();

    await expect(
      propertyService.setHouseVisibility(landlordId, houseId, 'hidden', context),
    ).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });
  });

  it('blocks landlords from editing or republishing an admin-hidden house', async () => {
    const { landlordId, houseId } = await createReadyHouse({ listingStatus: 'published' });
    await updateRow(sequelize, 'houses', houseId, { listingStatus: 'hidden', hiddenByAdmin: true });

    await expect(
      propertyService.updateHouse(landlordId, houseId, { name: 'Renamed' } as never, context),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      details: { reason: 'house_hidden_by_admin' },
    });

    await expect(
      propertyService.submitHouseForReview(landlordId, houseId, context),
    ).rejects.toMatchObject({
      code: 'LISTING_INVALID_STATE',
      details: { reason: 'house_hidden_by_admin' },
    });

    await expect(
      propertyService.setHouseVisibility(landlordId, houseId, 'published', context),
    ).rejects.toMatchObject({
      code: 'LISTING_INVALID_STATE',
      details: { reason: 'house_hidden_by_admin' },
    });
  });
});

describe('admin listing lists', () => {
  it('separates pending review houses from all admin houses', async () => {
    const landlordId = await createUser(sequelize);
    const pendingId = await createHouse(sequelize, landlordId, { listingStatus: 'pending_review' });
    const publishedId = await createHouse(sequelize, landlordId, { listingStatus: 'published' });

    const pending = await propertyService.listPendingHousesForReview(listQuery);
    expect(pending.houses.map((house) => (house as { id: number }).id)).toContain(pendingId);
    expect(pending.houses.map((house) => (house as { id: number }).id)).not.toContain(publishedId);

    const all = await propertyService.listAllHousesForAdmin(listQuery);
    const allIds = all.houses.map((house) => (house as { id: number }).id);
    expect(allIds).toEqual(expect.arrayContaining([pendingId, publishedId]));
  });
});
