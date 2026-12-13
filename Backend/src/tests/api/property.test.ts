import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryTypes } from 'sequelize';

import { sequelize } from '../../config/database';
import { clearAccessCache } from '../../services/rbac.service';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createBankAccount,
  createContract,
  createHouse,
  createRoleAssignment,
  createRoom,
  createService,
  createUser,
  ensureLandlordProfile,
  findRoleId,
  insertRow,
  nextSequence,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

vi.mock('../../services/media/cloudinary.client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/media/cloudinary.client')>();
  return {
    ...actual,
    buildMediaUrl: (media: { publicId: string; format: string }) =>
      `https://media.test/${media.publicId}.${media.format}`,
    destroyCloudinaryAsset: async () => undefined,
  };
});

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

type AccountRole = 'landlord_manager' | 'admin' | 'tenant' | 'house_manager' | 'house_caretaker' | 'house_accountant';

interface ApiAccount {
  userId: number;
  phone: string;
  agent: Awaited<ReturnType<typeof loginAs>>['agent'];
  accessToken: string;
}

const makeAccount = async (
  roleName: AccountRole,
  options: { houseId?: number; status?: 'active' | 'locked' | 'pending_landlord_upgrade' } = {},
): Promise<ApiAccount> => {
  const phone = `090${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
    status: options.status ?? 'active',
  });
  if (roleName === 'landlord_manager') {
    await ensureLandlordProfile(sequelize, userId);
  }
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: roleName === 'admin' ? 'platform' : roleName === 'landlord_manager' || roleName === 'tenant' ? 'self' : 'house',
    ...(roleName === 'house_manager' || roleName === 'house_caretaker' || roleName === 'house_accountant'
      ? { houseId: options.houseId }
      : {}),
  });
  const { agent, accessToken } = await loginAs(phone, PASSWORD);
  return { userId, phone, agent, accessToken };
};

const makeMedia = async (
  uploadedBy: number,
  purpose: 'house' | 'room' | 'avatar' = 'house',
  status: 'uploaded' | 'attached' | 'pending' = 'uploaded',
): Promise<number> => {
  const n = nextSequence();
  return insertRow(sequelize, 'media_assets', {
    publicId: `rms-test/${purpose}/${n}`,
    resourceType: 'image',
    deliveryType: 'upload',
    format: 'jpg',
    mimeType: 'image/jpeg',
    bytes: 1024,
    purpose,
    status,
    uploadedBy,
  });
};

const makeHouseBody = (overrides: Record<string, unknown> = {}) => ({
  name: `Nhà test ${nextSequence()}`,
  slug: `nha-test-${nextSequence()}`,
  address: '12 Đường Test, TP. Hồ Chí Minh',
  provinceName: 'TP. Hồ Chí Minh',
  description: 'Nhà cho thuê sạch sẽ, đầy đủ tiện nghi.',
  allowDirectPayment: true,
  ...overrides,
});

const getAmenityIds = async (limit = 3): Promise<number[]> => {
  const rows = await sequelize.query<{ id: number }>(
    'SELECT id FROM amenities ORDER BY id LIMIT ?',
    { replacements: [limit], type: QueryTypes.SELECT },
  );
  return rows.map((row) => Number(row.id));
};

const getMediaStatus = async (mediaId: number): Promise<string | undefined> => {
  const rows = await sequelize.query<{ status: string }>(
    'SELECT status FROM media_assets WHERE id = ?',
    { replacements: [mediaId], type: QueryTypes.SELECT },
  );
  return rows[0]?.status;
};

const expectError = (response: { body: { code?: string } }, code: string) => {
  expect(response.body.code).toBe(code);
};

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  await clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('House API', () => {
  it('creates a draft house, lists only the current landlord houses, filters and paginates', async () => {
    const landlord = await makeAccount('landlord_manager');
    const otherLandlord = await makeAccount('landlord_manager');

    const created = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ name: 'Nhà Minh Anh', slug: 'nha-minh-anh' }))
      .expect(201);

    expect(created.body.data.house).toMatchObject({
      landlordId: landlord.userId,
      name: 'Nhà Minh Anh',
      slug: 'nha-minh-anh',
      listingStatus: 'draft',
    });

    const ownHouse = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Quận 1',
      provinceName: 'TP. Hồ Chí Minh',
      listingStatus: 'published',
    });
    await createHouse(sequelize, otherLandlord.userId, { name: 'Nhà người khác' });

    const all = await landlord.agent
      .get('/api/landlord/houses')
      .query({ page: 1, limit: 1 })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(all.body.data).toHaveLength(1);
    expect(all.body.pagination).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });

    const filtered = await landlord.agent
      .get('/api/landlord/houses')
      .query({ listingStatus: 'published', provinceName: 'TP. Hồ Chí Minh', search: 'Quận 1' })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].id).toBe(ownHouse);
  });

  it('validates house creation, coordinates, duplicate slug and bank-account ownership', async () => {
    const landlord = await makeAccount('landlord_manager');

    const invalidCoordinates = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ slug: 'invalid-coordinates', latitude: 10.7 }))
      .expect(400);
    expectError(invalidCoordinates, 'VALIDATION_ERROR');

    const invalidSlug = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ slug: 'Not A Slug' }))
      .expect(400);
    expectError(invalidSlug, 'VALIDATION_ERROR');

    const first = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ slug: 'duplicate-house-slug' }))
      .expect(201);
    const duplicate = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ slug: 'duplicate-house-slug' }))
      .expect(409);
    expectError(duplicate, 'HOUSE_SLUG_TAKEN');

    const invalidBankAccount = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ slug: 'invalid-bank-account', defaultBankAccountId: 987654321 }))
      .expect(422);
    expectError(invalidBankAccount, 'HOUSE_BANK_ACCOUNT_NOT_OWNED');
    expect(first.body.data.house.listingStatus).toBe('draft');
  });

  it('gets, updates and soft-deletes a house; editing a published house returns it to draft', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });

    const detail = await landlord.agent
      .get(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(detail.body.data).toMatchObject({ house: { id: houseId }, summary: { roomsCount: 0, servicesCount: 0 }, images: [] });

    const updated = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Tên nhà đã đổi' })
      .expect(200);
    expect(updated.body.data.house).toMatchObject({ name: 'Tên nhà đã đổi', listingStatus: 'draft' });

    await landlord.agent
      .delete(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
    const afterDelete = await landlord.agent
      .get(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(afterDelete, 'HOUSE_NOT_FOUND');
  });

  it('prevents editing a house while it is pending review and blocks deletion while children exist', async () => {
    const landlord = await makeAccount('landlord_manager');
    const pendingHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'pending_review' });
    const editPending = await landlord.agent
      .patch(`/api/landlord/houses/${pendingHouse}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Không được sửa' })
      .expect(409);
    expectError(editPending, 'STATE_CONFLICT');

    const houseWithRoom = await createHouse(sequelize, landlord.userId);
    await createRoom(sequelize, houseWithRoom);
    const blocked = await landlord.agent
      .delete(`/api/landlord/houses/${houseWithRoom}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(409);
    expectError(blocked, 'HOUSE_DELETE_BLOCKED');
  });

  it('blocks deletion while an active house staff assignment exists', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const staff = await createUser(sequelize);
    await createRoleAssignment(sequelize, {
      userId: staff,
      roleId: await findRoleId(sequelize, 'house_caretaker'),
      scopeType: 'house',
      houseId,
    });

    const response = await landlord.agent
      .delete(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(409);
    expectError(response, 'HOUSE_DELETE_BLOCKED');
  });

  it('blocks every write for a suspended landlord and requires re-review for staff edits', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });
    await sequelize.query('UPDATE landlord_profiles SET kycStatus = ? WHERE userId = ?', {
      replacements: ['suspended', landlord.userId],
    });

    const blockedUpdate = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Không được sửa' })
      .expect(403);
    expectError(blockedUpdate, 'LANDLORD_SUSPENDED');

    const blockedHide = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/visibility`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ listingStatus: 'hidden' })
      .expect(403);
    expectError(blockedHide, 'LANDLORD_SUSPENDED');

    const blockedDelete = await landlord.agent
      .delete(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(403);
    expectError(blockedDelete, 'LANDLORD_SUSPENDED');

    const blockedCreate = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ slug: 'suspended-create' }))
      .expect(403);
    expectError(blockedCreate, 'LANDLORD_SUSPENDED');

    await ensureLandlordProfile(sequelize, landlord.userId, 'approved');

    const manager = await makeAccount('house_manager', { houseId });
    const staffEdit = await manager.agent
      .patch(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(manager.accessToken))
      .send({ name: 'Nhân viên cập nhật' })
      .expect(403);
    expectError(staffEdit, 'FORBIDDEN');

    const staffDelete = await manager.agent
      .delete(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(manager.accessToken))
      .expect(403);
    expectError(staffDelete, 'FORBIDDEN');

    const staffVisibility = await manager.agent
      .patch(`/api/landlord/houses/${houseId}/visibility`)
      .set('Authorization', bearer(manager.accessToken))
      .send({ listingStatus: 'hidden' })
      .expect(403);
    expectError(staffVisibility, 'FORBIDDEN');
  });

  it('freezes content changes while a listing is pending review', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'pending_review' });
    const mediaId = await makeMedia(landlord.userId, 'house');

    const houseEdit = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Không được sửa khi chờ duyệt' })
      .expect(409);
    expectError(houseEdit, 'STATE_CONFLICT');

    const imageCreate = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId, isPrimary: true })
      .expect(409);
    expectError(imageCreate, 'STATE_CONFLICT');

    const roomCreate = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'PENDING-101', priceRoom: '3000000' })
      .expect(409);
    expectError(roomCreate, 'STATE_CONFLICT');

    const detail = await landlord.agent
      .get(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(detail.body.data.house.listingStatus).toBe('pending_review');
  });

  it('returns a published listing to draft when its content changes', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });

    const updated = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Tên nhà đã đổi' })
      .expect(200);

    expect(updated.body.data.house).toMatchObject({
      name: 'Tên nhà đã đổi',
      listingStatus: 'draft',
    });
  });

  it('lets house staff list the houses assigned to them', async () => {
    const landlord = await makeAccount('landlord_manager');
    const assignedHouseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });
    const otherHouseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });
    const manager = await makeAccount('house_manager', { houseId: assignedHouseId });

    const list = await manager.agent
      .get('/api/landlord/houses')
      .set('Authorization', bearer(manager.accessToken))
      .expect(200);

    const ids = list.body.data.map((house: { id: number }) => Number(house.id));
    expect(ids).toContain(assignedHouseId);
    expect(ids).not.toContain(otherHouseId);
  });

  it('allows reusing a house slug and room number after a soft delete', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, { slug: 'reusable-slug' });

    await landlord.agent
      .delete(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);

    const recreated = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({ slug: 'reusable-slug' }))
      .expect(201);
    const recreatedHouseId = Number(recreated.body.data.house.id);
    expect(recreated.body.data.house.slug).toBe('reusable-slug');

    const createdRoom = await landlord.agent
      .post(`/api/landlord/houses/${recreatedHouseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'A-101', priceRoom: '3000000' })
      .expect(201);
    const roomId = Number(createdRoom.body.data.room.id);

    await landlord.agent
      .delete(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);

    const recreatedRoom = await landlord.agent
      .post(`/api/landlord/houses/${recreatedHouseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'A-101', priceRoom: '3000000' })
      .expect(201);
    expect(recreatedRoom.body.data.room.roomNumber).toBe('A-101');
  });

  it('runs the draft -> pending review -> approved -> hidden -> published lifecycle', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const created = await landlord.agent
      .post('/api/landlord/houses')
      .set('Authorization', bearer(landlord.accessToken))
      .send(makeHouseBody({
        slug: 'house-review-approved',
        latitude: 10.762622,
        longitude: 106.660172,
        allowDirectPayment: false,
      }))
      .expect(201);
    const houseId = Number(created.body.data.house.id);

    const notReady = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/submit-review`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(422);
    expectError(notReady, 'LISTING_NOT_SUBMITTABLE');

    const mediaId = await makeMedia(landlord.userId, 'house');
    await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId, isPrimary: true, sortOrder: 0 })
      .expect(201);
    await landlord.agent
      .post(`/api/landlord/houses/${houseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'A-101', priceRoom: '3500000', maxPeople: 2 })
      .expect(201);

    const lifecycleBankId = await createBankAccount(sequelize, landlord.userId, {
      isDefault: true,
    });
    await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/payment-settings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ allowDirectPayment: true, defaultBankAccountId: lifecycleBankId })
      .expect(200);

    const submitted = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/submit-review`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(submitted.body.data.house.listingStatus).toBe('pending_review');

    const pendingList = await admin.agent
      .get('/api/admin/houses/pending-review')
      .query({ page: 1, limit: 10 })
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(pendingList.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ id: houseId })]));

    await admin.agent
      .get(`/api/admin/houses/${houseId}`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);

    const forbiddenEdit = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Không sửa khi chờ duyệt' })
      .expect(409);
    expectError(forbiddenEdit, 'STATE_CONFLICT');

    const approved = await admin.agent
      .post(`/api/admin/houses/${houseId}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'approve' })
      .expect(200);
    expect(approved.body.data.house).toMatchObject({ listingStatus: 'published', reviewedBy: admin.userId });

    const repeatedReview = await admin.agent
      .post(`/api/admin/houses/${houseId}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'approve' })
      .expect(409);
    expectError(repeatedReview, 'LISTING_INVALID_STATE');

    await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/visibility`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ visibility: 'hidden' })
      .expect(200);
    const visibleAgain = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/visibility`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ visibility: 'published' })
      .expect(200);
    expect(visibleAgain.body.data.house.listingStatus).toBe('published');
  });

  it('supports rejection with a reason, rejects missing reasons and prevents invalid visibility transitions', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'pending_review' });

    const missingReason = await admin.agent
      .post(`/api/admin/houses/${houseId}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'reject', rejectReason: '   ' })
      .expect(400);
    expectError(missingReason, 'VALIDATION_ERROR');

    const rejected = await admin.agent
      .post(`/api/admin/houses/${houseId}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'reject', rejectReason: 'Thiếu thông tin pháp lý.' })
      .expect(200);
    expect(rejected.body.data.house).toMatchObject({ listingStatus: 'rejected', rejectReason: 'Thiếu thông tin pháp lý.' });

    const badTransition = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/visibility`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ visibility: 'published' })
      .expect(409);
    expectError(badTransition, 'LISTING_INVALID_STATE');

    const badReviewState = await admin.agent
      .post(`/api/admin/houses/${houseId}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'approve' })
      .expect(409);
    expectError(badReviewState, 'LISTING_INVALID_STATE');
  });

  it('validates house ids, visibility payloads and admin permissions', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const invalidId = await landlord.agent
      .get('/api/landlord/houses/0')
      .set('Authorization', bearer(landlord.accessToken))
      .expect(400);
    expectError(invalidId, 'VALIDATION_ERROR');

    const invalidVisibility = await landlord.agent
      .patch(`/api/landlord/houses/${await createHouse(sequelize, landlord.userId)}/visibility`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ visibility: 'draft' })
      .expect(400);
    expectError(invalidVisibility, 'VALIDATION_ERROR');

    const noAdmin = await tenant.agent
      .get('/api/admin/houses/pending-review')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(noAdmin, 'FORBIDDEN');

    await createApiClient().get('/api/landlord/houses').expect(401);
  });
});

describe('House and room image API', () => {
  it('attaches house images, enforces media ownership/purpose/state, changes primary and promotes the next image on deletion', async () => {
    const landlord = await makeAccount('landlord_manager');
    const other = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const firstMedia = await makeMedia(landlord.userId, 'house');
    const secondMedia = await makeMedia(landlord.userId, 'house');
    const foreignMedia = await makeMedia(other.userId, 'house');
    const wrongPurpose = await makeMedia(landlord.userId, 'room');
    const pendingMedia = await makeMedia(landlord.userId, 'house', 'pending');

    const foreign = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: foreignMedia })
      .expect(403);
    expectError(foreign, 'FORBIDDEN');

    const mismatched = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: wrongPurpose })
      .expect(422);
    expectError(mismatched, 'UPLOAD_CONTENT_MISMATCH');

    const notUploaded = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: pendingMedia })
      .expect(409);
    expectError(notUploaded, 'STATE_CONFLICT');

    const missingUpload = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: 987654321 })
      .expect(422);
    expectError(missingUpload, 'UPLOAD_NOT_FOUND');

    const first = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: firstMedia, isPrimary: true, sortOrder: 10 })
      .expect(201);
    const firstImageRows = await sequelize.query<{ id: number }>(
      'SELECT id FROM house_images WHERE houseId = ? AND mediaId = ?',
      { replacements: [houseId, firstMedia], type: QueryTypes.SELECT },
    );
    const firstImageId = Number(firstImageRows[0]?.id);
    expect(first.body.data.image).toMatchObject({ id: firstImageId, mediaId: firstMedia, isPrimary: true });
    expect(await getMediaStatus(firstMedia)).toBe('attached');

    const duplicate = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: firstMedia })
      .expect(409);
    expectError(duplicate, 'DUPLICATE_RESOURCE');

    const second = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: secondMedia, sortOrder: 20 })
      .expect(201);
    const secondImageRows = await sequelize.query<{ id: number }>(
      'SELECT id FROM house_images WHERE houseId = ? AND mediaId = ?',
      { replacements: [houseId, secondMedia], type: QueryTypes.SELECT },
    );
    const secondImageId = Number(secondImageRows[0]?.id);
    expect(second.body.data.image).toMatchObject({ id: secondImageId, mediaId: secondMedia, isPrimary: false });

    const primaryImageResponse = await landlord.agent
      .put(`/api/landlord/houses/${houseId}/images/${secondImageId}/primary`)
      .set('Authorization', bearer(landlord.accessToken));
    expect(primaryImageResponse.status, JSON.stringify(primaryImageResponse.body)).toBe(200);
    const detail = await landlord.agent
      .get(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(detail.body.data.images).toHaveLength(2);
    expect(detail.body.data.images.find((image: { id: number }) => image.id === secondImageId)).toMatchObject({
      id: secondImageId,
      mediaId: secondMedia,
      isPrimary: true,
    });
    expect(detail.body.data.images.filter((image: { isPrimary: boolean }) => image.isPrimary)).toHaveLength(1);
    expect(detail.body.data.images.find((image: { id: number }) => image.id === secondImageId).isPrimary).toBe(true);

    await landlord.agent
      .delete(`/api/landlord/houses/${houseId}/images/${secondImageId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
    const afterDelete = await landlord.agent
      .get(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(afterDelete.body.data.images).toHaveLength(1);
    expect(afterDelete.body.data.images[0]).toMatchObject({ id: firstImageId, isPrimary: true });

    const unknownImage = await landlord.agent
      .delete(`/api/landlord/houses/${houseId}/images/987654321`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(unknownImage, 'IMAGE_NOT_FOUND');
  });

  it('covers room image attach, primary selection, deletion and room-scoped image isolation', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const otherRoomId = await createRoom(sequelize, houseId);
    const mediaA = await makeMedia(landlord.userId, 'room');
    const mediaB = await makeMedia(landlord.userId, 'room');

    const created = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: mediaA, isPrimary: true })
      .expect(201);
    const imageId = Number(created.body.data.images.id ?? created.body.data.images[0]?.id);
    expect(await getMediaStatus(mediaA)).toBe('attached');

    const second = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: mediaB })
      .expect(201);
    const secondImageId = Number(second.body.data.images.id);

    const wrongRoomImage = await landlord.agent
      .put(`/api/landlord/rooms/${otherRoomId}/images/${imageId}/primary`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(wrongRoomImage, 'IMAGE_NOT_FOUND');

    await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/images/${secondImageId}/primary`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    const detail = await landlord.agent
      .get(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(detail.body.data.images.filter((image: { isPrimary: boolean }) => image.isPrimary)).toHaveLength(1);

    await landlord.agent
      .delete(`/api/landlord/rooms/${roomId}/images/${secondImageId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
    const afterDelete = await landlord.agent
      .get(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(afterDelete.body.data.images).toHaveLength(1);
    expect(afterDelete.body.data.images[0]).toMatchObject({ id: imageId, isPrimary: true });
  });
});

describe('Room API', () => {
  it('lists rooms with filters and pagination, creates a room and returns the full room detail', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const availableRoom = await createRoom(sequelize, houseId, { roomNumber: 'P-101', status: 'available' });
    await createRoom(sequelize, houseId, { roomNumber: 'P-102', status: 'maintenance' });

    const list = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/rooms`)
      .query({ status: 'available', isListed: 'true', page: 1, limit: 5 })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(availableRoom);

    const created = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'P-103', priceRoom: '4200000.50', maxPeople: 3 })
      .expect(201);
    const roomId = Number(created.body.data.room.id);
    expect(created.body.data.room).toMatchObject({ roomNumber: 'P-103', depositAmount: '0', maxPeople: 3, version: 0 });

    const detail = await landlord.agent
      .get(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(detail.body.data).toMatchObject({ room: { id: roomId }, images: [], amenities: [], assets: [], services: [] });
  });

  it('rejects unknown houses, duplicate room numbers and invalid create/update payloads', async () => {
    const landlord = await makeAccount('landlord_manager');
    const unknownHouse = await landlord.agent
      .post('/api/landlord/houses/987654321/rooms')
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'P-1', priceRoom: '1000000' })
      .expect(404);
    expectError(unknownHouse, 'HOUSE_NOT_FOUND');

    const houseId = await createHouse(sequelize, landlord.userId);
    await createRoom(sequelize, houseId, { roomNumber: 'P-1' });
    const duplicate = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'P-1', priceRoom: '1000000' })
      .expect(409);
    expectError(duplicate, 'ROOM_NUMBER_TAKEN');

    const invalidPrice = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'P-2', priceRoom: '-100' })
      .expect(400);
    expectError(invalidPrice, 'VALIDATION_ERROR');

    const invalidArea = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/rooms`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ roomNumber: 'P-3', priceRoom: '1000000', area: '0' })
      .expect(400);
    expectError(invalidArea, 'VALIDATION_ERROR');
  });

  it('updates a room with optimistic locking and rejects stale versions and capacity below occupancy', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId, { roomNumber: 'P-201', currentPeople: 2, maxPeople: 3 });

    const updated = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ version: 0, roomNumber: 'P-202', priceRoom: '5000000' })
      .expect(200);
    expect(updated.body.data.room).toMatchObject({ roomNumber: 'P-202', version: 1, priceRoom: '5000000.00' });

    const stale = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ version: 0, description: 'Update với version cũ' })
      .expect(409);
    expectError(stale, 'VERSION_CONFLICT');

    const capacity = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ version: 1, maxPeople: 1 })
      .expect(422);
    expectError(capacity, 'ROOM_CAPACITY_INVALID');

    const emptyUpdate = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ version: 1 })
      .expect(400);
    expectError(emptyUpdate, 'VALIDATION_ERROR');
  });

  it('blocks deleting occupied, non-available, actively contracted or held-deposit rooms', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenantId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlord.userId);
    const occupied = await createRoom(sequelize, houseId, { roomNumber: 'OCC', currentPeople: 1 });
    const maintenance = await createRoom(sequelize, houseId, { roomNumber: 'MAINT', status: 'maintenance' });
    const contracted = await createRoom(sequelize, houseId, { roomNumber: 'CONTRACT' });
    const deposited = await createRoom(sequelize, houseId, { roomNumber: 'DEPOSIT' });
    await createContract(sequelize, { roomId: contracted, landlordId: landlord.userId, tenantId }, { status: 'active' });
    await insertRow(sequelize, 'deposits', {
      userId: tenantId,
      roomId: deposited,
      amount: '1000000.00',
      status: 'held',
      depositCode: `DPT-${nextSequence()}`,
      expiredAt: new Date(Date.now() + 86_400_000),
    });

    for (const roomId of [occupied, maintenance, contracted, deposited]) {
      const response = await landlord.agent
        .delete(`/api/landlord/rooms/${roomId}`)
        .set('Authorization', bearer(landlord.accessToken))
        .expect(409);
      expectError(response, 'ROOM_DELETE_BLOCKED');
    }
  });

  it('soft-deletes an eligible room and cleans up its attached images, amenities, assets and service assignments', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId, { roomNumber: 'DELETE-ME' });
    const mediaId = await makeMedia(landlord.userId, 'room');
    const amenityIds = await getAmenityIds(1);
    const serviceId = await createService(sequelize, houseId);

    await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId, isPrimary: true })
      .expect(201);
    if (amenityIds.length) {
      await landlord.agent
        .put(`/api/landlord/rooms/${roomId}/amenities`)
        .set('Authorization', bearer(landlord.accessToken))
        .send({ amenityIds })
        .expect(200);
    }
    const asset = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/assets`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Máy lạnh', quantity: 1 })
      .expect(201);
    await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ serviceId, quantity: '1' })
      .expect(201);

    await landlord.agent
      .delete(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
    const detail = await landlord.agent
      .get(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(detail, 'ROOM_NOT_FOUND');

    const childCounts = await sequelize.query<{ images: number; amenities: number; assets: number; services: number }>(
      `SELECT
        (SELECT COUNT(*) FROM room_images WHERE roomId = ?) AS images,
        (SELECT COUNT(*) FROM room_amenities WHERE roomId = ?) AS amenities,
        (SELECT COUNT(*) FROM room_assets WHERE roomId = ?) AS assets,
        (SELECT COUNT(*) FROM room_services WHERE roomId = ?) AS services`,
      { replacements: [roomId, roomId, roomId, roomId], type: QueryTypes.SELECT },
    );
    expect(childCounts[0]).toMatchObject({ images: 0, amenities: 0, assets: 0, services: 0 });
    expect(await getMediaStatus(mediaId)).toMatch(/^(delete_pending|deleted)$/);
    expect(asset.body.data.asset.name).toBe('Máy lạnh');
  });

  it('validates room route params and rejects access from a different landlord', async () => {
    const owner = await makeAccount('landlord_manager');
    const stranger = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, owner.userId);
    const roomId = await createRoom(sequelize, houseId);

    const invalidParam = await owner.agent
      .get('/api/landlord/rooms/nope')
      .set('Authorization', bearer(owner.accessToken))
      .expect(400);
    expectError(invalidParam, 'VALIDATION_ERROR');

    const forbidden = await stranger.agent
      .get(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(stranger.accessToken))
      .expect(403);
    expectError(forbidden, 'FORBIDDEN');
  });
});

describe('Room amenities and assets API', () => {
  it('lists house amenities with pagination/search and replaces room amenities including empty and duplicate ids', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const amenityIds = await getAmenityIds(3);
    expect(amenityIds.length).toBeGreaterThanOrEqual(2);

    const list = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/amenities`)
      .query({ page: 1, limit: 2 })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(list.body.data).toHaveLength(2);
    const firstName = String(list.body.data[0].name).slice(0, 3);
    const search = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/amenities`)
      .query({ search: firstName })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(search.body.data.length).toBeGreaterThan(0);

    const replaced = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/amenities`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ amenityIds: [amenityIds[0], amenityIds[1], amenityIds[0]] })
      .expect(200);
    expect(replaced.body.data.amenities).toHaveLength(2);

    const invalidAmenity = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/amenities`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ amenityIds: [amenityIds[0], 987654321] })
      .expect(404);
    expectError(invalidAmenity, 'AMENITY_NOT_FOUND');
    const afterFailedReplacement = await landlord.agent
      .get(`/api/landlord/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(afterFailedReplacement.body.data.amenities).toHaveLength(2);

    const cleared = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/amenities`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ amenityIds: [] })
      .expect(200);
    expect(cleared.body.data.amenities).toEqual([]);
  });

  it('creates, lists, updates and deletes room assets and rejects missing or cross-room assets', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomA = await createRoom(sequelize, houseId);
    const roomB = await createRoom(sequelize, houseId);

    const created = await landlord.agent
      .post(`/api/landlord/rooms/${roomA}/assets`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Tủ lạnh', quantity: 1, conditionStatus: 'good', note: 'Mới' })
      .expect(201);
    const assetId = Number(created.body.data.asset.id);
    expect(created.body.data.asset).toMatchObject({ name: 'Tủ lạnh', quantity: 1, conditionStatus: 'good', note: 'Mới' });

    const list = await landlord.agent
      .get(`/api/landlord/rooms/${roomA}/assets`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(list.body.data.assets).toEqual([expect.objectContaining({ id: assetId })]);

    const updated = await landlord.agent
      .patch(`/api/landlord/rooms/${roomA}/assets/${assetId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ quantity: 2, conditionStatus: 'damaged', note: null })
      .expect(200);
    expect(updated.body.data.asset).toMatchObject({ quantity: 2, conditionStatus: 'damaged', note: null });

    const crossRoom = await landlord.agent
      .patch(`/api/landlord/rooms/${roomB}/assets/${assetId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ quantity: 3 })
      .expect(404);
    expectError(crossRoom, 'ASSET_NOT_FOUND');

    const emptyUpdate = await landlord.agent
      .patch(`/api/landlord/rooms/${roomA}/assets/${assetId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(400);
    expectError(emptyUpdate, 'VALIDATION_ERROR');

    await landlord.agent
      .delete(`/api/landlord/rooms/${roomA}/assets/${assetId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
    const missing = await landlord.agent
      .delete(`/api/landlord/rooms/${roomA}/assets/${assetId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(missing, 'ASSET_NOT_FOUND');
  });
});

describe('Service API', () => {
  it('creates, lists, gets, updates and deactivates services while maintaining price history', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const created = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Điện', unit: 'kWh', price: '3500', calcType: 'meter', effectiveFrom: yesterday })
      .expect(201);
    const serviceId = Number(created.body.data.service.id);
    expect(created.body.data.service).toMatchObject({ name: 'Điện', price: '3500', isActive: true });

    const list = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/services`)
      .query({ isActive: 'true', search: 'Điện' })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(list.body.data).toEqual([expect.objectContaining({ id: serviceId })]);

    const detail = await landlord.agent
      .get(`/api/landlord/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(detail.body.data.service.id).toBe(serviceId);

    const today = new Date().toISOString().slice(0, 10);
    const updated = await landlord.agent
      .patch(`/api/landlord/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Điện sinh hoạt', price: '4000', effectiveFrom: today })
      .expect(200);
    expect(updated.body.data.service).toMatchObject({ name: 'Điện sinh hoạt', price: '4000' });

    const history = await landlord.agent
      .get(`/api/landlord/services/${serviceId}/price-history`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(history.body.data.history).toHaveLength(2);
    expect(history.body.data.history[0]).toMatchObject({ price: '4000.00', effectiveFrom: today });

    await landlord.agent
      .delete(`/api/landlord/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
    const inactiveList = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/services`)
      .query({ isActive: 'false' })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(inactiveList.body.data).toEqual([expect.objectContaining({ id: serviceId, isActive: false })]);

    await landlord.agent
      .delete(`/api/landlord/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
  });

  it('rejects duplicate service names, future initial prices, invalid payloads and duplicate price effective dates', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    await createService(sequelize, houseId, { name: 'Nước' });

    const duplicate = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Nước', unit: 'm3', price: '12000', calcType: 'per_room' })
      .expect(409);
    expectError(duplicate, 'SERVICE_NAME_TAKEN');

    const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const futureInitial = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: 'Internet', unit: 'tháng', price: '100000', effectiveFrom: future })
      .expect(400);
    expectError(futureInitial, 'VALIDATION_ERROR');

    const invalid = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ name: '', unit: 'm3', price: '-1' })
      .expect(400);
    expectError(invalid, 'VALIDATION_ERROR');

    const serviceId = await createService(sequelize, houseId, { name: 'Internet' });
    const today = new Date().toISOString().slice(0, 10);
    const existingDate = await landlord.agent
      .post(`/api/landlord/services/${serviceId}/price-history`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ price: '150000', effectiveFrom: today })
      .expect(201);
    expect(existingDate.body.data.service.price).toBe('150000');

    const duplicateDate = await landlord.agent
      .post(`/api/landlord/services/${serviceId}/price-history`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ price: '160000', effectiveFrom: today })
      .expect(409);
    expectError(duplicateDate, 'SERVICE_PRICE_DATE_TAKEN');
  });

  it('keeps future-effective prices from changing today price and rejects updates with no changes or reused effective dates', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const serviceId = await createService(sequelize, houseId, { name: 'Giữ xe', price: '100000' });
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

    const futurePrice = await landlord.agent
      .post(`/api/landlord/services/${serviceId}/price-history`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ price: '120000', effectiveFrom: tomorrow })
      .expect(201);
    expect(futurePrice.body.data.service.price).toBe('100000.00');

    const sameDateUpdate = await landlord.agent
      .patch(`/api/landlord/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ price: '130000', effectiveFrom: tomorrow })
      .expect(409);
    expectError(sameDateUpdate, 'SERVICE_PRICE_DATE_TAKEN');

    const empty = await landlord.agent
      .patch(`/api/landlord/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ effectiveFrom: tomorrow })
      .expect(400);
    expectError(empty, 'VALIDATION_ERROR');
  });

  it('enforces house ownership and service existence for service detail and price history', async () => {
    const owner = await makeAccount('landlord_manager');
    const stranger = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, owner.userId);
    const serviceId = await createService(sequelize, houseId);

    const forbidden = await stranger.agent
      .get(`/api/landlord/services/${serviceId}`)
      .set('Authorization', bearer(stranger.accessToken))
      .expect(403);
    expectError(forbidden, 'FORBIDDEN');

    const missing = await owner.agent
      .get('/api/landlord/services/987654321/price-history')
      .set('Authorization', bearer(owner.accessToken))
      .expect(404);
    expectError(missing, 'SERVICE_NOT_FOUND');

    const missingService = await owner.agent
      .get('/api/landlord/services/987654321')
      .set('Authorization', bearer(owner.accessToken))
      .expect(404);
    expectError(missingService, 'SERVICE_NOT_FOUND');
  });
});

describe('Room service assignment API', () => {
  it('assigns, lists, upserts, updates and removes services applied to a room', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const serviceId = await createService(sequelize, houseId, { price: '3500' });

    const assigned = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ serviceId, quantity: '2.5', customPrice: '3000' })
      .expect(201);
    expect(assigned.body.data.service).toMatchObject({ roomId, serviceId, quantity: '2.5', customPrice: '3000' });

    const list = await landlord.agent
      .get(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(list.body.data.services).toEqual([expect.objectContaining({ serviceId, service: expect.objectContaining({ id: serviceId }) })]);

    const upserted = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ serviceId, quantity: '3' })
      .expect(201);
    expect(upserted.body.data.service).toMatchObject({ quantity: '3', customPrice: null });

    const updated = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ quantity: '4', customPrice: '5000' })
      .expect(200);
    expect(updated.body.data.service).toMatchObject({ quantity: '4', customPrice: '5000' });

    await landlord.agent
      .delete(`/api/landlord/rooms/${roomId}/services/${serviceId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(204);
    const afterDelete = await landlord.agent
      .get(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(afterDelete.body.data.services).toEqual([]);
  });

  it('rejects invalid quantities, inactive or other-house services and missing assignments', async () => {
    const landlord = await makeAccount('landlord_manager');
    const otherLandlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const otherHouseId = await createHouse(sequelize, otherLandlord.userId);
    const roomId = await createRoom(sequelize, houseId);
    const foreignService = await createService(sequelize, otherHouseId);
    const validService = await createService(sequelize, houseId);
    const inactiveService = await createService(sequelize, houseId);
    await sequelize.query('UPDATE services SET isActive = 0 WHERE id = ?', { replacements: [inactiveService] });

    const invalidQuantity = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ serviceId: validService, quantity: '0' })
      .expect(422);
    expectError(invalidQuantity, 'ROOM_SERVICE_QUANTITY_INVALID');

    const wrongHouse = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ serviceId: foreignService, quantity: '1' })
      .expect(404);
    expectError(wrongHouse, 'SERVICE_NOT_FOUND');

    const inactive = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ serviceId: inactiveService, quantity: '1' })
      .expect(404);
    expectError(inactive, 'SERVICE_NOT_FOUND');

    const missingAssignment = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/services/${inactiveService}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ quantity: '2' })
      .expect(404);
    expectError(missingAssignment, 'SERVICE_NOT_FOUND');

    const missingDelete = await landlord.agent
      .delete(`/api/landlord/rooms/${roomId}/services/${inactiveService}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(missingDelete, 'SERVICE_NOT_FOUND');

    const noChanges = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/services/${foreignService}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(400);
    expectError(noChanges, 'VALIDATION_ERROR');
  });
});

describe('House payment settings API', () => {
  it('updates payment settings, validates modes, bank ownership and pending review state', async () => {
    const landlord = await makeAccount('landlord_manager');
    const other = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const bankId = await createBankAccount(sequelize, landlord.userId);
    const foreignBankId = await createBankAccount(sequelize, other.userId);

    const updated = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/payment-settings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ defaultBankAccountId: bankId })
      .expect(200);
    expect(updated.body.data.house).toMatchObject({
      allowDirectPayment: true,
      defaultBankAccountId: bankId,
    });

    const empty = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/payment-settings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(400);
    expectError(empty, 'VALIDATION_ERROR');

    const foreignBank = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/payment-settings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ defaultBankAccountId: foreignBankId })
      .expect(422);
    expectError(foreignBank, 'HOUSE_BANK_ACCOUNT_NOT_OWNED');

    const noBankHouseId = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
      allowDirectPayment: true,
    });
    const noBank = await landlord.agent
      .patch(`/api/landlord/houses/${noBankHouseId}/payment-settings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ allowDirectPayment: true })
      .expect(422);
    expectError(noBank, 'LISTING_NOT_SUBMITTABLE');

    const pendingHouseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'pending_review' });
    const pending = await landlord.agent
      .patch(`/api/landlord/houses/${pendingHouseId}/payment-settings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ allowDirectPayment: true })
      .expect(409);
    expectError(pending, 'STATE_CONFLICT');

    const notOwner = await other.agent
      .patch(`/api/landlord/houses/${houseId}/payment-settings`)
      .set('Authorization', bearer(other.accessToken))
      .send({ allowDirectPayment: true })
      .expect(403);
    expectError(notOwner, 'FORBIDDEN');
  });
});

describe('Room status API', () => {
  it('toggles available/maintenance status with optimistic versioning and locks other states', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const roomId = await createRoom(sequelize, houseId);

    const toMaintenance = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/status`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'maintenance', version: 0 })
      .expect(200);
    expect(toMaintenance.body.data.room).toMatchObject({ status: 'maintenance', version: 1 });

    const stale = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/status`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'available', version: 0 })
      .expect(409);
    expectError(stale, 'VERSION_CONFLICT');

    const backToAvailable = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/status`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'available', version: 1 })
      .expect(200);
    expect(backToAvailable.body.data.room).toMatchObject({ status: 'available', version: 2 });

    const invalidStatus = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/status`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'full', version: 2 })
      .expect(400);
    expectError(invalidStatus, 'VALIDATION_ERROR');

    const reservedRoomId = await createRoom(sequelize, houseId, { status: 'reserved' });
    const locked = await landlord.agent
      .patch(`/api/landlord/rooms/${reservedRoomId}/status`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'available', version: 0 })
      .expect(409);
    expectError(locked, 'ROOM_STATUS_LOCKED');

    const missing = await landlord.agent
      .patch('/api/landlord/rooms/987654321/status')
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'available', version: 0 })
      .expect(404);
    expectError(missing, 'ROOM_NOT_FOUND');
  });
});

describe('Image update API', () => {
  it('patches house and room image sort order and primary flag', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const houseMediaA = await makeMedia(landlord.userId, 'house');
    const houseMediaB = await makeMedia(landlord.userId, 'house');

    const firstHouseImage = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: houseMediaA, isPrimary: true })
      .expect(201);
    const firstHouseImageId = Number(firstHouseImage.body.data.image.id);
    const secondHouseImage = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: houseMediaB })
      .expect(201);
    const secondHouseImageId = Number(secondHouseImage.body.data.image.id);

    const patchedHouseImage = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/images/${secondHouseImageId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ sortOrder: 5, isPrimary: true })
      .expect(200);
    expect(patchedHouseImage.body.data.image).toMatchObject({
      id: secondHouseImageId,
      sortOrder: 5,
      isPrimary: true,
    });

    const houseDetail = await landlord.agent
      .get(`/api/landlord/houses/${houseId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    const primaryHouseImages = houseDetail.body.data.images.filter((image: { isPrimary: boolean }) => image.isPrimary);
    expect(primaryHouseImages).toHaveLength(1);
    expect(primaryHouseImages[0].id).toBe(secondHouseImageId);
    expect(houseDetail.body.data.images.find((image: { id: number }) => image.id === firstHouseImageId)).toMatchObject({
      isPrimary: false,
    });

    const emptyPatch = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/images/${secondHouseImageId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(400);
    expectError(emptyPatch, 'VALIDATION_ERROR');

    const missingImage = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/images/987654321`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ sortOrder: 1 })
      .expect(404);
    expectError(missingImage, 'IMAGE_NOT_FOUND');

    const roomId = await createRoom(sequelize, houseId);
    const roomMedia = await makeMedia(landlord.userId, 'room');
    const roomImage = await landlord.agent
      .post(`/api/landlord/rooms/${roomId}/images`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ mediaId: roomMedia })
      .expect(201);
    const roomImageId = Number(roomImage.body.data.images.id);

    const patchedRoomImage = await landlord.agent
      .patch(`/api/landlord/rooms/${roomId}/images/${roomImageId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ sortOrder: 3, isPrimary: true })
      .expect(200);
    expect(patchedRoomImage.body.data.image).toMatchObject({
      id: roomImageId,
      sortOrder: 3,
      isPrimary: true,
    });

    const missingRoomImage = await landlord.agent
      .patch(`/api/landlord/rooms/987654321/images/${roomImageId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ sortOrder: 4 })
      .expect(404);
    expectError(missingRoomImage, 'ROOM_NOT_FOUND');
  });
});

describe('Room service replacement API', () => {
  it('replaces the full room service list and validates the payload', async () => {
    const landlord = await makeAccount('landlord_manager');
    const other = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const otherHouseId = await createHouse(sequelize, other.userId);
    const roomId = await createRoom(sequelize, houseId);
    const serviceA = await createService(sequelize, houseId, { price: '3500' });
    const serviceB = await createService(sequelize, houseId, { price: '2000' });
    const foreignService = await createService(sequelize, otherHouseId);
    const inactiveService = await createService(sequelize, houseId);
    await updateRow(sequelize, 'services', inactiveService, { isActive: false });

    const replaced = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({
        services: [
          { serviceId: serviceA, quantity: '2.5', customPrice: '3000' },
          { serviceId: serviceB },
        ],
      })
      .expect(200);
    expect(replaced.body.data.services).toHaveLength(2);
    const replacedIds = replaced.body.data.services.map((item: { serviceId: number }) => item.serviceId);
    expect(replacedIds.sort()).toEqual([serviceA, serviceB].sort());
    const replacedA = replaced.body.data.services.find((item: { serviceId: number }) => item.serviceId === serviceA);
    expect(Number(replacedA.quantity)).toBeCloseTo(2.5);
    expect(Number(replacedA.customPrice)).toBeCloseTo(3000);

    const trimmed = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ services: [{ serviceId: serviceB }] })
      .expect(200);
    expect(trimmed.body.data.services).toHaveLength(1);
    expect(trimmed.body.data.services[0]).toMatchObject({ serviceId: serviceB });

    const duplicate = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ services: [{ serviceId: serviceA }, { serviceId: serviceA }] })
      .expect(400);
    expectError(duplicate, 'VALIDATION_ERROR');

    const foreign = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ services: [{ serviceId: foreignService }] })
      .expect(404);
    expectError(foreign, 'SERVICE_NOT_FOUND');

    const inactive = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ services: [{ serviceId: inactiveService }] })
      .expect(404);
    expectError(inactive, 'SERVICE_NOT_FOUND');

    const cleared = await landlord.agent
      .put(`/api/landlord/rooms/${roomId}/services`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ services: [] })
      .expect(200);
    expect(cleared.body.data.services).toEqual([]);
  });
});

describe('Admin house queue and moderation shortcuts', () => {
  it('lists the admin queue with filters and exposes approve/reject/hide shortcuts', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const tenant = await makeAccount('tenant');

    const pendingHouse = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'pending_review',
      allowDirectPayment: false,
    });
    await updateRow(sequelize, 'houses', pendingHouse, {
      description: 'Nhà đã sẵn sàng để duyệt.',
      latitude: '10.7769000',
      longitude: '106.7009000',
    });
    const pendingMedia = await makeMedia(landlord.userId, 'house');
    await insertRow(sequelize, 'house_images', {
      houseId: pendingHouse,
      mediaId: pendingMedia,
      isPrimary: true,
      sortOrder: 0,
    });
    await createRoom(sequelize, pendingHouse);
    const pendingBankId = await createBankAccount(sequelize, landlord.userId, {
      isDefault: true,
    });
    await updateRow(sequelize, 'houses', pendingHouse, {
      allowDirectPayment: true,
      defaultBankAccountId: pendingBankId,
    });
    const publishedHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });
    await createHouse(sequelize, landlord.userId, { listingStatus: 'draft' });

    const queue = await admin.agent
      .get('/api/admin/houses')
      .query({ listingStatus: 'pending_review', page: 1, limit: 10 })
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    const queueIds = queue.body.data.map((house: { id: number }) => house.id);
    expect(queueIds).toContain(pendingHouse);
    expect(queueIds).not.toContain(publishedHouse);

    const noAdmin = await tenant.agent
      .get('/api/admin/houses')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(noAdmin, 'FORBIDDEN');

    const approved = await admin.agent
      .post(`/api/admin/houses/${pendingHouse}/approve`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(approved.body.data.house).toMatchObject({ listingStatus: 'published', reviewedBy: admin.userId });

    const hidden = await admin.agent
      .post(`/api/admin/houses/${publishedHouse}/hide`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ reason: 'Thông tin không chính xác' })
      .expect(200);
    expect(hidden.body.data.house.listingStatus).toBe('hidden');

    const rejectTarget = await createHouse(sequelize, landlord.userId, { listingStatus: 'pending_review' });
    const missingReason = await admin.agent
      .post(`/api/admin/houses/${rejectTarget}/reject`)
      .set('Authorization', bearer(admin.accessToken))
      .send({})
      .expect(400);
    expectError(missingReason, 'VALIDATION_ERROR');

    const rejected = await admin.agent
      .post(`/api/admin/houses/${rejectTarget}/reject`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ rejectReason: 'Thiếu giấy tờ pháp lý' })
      .expect(200);
    expect(rejected.body.data.house).toMatchObject({
      listingStatus: 'rejected',
      rejectReason: 'Thiếu giấy tờ pháp lý',
    });

    const hideWrongState = await admin.agent
      .post(`/api/admin/houses/${rejectTarget}/hide`)
      .set('Authorization', bearer(admin.accessToken))
      .send({})
      .expect(409);
    expectError(hideWrongState, 'LISTING_INVALID_STATE');
  });

  it('prevents landlords from republishing an admin-hidden listing', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });

    await admin.agent
      .post(`/api/admin/houses/${houseId}/hide`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ reason: 'Thông tin không chính xác' })
      .expect(200);

    const blocked = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/unhide`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(409);
    expectError(blocked, 'LISTING_INVALID_STATE');

    const restored = await admin.agent
      .post(`/api/admin/houses/${houseId}/restore`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(restored.body.data.house).toMatchObject({ listingStatus: 'published', hiddenByAdmin: false });
  });

  it('does not approve a pending listing while the landlord is suspended', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'pending_review' });

    await sequelize.query('UPDATE landlord_profiles SET kycStatus = ? WHERE userId = ?', {
      replacements: ['suspended', landlord.userId],
    });

    const blocked = await admin.agent
      .post(`/api/admin/houses/${houseId}/approve`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(403);
    expectError(blocked, 'LANDLORD_KYC_REQUIRED');
  });

  it('exposes landlord submit/hide/unhide aliases and enforces state transitions', async () => {
    const landlord = await makeAccount('landlord_manager');
    const publishedHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });
    const draftHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'draft' });

    const hidden = await landlord.agent
      .post(`/api/landlord/houses/${publishedHouse}/hide`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(hidden.body.data.house.listingStatus).toBe('hidden');

    const unhidden = await landlord.agent
      .post(`/api/landlord/houses/${publishedHouse}/unhide`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(unhidden.body.data.house.listingStatus).toBe('published');

    const notSubmittable = await landlord.agent
      .post(`/api/landlord/houses/${draftHouse}/submit`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(422);
    expectError(notSubmittable, 'LISTING_NOT_SUBMITTABLE');
  });
});

describe('Admin review endpoint and pending-review queue', () => {
  const makePendingReviewHouse = async (landlordId: number): Promise<number> => {
    const houseId = await createHouse(sequelize, landlordId, {
      listingStatus: 'pending_review',
      allowDirectPayment: false,
    });
    await updateRow(sequelize, 'houses', houseId, {
      description: 'Nhà đã sẵn sàng để duyệt.',
      latitude: '10.7769000',
      longitude: '106.7009000',
    });
    const mediaId = await makeMedia(landlordId, 'house');
    await insertRow(sequelize, 'house_images', {
      houseId,
      mediaId,
      isPrimary: true,
      sortOrder: 0,
    });
    await createRoom(sequelize, houseId);
    const bankId = await createBankAccount(sequelize, landlordId, { isDefault: true });
    await updateRow(sequelize, 'houses', houseId, {
      allowDirectPayment: true,
      defaultBankAccountId: bankId,
    });
    return houseId;
  };

  it('approves a listing through the unified review endpoint', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const houseId = await makePendingReviewHouse(landlord.userId);

    const approved = await admin.agent
      .post(`/api/admin/houses/${houseId}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'approve' })
      .expect(200);

    expect(approved.body.data.house).toMatchObject({
      listingStatus: 'published',
      reviewedBy: admin.userId,
      rejectReason: null,
    });
  });

  it('rejects through the review endpoint and exposes the pending-review queue', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const tenant = await makeAccount('tenant');
    const pendingHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'pending_review' });
    const draftHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'draft' });

    const queue = await admin.agent
      .get('/api/admin/houses/pending-review')
      .query({ page: 1, limit: 10 })
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    const queueIds = queue.body.data.map((house: { id: number }) => house.id);
    expect(queueIds).toContain(pendingHouse);
    expect(queueIds).not.toContain(draftHouse);

    const forbidden = await tenant.agent
      .get('/api/admin/houses/pending-review')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(forbidden, 'FORBIDDEN');

    const missingReason = await admin.agent
      .post(`/api/admin/houses/${pendingHouse}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'reject' })
      .expect(400);
    expectError(missingReason, 'VALIDATION_ERROR');

    const rejected = await admin.agent
      .post(`/api/admin/houses/${pendingHouse}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'reject', rejectReason: '  Thiếu giấy tờ  ' })
      .expect(200);
    expect(rejected.body.data.house).toMatchObject({
      listingStatus: 'rejected',
      rejectReason: 'Thiếu giấy tờ',
    });
  });

  it('rejects reviewing a non-pending house and validates the house id', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const draftHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'draft' });

    const wrongState = await admin.agent
      .post(`/api/admin/houses/${draftHouse}/review`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ decision: 'approve' })
      .expect(409);
    expectError(wrongState, 'LISTING_INVALID_STATE');

    const badId = await admin.agent
      .post('/api/admin/houses/abc/hide')
      .set('Authorization', bearer(admin.accessToken))
      .send({})
      .expect(400);
    expectError(badId, 'VALIDATION_ERROR');
  });

  it('restores an admin-hidden house to pending review when KYC is not approved', async () => {
    const landlord = await makeAccount('landlord_manager');
    const admin = await makeAccount('admin');
    const houseId = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });

    await admin.agent
      .post(`/api/admin/houses/${houseId}/hide`)
      .set('Authorization', bearer(admin.accessToken))
      .send({ reason: 'Tạm ẩn để kiểm tra' })
      .expect(200);

    await sequelize.query('UPDATE landlord_profiles SET kycStatus = ? WHERE userId = ?', {
      replacements: ['pending', landlord.userId],
    });

    const restored = await admin.agent
      .post(`/api/admin/houses/${houseId}/restore`)
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(restored.body.data.house).toMatchObject({
      listingStatus: 'pending_review',
      hiddenByAdmin: false,
    });
  });
});
