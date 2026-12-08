import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicSearchQuery } from '../../validators/public.validator';

const mocks = vi.hoisted(() => ({
  searchPublicHouses: vi.fn(),
  getPublicHouseBySlug: vi.fn(),
  getPublicRoomsByHouse: vi.fn(),
  getPublicRoomById: vi.fn(),
  listHouseImages: vi.fn(),
  listRoomImages: vi.fn(),
  listRoomImagesForRooms: vi.fn(),
  listRoomAmenities: vi.fn(),
  listRoomServices: vi.fn(),
  listHouseServices: vi.fn(),
  listAmenities: vi.fn(),
  isHouseUnlockedForViewer: vi.fn(),
  listSitemapHouses: vi.fn(),
  listSitemapRooms: vi.fn(),
  resolveMediaUrls: vi.fn(),
  getOrSetPublicCache: vi.fn(),
  getAccessSnapshot: vi.fn(),
  recordHouseView: vi.fn(),
}));

vi.mock('../../config/env', () => ({
  env: {
    public: {
      includePartiallyRented: false,
      searchMaxLimit: 50,
      cacheTtlSeconds: 60,
      webBaseUrl: 'https://rent.test',
    },
  },
}));

vi.mock('../../repositories/public.repository', () => ({
  searchPublicHouses: mocks.searchPublicHouses,
  getPublicHouseBySlug: mocks.getPublicHouseBySlug,
  getPublicRoomsByHouse: mocks.getPublicRoomsByHouse,
  getPublicRoomById: mocks.getPublicRoomById,
  listHouseImages: mocks.listHouseImages,
  listRoomImages: mocks.listRoomImages,
  listRoomImagesForRooms: mocks.listRoomImagesForRooms,
  listRoomAmenities: mocks.listRoomAmenities,
  listRoomServices: mocks.listRoomServices,
  listHouseServices: mocks.listHouseServices,
  listAmenities: mocks.listAmenities,
  isHouseUnlockedForViewer: mocks.isHouseUnlockedForViewer,
  listSitemapHouses: mocks.listSitemapHouses,
  listSitemapRooms: mocks.listSitemapRooms,
}));

vi.mock('../../services/media/media.service', () => ({
  resolveMediaUrls: mocks.resolveMediaUrls,
}));

vi.mock('../../services/publicCatalogCache.service', () => ({
  getOrSetPublicCache: mocks.getOrSetPublicCache,
}));

vi.mock('../../services/rbac.service', () => ({
  getAccessSnapshot: mocks.getAccessSnapshot,
}));

vi.mock('../../services/viewCount.service', () => ({
  recordHouseView: mocks.recordHouseView,
}));

import {
  getHouseDetail,
  getRoomDetail,
  getSitemap,
  listAmenities,
  searchHouses,
} from '../../services/public.service';

const houseRow = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  slug: 'house-1',
  name: 'Nhà Trung Tâm',
  provinceCode: '79',
  provinceName: 'Hồ Chí Minh',
  districtCode: '760',
  districtName: 'Quận 1',
  wardCode: '26734',
  wardName: 'Bến Nghé',
  address: '123 Đường Lê Lợi',
  latitude: '10.7769000',
  longitude: '106.7009000',
  description: 'Mô tả',
  rules: 'Nội quy',
  parkingInfo: 'Bãi xe',
  curfewInfo: '23h',
  allowDirectPayment: true,
  allowPlatformPayment: true,
  minPrice: '2500000.00',
  availableRoomCount: '1',
  primaryMediaId: null as number | null,
  sortAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

const detailRow = (overrides: Record<string, unknown> = {}) => ({
  ...houseRow(),
  landlordId: 7,
  landlordName: 'Chủ Trọ',
  landlordPhone: '0901234567',
  reviewedAt: new Date('2026-01-01T00:00:00Z'),
  createdAt: new Date('2025-12-01T00:00:00Z'),
  ...overrides,
});

const roomRow = (overrides: Record<string, unknown> = {}) => ({
  id: 5,
  houseId: 3,
  roomNumber: 'P-101',
  floor: 1,
  priceRoom: '2500000.00',
  depositAmount: '2500000.00',
  area: '20.00',
  maxPeople: 3,
  currentPeople: 0,
  status: 'available',
  description: 'Phòng đẹp',
  houseSlug: 'house-1',
  houseName: 'Nhà Trung Tâm',
  provinceCode: '79',
  provinceName: 'Hồ Chí Minh',
  districtCode: '760',
  districtName: 'Quận 1',
  wardCode: '26734',
  wardName: 'Bến Nghé',
  address: '123 Đường Lê Lợi',
  latitude: '10.7769000',
  longitude: '106.7009000',
  landlordId: 7,
  landlordName: 'Chủ Trọ',
  landlordPhone: '0901234567',
  ...overrides,
});

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.getOrSetPublicCache.mockImplementation(
    async (_key: string, load: () => Promise<unknown>) => load(),
  );
  mocks.resolveMediaUrls.mockImplementation(
    async (ids: number[]) => new Map(ids.map((id) => [id, `https://cdn.test/${id}`])),
  );
  mocks.getAccessSnapshot.mockResolvedValue({ userId: 9, status: 'active', permissions: [] });
  mocks.recordHouseView.mockResolvedValue(undefined);
  mocks.searchPublicHouses.mockResolvedValue([]);
  mocks.getPublicHouseBySlug.mockResolvedValue(null);
  mocks.getPublicRoomsByHouse.mockResolvedValue([]);
  mocks.getPublicRoomById.mockResolvedValue(null);
  mocks.listHouseImages.mockResolvedValue([]);
  mocks.listRoomImages.mockResolvedValue([]);
  mocks.listRoomImagesForRooms.mockResolvedValue([]);
  mocks.listRoomAmenities.mockResolvedValue([]);
  mocks.listRoomServices.mockResolvedValue([]);
  mocks.listHouseServices.mockResolvedValue([]);
  mocks.listAmenities.mockResolvedValue([]);
  mocks.isHouseUnlockedForViewer.mockResolvedValue(false);
  mocks.listSitemapHouses.mockResolvedValue([]);
  mocks.listSitemapRooms.mockResolvedValue([]);
});

describe('public service search', () => {
  it('returns a page of cards and a cursor when more rows exist', async () => {
    mocks.searchPublicHouses.mockResolvedValue([
      houseRow({ id: 3 }),
      houseRow({ id: 2 }),
      houseRow({ id: 1 }),
    ]);

    const result = await searchHouses({ limit: 2 } as PublicSearchQuery);

    expect(result.items).toHaveLength(2);
    expect(result.items.map((item) => item.id)).toEqual([3, 2]);
    expect(result.nextCursor).not.toBeNull();
    expect(Buffer.from(result.nextCursor as string, 'base64url').toString('utf8')).toBe(
      '2026-01-01 00:00:00|2',
    );
    expect(mocks.searchPublicHouses).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 3, includePartiallyRented: false }),
    );
    expect(mocks.getOrSetPublicCache).toHaveBeenCalledWith(
      expect.stringContaining('search:'),
      expect.any(Function),
    );
  });

  it('clamps the requested limit to the configured maximum', async () => {
    mocks.searchPublicHouses.mockResolvedValue([]);

    await searchHouses({ limit: 100 } as PublicSearchQuery);

    expect(mocks.searchPublicHouses).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 51 }),
    );
  });

  it('passes a decoded cursor and every filter through to the repository', async () => {
    const cursor = Buffer.from('2026-02-03 04:05:06|77').toString('base64url');
    mocks.searchPublicHouses.mockResolvedValue([]);

    await searchHouses({
      limit: 5,
      cursor,
      q: 'trung tâm',
      provinceCode: '79',
      districtCode: '760',
      wardCode: '26734',
      minPrice: '1000000',
      maxPrice: '5000000',
      minArea: '10',
      maxArea: '50',
      amenities: [1, 2],
    } as PublicSearchQuery);

    expect(mocks.searchPublicHouses).toHaveBeenCalledWith(
      expect.objectContaining({
        cursorAt: '2026-02-03 04:05:06',
        cursorId: 77,
        limit: 6,
        q: 'trung tâm',
        provinceCode: '79',
        districtCode: '760',
        wardCode: '26734',
        minPrice: '1000000',
        maxPrice: '5000000',
        minArea: '10',
        maxArea: '50',
        amenities: [1, 2],
      }),
    );
  });

  it('rejects a malformed cursor before touching the repository', async () => {
    const cursor = Buffer.from('broken').toString('base64url');

    await expect(searchHouses({ limit: 5, cursor } as PublicSearchQuery)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    expect(mocks.searchPublicHouses).not.toHaveBeenCalled();
  });

  it('maps card fields, resolves the primary image and coerces booleans and counts', async () => {
    mocks.searchPublicHouses.mockResolvedValue([
      houseRow({
        primaryMediaId: 11,
        allowDirectPayment: 1,
        allowPlatformPayment: 0,
        availableRoomCount: '2',
      }),
    ]);

    const result = await searchHouses({ limit: 20 } as PublicSearchQuery);

    expect(result.items[0]).toMatchObject({
      id: 1,
      slug: 'house-1',
      minPrice: '2500000.00',
      availableRoomCount: 2,
      primaryImageUrl: 'https://cdn.test/11',
      allowDirectPayment: true,
      allowPlatformPayment: false,
    });
    expect(result.nextCursor).toBeNull();
  });
});

describe('public service house detail', () => {
  it('serves a locked cached detail to anonymous viewers and records a view', async () => {
    mocks.getPublicHouseBySlug.mockResolvedValue(detailRow());
    mocks.getPublicRoomsByHouse.mockResolvedValue([roomRow()]);
    mocks.listHouseImages.mockResolvedValue([
      { id: 1, mediaId: 10, isPrimary: 1, sortOrder: 0 },
    ]);
    mocks.listRoomImagesForRooms.mockResolvedValue([
      { roomId: 5, mediaId: 20, isPrimary: 1, sortOrder: 0 },
    ]);
    mocks.listHouseServices.mockResolvedValue([
      { id: 9, name: 'Điện', unit: 'kWh', price: '3500.00', calcType: 'meter', quantity: '1', customPrice: null },
    ]);

    const detail = await getHouseDetail('house-1', undefined, '1.2.3.4', 'vitest-agent');

    expect(detail).toMatchObject({
      locked: true,
      house: {
        id: 1,
        location: { address: null, latitude: null, longitude: null },
        landlord: { name: 'Chủ Trọ', phone: null },
      },
    });
    expect(detail.images).toEqual([
      expect.objectContaining({ mediaId: 10, url: 'https://cdn.test/10' }),
    ]);
    expect(detail.rooms[0]).toMatchObject({ id: 5, primaryImageUrl: 'https://cdn.test/20' });
    expect(detail.services).toHaveLength(1);
    expect(mocks.getOrSetPublicCache).toHaveBeenCalledWith('house:house-1:locked', expect.any(Function));
    expect(mocks.recordHouseView).toHaveBeenCalledWith(1, '1.2.3.4', 'vitest-agent');
  });

  it('unlocks private fields for the landlord without consulting the cache or RBAC', async () => {
    mocks.getPublicHouseBySlug.mockResolvedValue(detailRow());
    mocks.getPublicRoomsByHouse.mockResolvedValue([]);

    const detail = await getHouseDetail('house-1', 7, '1.2.3.4', 'vitest-agent');

    expect(detail).toMatchObject({
      locked: false,
      house: {
        location: { address: '123 Đường Lê Lợi', latitude: '10.7769000' },
        landlord: { phone: '0901234567' },
      },
    });
    expect(mocks.getAccessSnapshot).not.toHaveBeenCalled();
    expect(mocks.getOrSetPublicCache).not.toHaveBeenCalled();
  });

  it('unlocks private fields for a platform reviewer', async () => {
    mocks.getPublicHouseBySlug.mockResolvedValue(detailRow());
    mocks.getAccessSnapshot.mockResolvedValue({
      userId: 9,
      status: 'active',
      permissions: [
        { code: 'house:review', module: 'house', action: 'review', scopeType: 'platform', houseId: null },
      ],
    });

    const detail = await getHouseDetail('house-1', 9, '1.2.3.4', 'agent');

    expect(detail.locked).toBe(false);
    expect(mocks.isHouseUnlockedForViewer).not.toHaveBeenCalled();
  });

  it('unlocks private fields for a tenant with a confirmed request or active contract', async () => {
    mocks.getPublicHouseBySlug.mockResolvedValue(detailRow());
    mocks.isHouseUnlockedForViewer.mockResolvedValue(true);

    const detail = await getHouseDetail('house-1', 9, '1.2.3.4', 'agent');

    expect(detail.locked).toBe(false);
    expect(mocks.isHouseUnlockedForViewer).toHaveBeenCalledWith(1, 9);
  });

  it('keeps an unrelated tenant locked', async () => {
    mocks.getPublicHouseBySlug.mockResolvedValue(detailRow());

    const detail = await getHouseDetail('house-1', 9, '1.2.3.4', 'agent');

    expect(detail.locked).toBe(true);
    expect((detail.house as { location: { address: unknown } }).location.address).toBeNull();
  });

  it('does not let a locked account unlock through a platform permission', async () => {
    mocks.getPublicHouseBySlug.mockResolvedValue(detailRow());
    mocks.getAccessSnapshot.mockResolvedValue({
      userId: 9,
      status: 'locked',
      permissions: [
        { code: 'house:review', module: 'house', action: 'review', scopeType: 'platform', houseId: null },
      ],
    });

    const detail = await getHouseDetail('house-1', 9, '1.2.3.4', 'agent');

    expect(detail.locked).toBe(true);
  });

  it('reports a missing or unpublished house', async () => {
    await expect(getHouseDetail('missing', undefined, '1.2.3.4', 'agent')).rejects.toMatchObject({
      code: 'HOUSE_NOT_FOUND',
    });
  });
});

describe('public service room detail', () => {
  it('serves a locked cached room to anonymous viewers with amenities and services', async () => {
    mocks.getPublicRoomById.mockResolvedValue(roomRow());
    mocks.listRoomImages.mockResolvedValue([
      { id: 2, mediaId: 20, isPrimary: 1, sortOrder: 0 },
    ]);
    mocks.listRoomAmenities.mockResolvedValue([{ id: 3, name: 'Wifi', icon: 'wifi' }]);
    mocks.listRoomServices.mockResolvedValue([
      { id: 9, name: 'Điện', unit: 'kWh', price: '3500.00', calcType: 'meter', quantity: '2.00', customPrice: null },
    ]);

    const detail = await getRoomDetail(5, undefined);

    expect(detail).toMatchObject({
      locked: true,
      room: { id: 5, roomNumber: 'P-101' },
      house: { location: { address: null }, landlord: { phone: null } },
    });
    expect(detail.images).toEqual([
      expect.objectContaining({ mediaId: 20, url: 'https://cdn.test/20' }),
    ]);
    expect(detail.amenities).toEqual([{ id: 3, name: 'Wifi', icon: 'wifi' }]);
    expect(detail.services[0]).toMatchObject({ id: 9, quantity: '2.00' });
    expect(mocks.getOrSetPublicCache).toHaveBeenCalledWith('room:5:locked', expect.any(Function));
    expect(mocks.recordHouseView).not.toHaveBeenCalled();
  });

  it('reports a room that is not publicly bookable', async () => {
    await expect(getRoomDetail(5, undefined)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
  });

  it('unlocks an owner-viewed room and keeps unrelated viewers locked', async () => {
    mocks.getPublicRoomById.mockResolvedValue(roomRow());

    const owner = await getRoomDetail(5, 7);
    expect(owner.locked).toBe(false);
    expect((owner.house as { location: { address: unknown } }).location.address).toBe('123 Đường Lê Lợi');

    mocks.getOrSetPublicCache.mockClear();
    const stranger = await getRoomDetail(5, 9);
    expect(stranger.locked).toBe(true);
    expect(mocks.getOrSetPublicCache).toHaveBeenCalledWith('room:5:locked', expect.any(Function));
  });
});

describe('public service catalogs', () => {
  it('returns the amenity catalog with only public fields', async () => {
    mocks.listAmenities.mockResolvedValue([{ id: 3, name: 'Wifi', icon: 'wifi' }]);

    await expect(listAmenities()).resolves.toEqual({
      amenities: [{ id: 3, name: 'Wifi', icon: 'wifi' }],
    });
    expect(mocks.getOrSetPublicCache).toHaveBeenCalledWith('amenities', expect.any(Function));
  });

  it('builds the sitemap from published houses and bookable rooms', async () => {
    mocks.listSitemapHouses.mockResolvedValue([
      { slug: 'house-a', updatedAt: new Date('2026-01-01T00:00:00Z') },
    ]);
    mocks.listSitemapRooms.mockResolvedValue([
      { id: 5, updatedAt: new Date('2026-01-02T00:00:00Z') },
    ]);

    const sitemap = await getSitemap();

    expect(sitemap).toEqual({
      houses: [{ url: 'https://rent.test/houses/house-a', lastModified: '2026-01-01T00:00:00.000Z' }],
      rooms: [{ url: 'https://rent.test/rooms/5', lastModified: '2026-01-02T00:00:00.000Z' }],
    });
    expect(mocks.listSitemapRooms).toHaveBeenCalledWith(false);
  });
});
