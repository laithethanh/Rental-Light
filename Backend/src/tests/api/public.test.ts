import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryTypes } from 'sequelize';

import { sequelize } from '../../config/database';
import { clearAccessCache } from '../../services/rbac.service';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createListing,
  createRoleAssignment,
  createRoom,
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

const publishListing = async (
  landlordId: number,
  overrides: {
    houseId?: number;
    roomId?: number;
    slug: string;
    title: string;
    status?: 'published' | 'expired' | 'draft' | 'hidden';
  },
): Promise<number> =>
  createListing(sequelize, landlordId, {
    houseId: overrides.houseId ?? null,
    roomId: overrides.roomId ?? null,
    slug: overrides.slug,
    title: overrides.title,
    status: overrides.status ?? 'published',
    publishedAt: new Date(),
  });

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

describe('Public listing catalog API', () => {
  it('returns published listings, free listings, and hides listings tied to unavailable rooms', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Mặt Tiền Trung Tâm',
      slug: 'public-visible-house',
      listingStatus: 'published',
    });
    const availableRoom = await createRoom(sequelize, houseId, {
      roomNumber: 'P-101',
      priceRoom: '2500000.00',
      paidListing: false,
    });
    await publishListing(landlord.userId, {
      houseId,
      roomId: availableRoom,
      slug: 'listing-visible-room',
      title: 'Phòng mặt tiền trung tâm',
    });

    const fullRoom = await createRoom(sequelize, houseId, {
      roomNumber: 'F-101',
      status: 'full',
      paidListing: false,
    });
    await publishListing(landlord.userId, {
      houseId,
      roomId: fullRoom,
      slug: 'listing-full-room',
      title: 'Phòng đã kín chỗ',
    });

    await publishListing(landlord.userId, {
      slug: 'listing-free',
      title: 'Tin đăng tự do',
    });

    const hiddenHouse = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Đang Ẩn',
      slug: 'public-hidden-house',
      listingStatus: 'hidden',
    });
    const hiddenRoom = await createRoom(sequelize, hiddenHouse, {
      roomNumber: 'H-101',
      paidListing: false,
    });
    await publishListing(landlord.userId, {
      houseId: hiddenHouse,
      roomId: hiddenRoom,
      slug: 'listing-hidden-house',
      title: 'Tin nhà đang ẩn',
    });

    const search = await createApiClient()
      .get('/api/public/listings')
      .query({ q: 'trung tâm', limit: 10 })
      .expect(200);

    expect(search.body.data.map((item: { slug: string }) => item.slug)).toEqual([
      'listing-visible-room',
    ]);
    expect(search.body.data[0]).toMatchObject({
      price: '2500000.00',
      status: 'published',
      expired: false,
    });
    expect(search.body.pagination).toMatchObject({ page: 1, limit: 10, total: 1 });

    const freeSearch = await createApiClient()
      .get('/api/public/listings')
      .query({ q: 'tự do' })
      .expect(200);
    expect(freeSearch.body.data.map((item: { slug: string }) => item.slug)).toEqual([
      'listing-free',
    ]);

    const hiddenSearch = await createApiClient()
      .get('/api/public/listings')
      .query({ q: 'đang ẩn' })
      .expect(200);
    expect(hiddenSearch.body.data).toHaveLength(0);
  });

  it('serves listing detail with room and house context', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Trọ Ánh Dương',
      slug: 'detail-house',
      listingStatus: 'published',
      allowDirectPayment: false,
    });
    const roomId = await createRoom(sequelize, houseId, {
      roomNumber: 'D-201',
      priceRoom: '3200000.00',
      paidListing: false,
    });
    await publishListing(landlord.userId, {
      houseId,
      roomId,
      slug: 'listing-detail',
      title: 'Phòng D-201',
    });

    const detail = await createApiClient()
      .get('/api/public/listings/listing-detail')
      .expect(200);

    expect(detail.body.data.listing).toMatchObject({
      slug: 'listing-detail',
      title: 'Phòng D-201',
      price: '3200000.00',
      expired: false,
      contact: { phone: '0900000000' },
    });
    expect(detail.body.data.room).toMatchObject({
      id: roomId,
      roomNumber: 'D-201',
      houseId,
      houseName: 'Nhà Trọ Ánh Dương',
      houseSlug: 'detail-house',
      allowDirectPayment: false,
    });

    const missing = await createApiClient()
      .get('/api/public/listings/does-not-exist')
      .expect(404);
    expectError(missing, 'LISTING_NOT_FOUND');
  });

  it('keeps expired listings visible while the linked room is still available', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, {
      slug: 'expired-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    await publishListing(landlord.userId, {
      houseId,
      roomId,
      slug: 'listing-expired',
      title: 'Tin đã hết hạn',
      status: 'expired',
    });

    const detail = await createApiClient()
      .get('/api/public/listings/listing-expired')
      .expect(200);

    expect(detail.body.data.listing).toMatchObject({
      expired: true,
      status: 'expired',
      contact: { phone: null },
    });
    expect(detail.body.data.room).toMatchObject({ id: roomId });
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

  it('builds a sitemap from published listings only', async () => {
    const landlord = await makeAccount('landlord_manager');
    await publishListing(landlord.userId, {
      slug: 'sitemap-visible',
      title: 'Tin hiển thị',
    });

    const draftId = await createListing(sequelize, landlord.userId, {
      slug: 'sitemap-draft',
      title: 'Tin nháp',
      status: 'draft',
    });
    expect(draftId).toBeGreaterThan(0);

    const sitemap = await createApiClient()
      .get('/api/public/sitemap')
      .expect(200);

    const urls = sitemap.body.data.listings.map((item: { url: string }) => item.url);
    expect(urls.some((url: string) => url.endsWith('/tin/sitemap-visible'))).toBe(true);
    expect(urls.some((url: string) => url.endsWith('/tin/sitemap-draft'))).toBe(false);
  });

  it('hides listings when the landlord account is locked', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, {
      name: 'Nhà Chủ Đã Khóa',
      slug: 'locked-landlord-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, { roomNumber: 'L-101' });
    await publishListing(landlord.userId, {
      houseId,
      roomId,
      slug: 'locked-landlord-listing',
      title: 'Tin chủ đã khóa',
    });

    await sequelize.query('UPDATE users SET status = ? WHERE id = ?', {
      replacements: ['locked', landlord.userId],
    });

    const search = await createApiClient()
      .get('/api/public/listings')
      .query({ q: 'chủ đã khóa' })
      .expect(200);
    expect(search.body.data).toHaveLength(0);

    const detail = await createApiClient()
      .get('/api/public/listings/locked-landlord-listing')
      .expect(404);
    expectError(detail, 'LISTING_NOT_FOUND');

    const sitemap = await createApiClient()
      .get('/api/public/sitemap')
      .expect(200);
    const urls = sitemap.body.data.listings.map((item: { url: string }) => item.url);
    expect(urls.some((url: string) => url.endsWith('/tin/locked-landlord-listing'))).toBe(false);
  });
});

describe('Listing favorites API', () => {
  it('manages listing favorites idempotently', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const listingId = await createListing(sequelize, landlord.userId, {
      slug: 'favorite-listing',
      title: 'Tin được lưu',
      status: 'published',
      publishedAt: new Date(),
    });

    await createApiClient()
      .post(`/api/listings/${listingId}/favorite`)
      .expect(401);

    await tenant.agent
      .post(`/api/listings/${listingId}/favorite`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    await tenant.agent
      .post(`/api/listings/${listingId}/favorite`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const favorites = await tenant.agent
      .get('/api/me/listing-favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(favorites.body.data.listings).toEqual([
      expect.objectContaining({ id: listingId, slug: 'favorite-listing' }),
    ]);

    await tenant.agent
      .delete(`/api/listings/${listingId}/favorite`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const empty = await tenant.agent
      .get('/api/me/listing-favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(empty.body.data.listings).toEqual([]);
  });

  it('drops a favorite once the room stops being bookable', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const houseId = await createHouse(sequelize, landlord.userId, {
      slug: 'favorite-full-house',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, { paidListing: false });
    const listingId = await publishListing(landlord.userId, {
      houseId,
      roomId,
      slug: 'favorite-room-listing',
      title: 'Tin phòng sắp kín',
    });

    await tenant.agent
      .post(`/api/listings/${listingId}/favorite`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    await updateRow(sequelize, 'rooms', roomId, { status: 'full' });

    const favorites = await tenant.agent
      .get('/api/me/listing-favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(favorites.body.data.listings).toEqual([]);
  });

  it('blocks favorites for locked accounts using a previously issued token', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const listingId = await createListing(sequelize, landlord.userId, {
      slug: 'locked-tenant-listing',
      title: 'Tin lưu bởi tài khoản khóa',
      status: 'published',
      publishedAt: new Date(),
    });

    await tenant.agent
      .post(`/api/listings/${listingId}/favorite`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    await sequelize.query('UPDATE users SET status = ? WHERE id = ?', {
      replacements: ['locked', tenant.userId],
    });

    const list = await tenant.agent
      .get('/api/me/listing-favorites')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(list, 'ACCOUNT_NOT_ACTIVE');

    const add = await tenant.agent
      .post(`/api/listings/${listingId}/favorite`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(add, 'ACCOUNT_NOT_ACTIVE');

    const remove = await tenant.agent
      .delete(`/api/listings/${listingId}/favorite`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(403);
    expectError(remove, 'ACCOUNT_NOT_ACTIVE');
  });
});

describe('Public listing search filters and pagination API', () => {
  it('filters by price, area and amenities', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId, {
      name: 'Căn Hộ Sunrise',
      listingStatus: 'published',
    });
    const roomId = await createRoom(sequelize, houseId, {
      priceRoom: '3000000.00',
      paidListing: false,
    });
    await updateRow(sequelize, 'rooms', roomId, { area: '25.00' });
    await publishListing(landlord.userId, {
      houseId,
      roomId,
      slug: 'sunrise-room',
      title: 'Căn hộ Sunrise',
    });

    const firstAmenity = 1;
    const amenityRows = await sequelize.query<{ id: number }>(
      'SELECT id FROM amenities ORDER BY id LIMIT 1',
      { type: QueryTypes.SELECT },
    );
    const amenityId = Number(amenityRows[0]?.id ?? firstAmenity);
    await sequelize.query(
      'INSERT INTO listing_amenities (listingId, amenityId) SELECT id, ? FROM listings WHERE slug = ?',
      { replacements: [amenityId, 'sunrise-room'] },
    );

    const matching = await createApiClient()
      .get('/api/public/listings')
      .query({
        q: 'sunrise',
        minPrice: '1000000',
        maxPrice: '4000000',
        minArea: '20',
        maxArea: '30',
        amenities: String(firstAmenity),
      })
      .expect(200);
    expect(matching.body.data.map((item: { slug: string }) => item.slug)).toEqual([
      'sunrise-room',
    ]);

    const tooExpensive = await createApiClient()
      .get('/api/public/listings')
      .query({ q: 'sunrise', maxPrice: '2000000' })
      .expect(200);
    expect(tooExpensive.body.data).toEqual([]);
  });

  it('paginates without duplicates', async () => {
    const landlord = await makeAccount('landlord_manager');
    await publishListing(landlord.userId, { slug: 'page-one', title: 'Tin trang một' });
    await publishListing(landlord.userId, { slug: 'page-two', title: 'Tin trang hai' });

    const pageOne = await createApiClient()
      .get('/api/public/listings')
      .query({ page: 1, limit: 1 })
      .expect(200);
    expect(pageOne.body.data).toHaveLength(1);
    expect(pageOne.body.pagination).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });

    const pageTwo = await createApiClient()
      .get('/api/public/listings')
      .query({ page: 2, limit: 1 })
      .expect(200);
    expect(pageTwo.body.data).toHaveLength(1);
    expect(pageTwo.body.data[0].id).not.toBe(pageOne.body.data[0].id);
  });

  it('rejects invalid search parameters', async () => {
    for (const query of [
      { limit: 0 },
      { limit: 51 },
      { page: 0 },
      { minPrice: '100', maxPrice: '50' },
      { amenities: '0' },
    ]) {
      const response = await createApiClient().get('/api/public/listings').query(query).expect(400);
      expectError(response, 'VALIDATION_ERROR');
    }
  });

  it('validates listing favorite ids', async () => {
    const tenant = await makeAccount('tenant');

    const badAdd = await tenant.agent
      .post('/api/listings/abc/favorite')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(400);
    expectError(badAdd, 'VALIDATION_ERROR');

    const badRemove = await tenant.agent
      .delete('/api/listings/0/favorite')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(400);
    expectError(badRemove, 'VALIDATION_ERROR');
  });
});
