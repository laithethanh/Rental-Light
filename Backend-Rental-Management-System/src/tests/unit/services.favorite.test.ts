import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listFavoriteRooms: vi.fn(),
  listRoomImagesForRooms: vi.fn(),
  getPublicRoomById: vi.fn(),
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
  resolveMediaUrls: vi.fn(),
}));

vi.mock('../../config/env', () => ({
  env: { public: { includePartiallyRented: false } },
}));

vi.mock('../../repositories/public.repository', () => ({
  listFavoriteRooms: mocks.listFavoriteRooms,
  listRoomImagesForRooms: mocks.listRoomImagesForRooms,
  getPublicRoomById: mocks.getPublicRoomById,
  addFavorite: mocks.addFavorite,
  removeFavorite: mocks.removeFavorite,
}));

vi.mock('../../services/media/media.service', () => ({
  resolveMediaUrls: mocks.resolveMediaUrls,
}));

import {
  addFavorite,
  listFavorites,
  removeFavorite,
} from '../../services/favorite.service';

const favoriteRow = (overrides: Record<string, unknown> = {}) => ({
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
  mocks.listFavoriteRooms.mockResolvedValue([]);
  mocks.listRoomImagesForRooms.mockResolvedValue([]);
  mocks.getPublicRoomById.mockResolvedValue(null);
  mocks.addFavorite.mockResolvedValue([{ userId: 1, roomId: 5 }, true]);
  mocks.removeFavorite.mockResolvedValue(1);
  mocks.resolveMediaUrls.mockResolvedValue(new Map());
});

describe('favorite service', () => {
  it('returns an empty list without loading images when the user has no favorites', async () => {
    await expect(listFavorites(1)).resolves.toEqual({ rooms: [] });
    expect(mocks.listRoomImagesForRooms).not.toHaveBeenCalled();
    expect(mocks.resolveMediaUrls).toHaveBeenCalledWith([]);
  });

  it('maps favorite rooms and uses the first resolvable image as the primary image', async () => {
    mocks.listFavoriteRooms.mockResolvedValue([
      favoriteRow({ id: 5 }),
      favoriteRow({ id: 6, roomNumber: 'P-102' }),
    ]);
    mocks.listRoomImagesForRooms.mockResolvedValue([
      { roomId: 5, mediaId: 10, isPrimary: 1, sortOrder: 0 },
      { roomId: 5, mediaId: 11, isPrimary: 0, sortOrder: 1 },
      { roomId: 6, mediaId: 12, isPrimary: 1, sortOrder: 0 },
    ]);
    mocks.resolveMediaUrls.mockResolvedValue(
      new Map([
        [10, 'https://cdn.test/10'],
        [12, 'https://cdn.test/12'],
      ]),
    );

    const result = await listFavorites(1);

    expect(result.rooms).toHaveLength(2);
    expect(result.rooms[0]).toMatchObject({
      id: 5,
      roomNumber: 'P-101',
      primaryImageUrl: 'https://cdn.test/10',
      house: { id: 3, slug: 'house-1', name: 'Nhà Trung Tâm' },
    });
    expect(result.rooms[1]).toMatchObject({ id: 6, primaryImageUrl: 'https://cdn.test/12' });
  });

  it('falls back to a null primary image when no media URL resolves', async () => {
    mocks.listFavoriteRooms.mockResolvedValue([favoriteRow()]);
    mocks.listRoomImagesForRooms.mockResolvedValue([
      { roomId: 5, mediaId: 10, isPrimary: 1, sortOrder: 0 },
    ]);
    mocks.resolveMediaUrls.mockResolvedValue(new Map());

    const result = await listFavorites(1);

    expect(result.rooms[0]?.primaryImageUrl).toBeNull();
  });

  it('rejects adding a room that is not publicly bookable', async () => {
    await expect(addFavorite(1, 5)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
    expect(mocks.addFavorite).not.toHaveBeenCalled();
  });

  it('adds a bookable room idempotently', async () => {
    mocks.getPublicRoomById.mockResolvedValue(favoriteRow());

    await expect(addFavorite(1, 5)).resolves.toEqual({ roomId: 5, favorited: true });
    expect(mocks.getPublicRoomById).toHaveBeenCalledWith(5, false);
    expect(mocks.addFavorite).toHaveBeenCalledWith(1, 5);
  });

  it('removes a favorite regardless of whether it exists', async () => {
    mocks.removeFavorite.mockResolvedValue(0);

    await expect(removeFavorite(1, 5)).resolves.toBeUndefined();
    expect(mocks.removeFavorite).toHaveBeenCalledWith(1, 5);
  });
});
