import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryTypes } from 'sequelize';

import { sequelize } from '../../config/database';
import { clearAccessCache } from '../../services/rbac.service';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createHouseImage,
  createMediaAsset,
  createRentalRequest,
  createRoleAssignment,
  createRoom,
  createRoomAmenity,
  createRoomImage,
  createUser,
  ensureLandlordProfile,
  findRoleId,
  nextSequence,
  toE164Phone,
  updateRow,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

vi.mock('../../services/media/cloudinary.client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/media/cloudinary.client')>();
  return {
    ...actual,
    buildMediaUrl: (media: { publicId: string }) => `https://cdn.test/${media.publicId}`,
  };
});

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

type AccountRole = 'landlord_manager' | 'admin' | 'tenant';

interface ApiAccount {
  userId: number;
  phone: string;
  agent: Awaited<ReturnType<typeof loginAs>>['agent'];
  accessToken: string;
}

const makeAccount = async (roleName: AccountRole): Promise<ApiAccount> => {
  const phone = `090${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });

  if (roleName === 'landlord_manager') {
    await ensureLandlordProfile(sequelize, userId);
  }

  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: roleName === 'admin' ? 'platform' : 'self',
  });

  const { agent, accessToken } = await loginAs(phone, PASSWORD);
  return { userId, phone, agent, accessToken };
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

describe('Public catalog API', () => {
  it('searches only published houses with bookable rooms and hides private detail fields from anonymous viewers', async () => {
    const landlord = await makeAccount('landlord_manager');
    const visibleHouse = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Mặt Tiền Trung Tâm',
      slug: 'public-visible-house',
      address: '123 Đường Công Khai',
      listingStatus: 'published',
    });
    const visibleRoom = await createRoom(sequelize, visibleHouse, {
      roomNumber: 'P-101',
      priceRoom: '2500000.00',
    });

    const hiddenHouse = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Đang Ẩn',
      slug: 'public-hidden-house',
      listingStatus: 'hidden',
    });
    await createRoom(sequelize, hiddenHouse, { roomNumber: 'H-101' });

    const draftHouse = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Bản Nháp',
      slug: 'public-draft-house',
      listingStatus: 'draft',
    });
    await createRoom(sequelize, draftHouse, { roomNumber: 'D-101' });

    const fullHouse = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Hết Phòng',
      slug: 'public-full-house',
      listingStatus: 'published',
    });
    await createRoom(sequelize, fullHouse, { roomNumber: 'F-101', status: 'full' });

    const search = await createApiClient()
      .get('/api/public/houses')
      .query({ provinceName: 'Hồ Chí Minh', q: 'Mặt Tiền', limit: 10 })
      .expect(200);

    expect(search.body.data.items).toHaveLength(1);
    expect(search.body.data.items[0]).toMatchObject({
      id: visibleHouse,
      slug: 'public-visible-house',
      availableRoomCount: 1,
      minPrice: '2500000.00',
    });
    expect(search.body.data.nextCursor).toBeNull();

    const hiddenSearch = await createApiClient()
      .get('/api/public/houses')
      .query({ q: 'Đang Ẩn' })
      .expect(200);
    expect(hiddenSearch.body.data.items).toHaveLength(0);

    const anonymousDetail = await createApiClient()
      .get('/api/public/houses/public-visible-house')
      .expect(200);
    expect(anonymousDetail.body.data).toMatchObject({
      locked: true,
      house: {
        id: visibleHouse,
        location: { address: null, latitude: null, longitude: null },
        landlord: { phone: null },
      },
    });
    expect(anonymousDetail.body.data.rooms).toEqual([
      expect.objectContaining({ id: visibleRoom, roomNumber: 'P-101' }),
    ]);

    const ownerDetail = await landlord.agent
      .get('/api/public/houses/public-visible-house')
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(ownerDetail.body.data).toMatchObject({
      locked: false,
      house: {
        location: { address: '123 Đường Công Khai' },
        landlord: { phone: expect.any(String) },
      },
    });

    const tenant = await makeAccount('tenant');
    await createRentalRequest(sequelize, { userId: tenant.userId, roomId: visibleRoom }, {
      status: 'confirmed',
    });
    const tenantDetail = await tenant.agent
      .get('/api/public/houses/public-visible-house')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(tenantDetail.body.data).toMatchObject({
      locked: false,
      house: { location: { address: '123 Đường Công Khai' } },
    });

    const admin = await makeAccount('admin');
    const adminDetail = await admin.agent
      .get('/api/public/houses/public-visible-house')
      .set('Authorization', bearer(admin.accessToken))
      .expect(200);
    expect(adminDetail.body.data.locked).toBe(false);

    const missing = await createApiClient()
      .get('/api/public/houses/public-hidden-house')
      .expect(404);
    expectError(missing, 'HOUSE_NOT_FOUND');
  });

  it('serves public room detail and manages favorites idempotently', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId, {
      slug: 'favorite-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, {
      roomNumber: 'F-201',
      priceRoom: '3200000.00',
    });

    const detail = await createApiClient()
      .get(`/api/public/rooms/${roomId}`)
      .expect(200);
    expect(detail.body.data).toMatchObject({
      locked: true,
      room: { id: roomId, roomNumber: 'F-201' },
      house: { location: { address: null }, landlord: { phone: null } },
    });

    await createApiClient()
      .put(`/api/me/favorites/${roomId}`)
      .expect(401);

    const added = await tenant.agent
      .put(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(added.body.data).toEqual({ roomId, favorited: true });

    await tenant.agent
      .put(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const favorites = await tenant.agent
      .get('/api/me/favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(favorites.body.data.rooms).toEqual([
      expect.objectContaining({
        id: roomId,
        roomNumber: 'F-201',
        primaryImageUrl: null,
        house: expect.objectContaining({ id: houseId, slug: 'favorite-house' }),
      }),
    ]);

    await tenant.agent
      .delete(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(204);

    const empty = await tenant.agent
      .get('/api/me/favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(empty.body.data.rooms).toEqual([]);

    const missingRoom = await tenant.agent
      .put('/api/me/favorites/999999')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(404);
    expectError(missingRoom, 'ROOM_NOT_FOUND');

    const hiddenHouse = await createHouse(sequelize, landlord.userId, {
      slug: 'favorite-hidden-house',
      listingStatus: 'hidden',
    });
    const hiddenRoom = await createRoom(sequelize, hiddenHouse, { roomNumber: 'H-201' });
    const hiddenFavorite = await tenant.agent
      .put(`/api/me/favorites/${hiddenRoom}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(404);
    expectError(hiddenFavorite, 'ROOM_NOT_FOUND');
  });

  it('returns the public amenity catalog to anonymous viewers', async () => {
    const response = await createApiClient()
      .get('/api/public/amenities')
      .expect(200);

    expect(response.body.data.amenities.length).toBeGreaterThan(0);
    for (const amenity of response.body.data.amenities) {
      expect(amenity).toMatchObject({ id: expect.any(Number), name: expect.any(String) });
      expect(amenity).toHaveProperty('icon');
    }
    const ids = response.body.data.amenities.map((amenity: { id: number }) => amenity.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('hides published listings when the landlord account is locked', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Chủ Đã Khóa',
      slug: 'locked-landlord-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, { roomNumber: 'L-101' });

    await sequelize.query('UPDATE users SET status = ? WHERE id = ?', {
      replacements: ['locked', landlord.userId],
    });

    const search = await createApiClient()
      .get('/api/public/houses')
      .query({ q: 'Chủ Đã Khóa' })
      .expect(200);
    expect(search.body.data.items).toHaveLength(0);

    const detail = await createApiClient()
      .get('/api/public/houses/locked-landlord-house')
      .expect(404);
    expectError(detail, 'HOUSE_NOT_FOUND');

    const roomDetail = await createApiClient()
      .get(`/api/public/rooms/${roomId}`)
      .expect(404);
    expectError(roomDetail, 'ROOM_NOT_FOUND');

    const sitemap = await createApiClient()
      .get('/api/public/sitemap')
      .expect(200);
    const houseUrls = sitemap.body.data.houses.map((item: { url: string }) => item.url);
    const roomUrls = sitemap.body.data.rooms.map((item: { url: string }) => item.url);
    expect(houseUrls.some((url: string) => url.endsWith('/houses/locked-landlord-house'))).toBe(false);
    expect(roomUrls.some((url: string) => url.endsWith(`/rooms/${roomId}`))).toBe(false);
  });

  it('blocks favorites for locked accounts using a previously issued token', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId, {
      slug: 'locked-tenant-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, { roomNumber: 'LT-101' });

    await tenant.agent
      .put(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    await sequelize.query('UPDATE users SET status = ? WHERE id = ?', {
      replacements: ['locked', tenant.userId],
    });

    const list = await tenant.agent
      .get('/api/me/favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(list, 'ACCOUNT_NOT_ACTIVE');

    const add = await tenant.agent
      .put(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(add, 'ACCOUNT_NOT_ACTIVE');

    const remove = await tenant.agent
      .delete(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(remove, 'ACCOUNT_NOT_ACTIVE');
  });

  it('builds a sitemap from published houses and bookable rooms only', async () => {
    const landlord = await makeAccount('landlord_manager');
    const visibleHouse = await createHouse(sequelize, landlord.userId, {
      slug: 'sitemap-visible-house',
      listingStatus: 'published',
    });
    const visibleRoom = await createRoom(sequelize, visibleHouse, { roomNumber: 'S-101' });

    const hiddenHouse = await createHouse(sequelize, landlord.userId, {
      slug: 'sitemap-hidden-house',
      listingStatus: 'hidden',
    });
    await createRoom(sequelize, hiddenHouse, { roomNumber: 'S-201' });

    const fullHouse = await createHouse(sequelize, landlord.userId, {
      slug: 'sitemap-full-house',
      listingStatus: 'published',
    });
    const fullRoom = await createRoom(sequelize, fullHouse, { roomNumber: 'S-301', status: 'full' });

    const sitemap = await createApiClient()
      .get('/api/public/sitemap')
      .expect(200);

    const houseUrls = sitemap.body.data.houses.map((item: { url: string }) => item.url);
    const roomUrls = sitemap.body.data.rooms.map((item: { url: string }) => item.url);

    expect(houseUrls.some((url: string) => url.endsWith('/houses/sitemap-visible-house'))).toBe(true);
    expect(houseUrls.some((url: string) => url.endsWith('/houses/sitemap-full-house'))).toBe(true);
    expect(houseUrls.some((url: string) => url.endsWith('/houses/sitemap-hidden-house'))).toBe(false);
    expect(roomUrls.some((url: string) => url.endsWith(`/rooms/${visibleRoom}`))).toBe(true);
    expect(roomUrls.some((url: string) => url.endsWith(`/rooms/${fullRoom}`))).toBe(false);
  });
});

describe('Public search filters and pagination API', () => {
  it('filters by price, area and amenities', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, {
      name: 'Căn Hộ Sunrise',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, { priceRoom: '3000000.00' });
    await updateRow(sequelize, 'rooms', roomId, { area: '25.00' });

    const amenities = await sequelize.query<{ id: number }>(
      'SELECT id FROM amenities ORDER BY id LIMIT 2',
      { type: QueryTypes.SELECT },
    );
    const [firstAmenity, secondAmenity] = amenities.map((row) => Number(row.id));
    if (firstAmenity === undefined || secondAmenity === undefined) throw new Error('No amenities');
    await createRoomAmenity(sequelize, { roomId, amenityId: firstAmenity });
    await createRoomAmenity(sequelize, { roomId, amenityId: secondAmenity });

    const matching = await createApiClient()
      .get('/api/public/houses')
      .query({
        q: 'sunrise',
        minPrice: '1000000',
        maxPrice: '4000000',
        minArea: '20',
        maxArea: '30',
        amenities: `${firstAmenity},${secondAmenity}`,
      })
      .expect(200);
    expect(matching.body.data.items.map((item: { id: number }) => item.id)).toEqual([houseId]);

    const tooExpensive = await createApiClient()
      .get('/api/public/houses')
      .query({ q: 'sunrise', maxPrice: '2000000' })
      .expect(200);
    expect(tooExpensive.body.data.items).toEqual([]);

    const missingAmenity = await createApiClient()
      .get('/api/public/houses')
      .query({ q: 'sunrise', amenities: `${firstAmenity},999999` })
      .expect(200);
    expect(missingAmenity.body.data.items).toEqual([]);
  });

  it('paginates with a cursor without duplicates', async () => {
    const landlord = await makeAccount('landlord_manager');
    const firstHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });
    await createRoom(sequelize, firstHouse);
    const secondHouse = await createHouse(sequelize, landlord.userId, { listingStatus: 'published' });
    await createRoom(sequelize, secondHouse);

    const pageOne = await createApiClient()
      .get('/api/public/houses')
      .query({ limit: 1 })
      .expect(200);
    expect(pageOne.body.data.items).toHaveLength(1);
    expect(pageOne.body.data.nextCursor).not.toBeNull();

    const pageTwo = await createApiClient()
      .get('/api/public/houses')
      .query({ limit: 1, cursor: pageOne.body.data.nextCursor })
      .expect(200);
    expect(pageTwo.body.data.items).toHaveLength(1);
    expect(pageTwo.body.data.items[0].id).not.toBe(pageOne.body.data.items[0].id);
    expect(pageTwo.body.data.nextCursor).toBeNull();
  });

  it('rejects invalid search parameters', async () => {
    for (const query of [
      { limit: 0 },
      { limit: 51 },
      { cursor: 'bad!' },
      { minPrice: '100', maxPrice: '50' },
      { amenities: '0' },
    ]) {
      const response = await createApiClient().get('/api/public/houses').query(query).expect(400);
      expectError(response, 'VALIDATION_ERROR');
    }
  });
});

describe('Public detail and favorite media API', () => {
  it('unlocks a room for its owner and for a tenant with a confirmed request', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId, {
      slug: 'room-unlock-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId);

    const anonymous = await createApiClient()
      .get(`/api/public/rooms/${roomId}`)
      .expect(200);
    expect(anonymous.body.data.locked).toBe(true);

    const owner = await landlord.agent
      .get(`/api/public/rooms/${roomId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(owner.body.data.locked).toBe(false);

    await createRentalRequest(sequelize, { userId: tenant.userId, roomId }, { status: 'confirmed' });
    const tenantView = await tenant.agent
      .get(`/api/public/rooms/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(tenantView.body.data.locked).toBe(false);
  });

  it('returns the primary image for favorites and house detail', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId, {
      slug: 'media-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId);
    const houseMedia = await createMediaAsset(sequelize, landlord.userId, { purpose: 'house' });
    await createHouseImage(sequelize, houseId, houseMedia, { isPrimary: true });
    const roomMedia = await createMediaAsset(sequelize, landlord.userId, { purpose: 'room' });
    await createRoomImage(sequelize, roomId, roomMedia, { isPrimary: true });

    await tenant.agent
      .put(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const favorites = await tenant.agent
      .get('/api/me/favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(favorites.body.data.rooms[0].primaryImageUrl).toMatch(
      /^https:\/\/cdn\.test\/test\/room\//,
    );

    const detail = await createApiClient()
      .get('/api/public/houses/media-house')
      .expect(200);
    expect(detail.body.data.images[0].url).toMatch(/^https:\/\/cdn\.test\/test\/house\//);
  });

  it('drops a favorite once the room stops being bookable', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId, {
      slug: 'favorite-full-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId);

    await tenant.agent
      .put(`/api/me/favorites/${roomId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    await updateRow(sequelize, 'rooms', roomId, { status: 'full' });

    const favorites = await tenant.agent
      .get('/api/me/favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(favorites.body.data.rooms).toEqual([]);
  });

  it('validates public room ids and favorite params', async () => {
    const tenant = await makeAccount('tenant');

    const badRoom = await createApiClient().get('/api/public/rooms/abc').expect(400);
    expectError(badRoom, 'VALIDATION_ERROR');

    const badAdd = await tenant.agent
      .put('/api/me/favorites/abc')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(400);
    expectError(badAdd, 'VALIDATION_ERROR');

    const badRemove = await tenant.agent
      .delete('/api/me/favorites/0')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(400);
    expectError(badRemove, 'VALIDATION_ERROR');
  });
});
