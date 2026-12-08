import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Op } from 'sequelize';

const mocks = vi.hoisted(() => ({
  sequelizeQuery: vi.fn(),
  favoriteFindAll: vi.fn(),
  favoriteFindOrCreate: vi.fn(),
  favoriteDestroy: vi.fn(),
  amenityFindAll: vi.fn(),
  houseImageFindAll: vi.fn(),
  roomImageFindAll: vi.fn(),
  roomAmenityFindAll: vi.fn(),
}));

vi.mock('../../config/database', () => ({
  sequelize: { query: mocks.sequelizeQuery },
}));

vi.mock('../../models', () => ({
  Amenity: { findAll: mocks.amenityFindAll },
  Favorite: {
    findAll: mocks.favoriteFindAll,
    findOrCreate: mocks.favoriteFindOrCreate,
    destroy: mocks.favoriteDestroy,
  },
  HouseImage: { findAll: mocks.houseImageFindAll },
  RoomImage: { findAll: mocks.roomImageFindAll },
  RoomAmenity: { findAll: mocks.roomAmenityFindAll },
}));

import * as repository from '../../repositories/public.repository';

const lastQuery = () => {
  const call = mocks.sequelizeQuery.mock.calls[mocks.sequelizeQuery.mock.calls.length - 1];
  return {
    sql: String(call[0]),
    options: call[1] as { replacements: Record<string, unknown> },
  };
};

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.sequelizeQuery.mockResolvedValue([]);
  mocks.favoriteFindAll.mockResolvedValue([]);
  mocks.favoriteFindOrCreate.mockResolvedValue([{ userId: 1, roomId: 2 }, true]);
  mocks.favoriteDestroy.mockResolvedValue(1);
  mocks.amenityFindAll.mockResolvedValue([]);
  mocks.houseImageFindAll.mockResolvedValue([]);
  mocks.roomImageFindAll.mockResolvedValue([]);
  mocks.roomAmenityFindAll.mockResolvedValue([]);
});

describe('public repository search query', () => {
  it('limits to published houses with active landlords and bookable available rooms', async () => {
    mocks.sequelizeQuery.mockResolvedValue([{ id: 1 }]);

    const rows = await repository.searchPublicHouses({ limit: 10, includePartiallyRented: false });

    expect(rows).toEqual([{ id: 1 }]);
    const { sql, options } = lastQuery();
    expect(sql).toContain("h.listingStatus = 'published'");
    expect(sql).toContain('h.deletedAt IS NULL');
    expect(sql).toContain("u.status = 'active'");
    expect(sql).toContain("r.status IN ('available')");
    expect(sql).toContain('r.isListed = 1');
    expect(sql).toContain('r.currentPeople < r.maxPeople');
    expect(sql).toContain('c.openKey = 1');
    expect(sql).toContain('d.activeKey = 1');
    expect(options.replacements).toEqual({ limit: 10 });
  });

  it('includes partially rented rooms only when configured', async () => {
    await repository.searchPublicHouses({ limit: 5, includePartiallyRented: true });

    expect(lastQuery().sql).toContain("r.status IN ('available','partially_rented')");
  });

  it('escapes q wildcards and adds a case-insensitive name/address filter', async () => {
    await repository.searchPublicHouses({
      limit: 5,
      includePartiallyRented: false,
      q: '100%_!',
    });

    const { sql, options } = lastQuery();
    expect(sql).toContain("h.name LIKE :q ESCAPE '!'");
    expect(sql).toContain("h.address LIKE :q ESCAPE '!'");
    expect(options.replacements.q).toBe('%100!%!_!!%');
  });

  it('adds location, price and area filters with their replacements', async () => {
    await repository.searchPublicHouses({
      limit: 20,
      includePartiallyRented: false,
      provinceCode: '79',
      districtCode: '760',
      wardCode: '26734',
      minPrice: '1000000',
      maxPrice: '5000000',
      minArea: '10',
      maxArea: '50',
    });

    const { sql, options } = lastQuery();
    expect(sql).toContain('h.provinceCode = :provinceCode');
    expect(sql).toContain('h.districtCode = :districtCode');
    expect(sql).toContain('h.wardCode = :wardCode');
    expect(sql).toContain('r.priceRoom >= :minPrice');
    expect(sql).toContain('r.priceRoom <= :maxPrice');
    expect(sql).toContain('r.area >= :minArea');
    expect(sql).toContain('r.area <= :maxArea');
    expect(options.replacements).toMatchObject({
      provinceCode: '79',
      districtCode: '760',
      wardCode: '26734',
      minPrice: '1000000',
      maxPrice: '5000000',
      minArea: '10',
      maxArea: '50',
    });
  });

  it('requires every requested amenity to be present on the room', async () => {
    await repository.searchPublicHouses({
      limit: 5,
      includePartiallyRented: false,
      amenities: [3, 7],
    });

    const { sql, options } = lastQuery();
    expect(sql).toContain('SELECT COUNT(DISTINCT ra.amenityId)');
    expect(sql).toContain('ra.amenityId IN (:amenity0, :amenity1)');
    expect(sql).toContain('= 2');
    expect(options.replacements).toMatchObject({ amenity0: 3, amenity1: 7 });
  });

  it('applies the cursor condition only when both cursor parts are supplied', async () => {
    await repository.searchPublicHouses({
      limit: 5,
      includePartiallyRented: false,
      cursorAt: '2026-01-02 03:04:05',
      cursorId: 42,
    });
    expect(lastQuery().sql).toContain('COALESCE(h.reviewedAt, h.createdAt) < :cursorAt');
    expect(lastQuery().options.replacements).toMatchObject({
      cursorAt: '2026-01-02 03:04:05',
      cursorId: 42,
    });

    mocks.sequelizeQuery.mockClear();
    await repository.searchPublicHouses({ limit: 5, includePartiallyRented: false, cursorId: 42 });
    expect(lastQuery().sql).not.toContain(':cursorAt');
  });
});

describe('public repository detail lookups', () => {
  it('returns the first published house for a slug or null when absent', async () => {
    mocks.sequelizeQuery.mockResolvedValueOnce([{ id: 1, slug: 'a' }]);
    await expect(repository.getPublicHouseBySlug('a')).resolves.toEqual({ id: 1, slug: 'a' });
    expect(lastQuery().sql).toContain("h.listingStatus = 'published'");
    expect(lastQuery().sql).toContain("u.status = 'active'");
    expect(lastQuery().options.replacements).toEqual({ slug: 'a' });

    mocks.sequelizeQuery.mockResolvedValueOnce([]);
    await expect(repository.getPublicHouseBySlug('missing')).resolves.toBeNull();
  });

  it('looks up public rooms by house and by id', async () => {
    mocks.sequelizeQuery.mockResolvedValueOnce([{ id: 5 }]);
    await expect(repository.getPublicRoomsByHouse(3, false)).resolves.toEqual([{ id: 5 }]);
    expect(lastQuery().sql).toContain('r.houseId = :houseId');
    expect(lastQuery().options.replacements).toEqual({ houseId: 3 });

    mocks.sequelizeQuery.mockResolvedValueOnce([{ id: 5 }]);
    await expect(repository.getPublicRoomById(5, true)).resolves.toEqual({ id: 5 });
    expect(lastQuery().sql).toContain('r.id = :roomId');
    expect(lastQuery().sql).toContain("r.status IN ('available','partially_rented')");
    expect(lastQuery().options.replacements).toEqual({ roomId: 5 });

    mocks.sequelizeQuery.mockResolvedValueOnce([]);
    await expect(repository.getPublicRoomById(5, false)).resolves.toBeNull();
  });

  it('lists only active room services and all active house services', async () => {
    mocks.sequelizeQuery.mockResolvedValueOnce([{ id: 9 }]);
    await expect(repository.listRoomServices(5)).resolves.toEqual([{ id: 9 }]);
    expect(lastQuery().sql).toContain('rs.roomId = :roomId');
    expect(lastQuery().sql).toContain('s.isActive = 1');
    expect(lastQuery().options.replacements).toEqual({ roomId: 5 });

    mocks.sequelizeQuery.mockResolvedValueOnce([{ id: 9 }]);
    await expect(repository.listHouseServices(3)).resolves.toEqual([{ id: 9 }]);
    expect(lastQuery().sql).toContain('s.houseId = :houseId');
    expect(lastQuery().options.replacements).toEqual({ houseId: 3 });
  });

  it('unlocks a house for confirmed rental requests or active/finished contracts only', async () => {
    mocks.sequelizeQuery.mockResolvedValueOnce([{ unlocked: 1 }]);
    await expect(repository.isHouseUnlockedForViewer(3, 9)).resolves.toBe(true);
    expect(lastQuery().sql).toContain("rr.status IN ('confirmed','viewed','completed')");
    expect(lastQuery().sql).toContain("c.status IN ('active','finished')");
    expect(lastQuery().options.replacements).toEqual({ houseId: 3, userId: 9 });

    mocks.sequelizeQuery.mockResolvedValueOnce([]);
    await expect(repository.isHouseUnlockedForViewer(3, 9)).resolves.toBe(false);
  });
});

describe('public repository favorites', () => {
  it('short-circuits an empty favorite id lookup and returns the matching set otherwise', async () => {
    await expect(repository.getFavoriteRoomIds(1, [])).resolves.toEqual(new Set());
    expect(mocks.favoriteFindAll).not.toHaveBeenCalled();

    mocks.favoriteFindAll.mockResolvedValueOnce([{ roomId: 2 }, { roomId: 3 }]);
    await expect(repository.getFavoriteRoomIds(1, [2, 3])).resolves.toEqual(new Set([2, 3]));
    expect(mocks.favoriteFindAll).toHaveBeenCalledWith({ where: { userId: 1, roomId: [2, 3] } });
  });

  it('adds idempotently and removes favorites', async () => {
    await repository.addFavorite(1, 2);
    expect(mocks.favoriteFindOrCreate).toHaveBeenCalledWith({
      where: { userId: 1, roomId: 2 },
      defaults: { userId: 1, roomId: 2 },
    });

    await expect(repository.removeFavorite(1, 2)).resolves.toBe(1);
    expect(mocks.favoriteDestroy).toHaveBeenCalledWith({ where: { userId: 1, roomId: 2 } });
  });

  it('lists favorite rooms only for published houses with active landlords', async () => {
    mocks.sequelizeQuery.mockResolvedValueOnce([{ id: 2 }]);
    await expect(repository.listFavoriteRooms(1, false)).resolves.toEqual([{ id: 2 }]);

    const { sql, options } = lastQuery();
    expect(sql).toContain('FROM favorites f');
    expect(sql).toContain("h.listingStatus = 'published'");
    expect(sql).toContain("u.status = 'active'");
    expect(options.replacements).toEqual({ userId: 1 });
  });
});

describe('public repository images, amenities and sitemap', () => {
  it('lists house and room images in primary/sort order', async () => {
    await repository.listHouseImages(3);
    expect(mocks.houseImageFindAll).toHaveBeenCalledWith({
      where: { houseId: 3 },
      order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']],
    });

    await repository.listRoomImages(5);
    expect(mocks.roomImageFindAll).toHaveBeenCalledWith({
      where: { roomId: 5 },
      order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']],
    });

    await repository.listRoomImagesForRooms([5, 6]);
    expect(mocks.roomImageFindAll).toHaveBeenLastCalledWith({
      where: { roomId: { [Op.in]: [5, 6] } },
      order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']],
    });
  });

  it('returns an empty amenity list without querying when a room has none', async () => {
    mocks.roomAmenityFindAll.mockResolvedValueOnce([]);

    await expect(repository.listRoomAmenities(5)).resolves.toEqual([]);
    expect(mocks.amenityFindAll).not.toHaveBeenCalled();

    mocks.roomAmenityFindAll.mockResolvedValueOnce([{ amenityId: 3 }, { amenityId: 4 }]);
    mocks.amenityFindAll.mockResolvedValueOnce([{ id: 3 }]);
    await expect(repository.listRoomAmenities(5)).resolves.toEqual([{ id: 3 }]);
    expect(mocks.amenityFindAll).toHaveBeenCalledWith({
      where: { id: [3, 4] },
      order: [['name', 'ASC'], ['id', 'ASC']],
    });
  });

  it('queries the public amenity catalog without private columns', async () => {
    mocks.amenityFindAll.mockResolvedValueOnce([{ id: 1, name: 'Wifi', icon: 'wifi' }]);
    await expect(repository.listAmenities()).resolves.toEqual([{ id: 1, name: 'Wifi', icon: 'wifi' }]);
    expect(mocks.amenityFindAll).toHaveBeenCalledWith({
      attributes: ['id', 'name', 'icon'],
      order: [['name', 'ASC'], ['id', 'ASC']],
    });
  });

  it('builds sitemap houses and rooms from published, active, bookable data', async () => {
    mocks.sequelizeQuery.mockResolvedValueOnce([{ slug: 'a', updatedAt: '2026-01-01' }]);
    await expect(repository.listSitemapHouses()).resolves.toEqual([{ slug: 'a', updatedAt: '2026-01-01' }]);
    expect(lastQuery().sql).toContain("h.listingStatus = 'published'");
    expect(lastQuery().sql).toContain("u.status = 'active'");

    mocks.sequelizeQuery.mockResolvedValueOnce([{ id: 5, updatedAt: '2026-01-02' }]);
    await expect(repository.listSitemapRooms(true)).resolves.toEqual([{ id: 5, updatedAt: '2026-01-02' }]);
    expect(lastQuery().sql).toContain("r.status IN ('available','partially_rented')");
  });
});
