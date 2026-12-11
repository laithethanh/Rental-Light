import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transaction } from 'sequelize';

const mocks = vi.hoisted(() => ({
  amenityFindAll: vi.fn(),
  amenityFindAndCountAll: vi.fn(),
  amenityBulkCreate: vi.fn(),
  houseFindAndCountAll: vi.fn(),
  houseFindByPk: vi.fn(),
  houseCreate: vi.fn(),
  houseUpdate: vi.fn(),
  houseDestroy: vi.fn(),
  houseImageFindAll: vi.fn(),
  houseImageFindOne: vi.fn(),
  houseImageCreate: vi.fn(),
  houseImageUpdate: vi.fn(),
  houseImageDestroy: vi.fn(),
  roomFindAndCountAll: vi.fn(),
  roomFindByPk: vi.fn(),
  roomCreate: vi.fn(),
  roomUpdate: vi.fn(),
  roomDestroy: vi.fn(),
  roomImageFindAll: vi.fn(),
  roomImageFindOne: vi.fn(),
  roomImageCreate: vi.fn(),
  roomImageUpdate: vi.fn(),
  roomImageDestroy: vi.fn(),
  roomAmenityFindAll: vi.fn(),
  roomAmenityDestroy: vi.fn(),
  roomAssetFindAll: vi.fn(),
  roomAssetFindOne: vi.fn(),
  roomAssetCreate: vi.fn(),
  roomAssetUpdate: vi.fn(),
  roomAssetDestroy: vi.fn(),
  roomServiceFindAll: vi.fn(),
  roomServiceFindOne: vi.fn(),
  roomServiceCreate: vi.fn(),
  roomServiceUpdate: vi.fn(),
  roomServiceDestroy: vi.fn(),
  serviceFindAndCountAll: vi.fn(),
  serviceFindByPk: vi.fn(),
  serviceFindAll: vi.fn(),
  serviceCreate: vi.fn(),
  serviceUpdate: vi.fn(),
  priceHistoryFindAll: vi.fn(),
  priceHistoryCreate: vi.fn(),
  priceHistoryFindOne: vi.fn(),
  sequelizeQuery: vi.fn(),
}));

vi.mock('../../models', () => ({
  Amenity: {
    findAll: mocks.amenityFindAll,
    findAndCountAll: mocks.amenityFindAndCountAll,
  },
  House: {
    findAndCountAll: mocks.houseFindAndCountAll,
    findByPk: mocks.houseFindByPk,
    create: mocks.houseCreate,
    update: mocks.houseUpdate,
    destroy: mocks.houseDestroy,
  },
  HouseImage: {
    findAll: mocks.houseImageFindAll,
    findOne: mocks.houseImageFindOne,
    create: mocks.houseImageCreate,
    update: mocks.houseImageUpdate,
    destroy: mocks.houseImageDestroy,
  },
  Room: {
    findAndCountAll: mocks.roomFindAndCountAll,
    findByPk: mocks.roomFindByPk,
    create: mocks.roomCreate,
    update: mocks.roomUpdate,
    destroy: mocks.roomDestroy,
  },
  RoomImage: {
    findAll: mocks.roomImageFindAll,
    findOne: mocks.roomImageFindOne,
    create: mocks.roomImageCreate,
    update: mocks.roomImageUpdate,
    destroy: mocks.roomImageDestroy,
  },
  RoomAmenity: {
    findAll: mocks.roomAmenityFindAll,
    destroy: mocks.roomAmenityDestroy,
    bulkCreate: mocks.amenityBulkCreate,
  },
  RoomAsset: {
    findAll: mocks.roomAssetFindAll,
    findOne: mocks.roomAssetFindOne,
    create: mocks.roomAssetCreate,
    update: mocks.roomAssetUpdate,
    destroy: mocks.roomAssetDestroy,
  },
  RoomService: {
    findAll: mocks.roomServiceFindAll,
    findOne: mocks.roomServiceFindOne,
    create: mocks.roomServiceCreate,
    update: mocks.roomServiceUpdate,
    destroy: mocks.roomServiceDestroy,
  },
  Service: {
    findAndCountAll: mocks.serviceFindAndCountAll,
    findByPk: mocks.serviceFindByPk,
    findAll: mocks.serviceFindAll,
    create: mocks.serviceCreate,
    update: mocks.serviceUpdate,
  },
  ServicePriceHistory: {
    findAll: mocks.priceHistoryFindAll,
    create: mocks.priceHistoryCreate,
    findOne: mocks.priceHistoryFindOne,
  },
}));

vi.mock('../../config/database', () => ({
  sequelize: { query: mocks.sequelizeQuery },
}));

import * as repository from '../../repositories/property.repository';

const transaction = { id: 'property-repository-test' } as unknown as Transaction;

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.houseFindAndCountAll.mockResolvedValue({ rows: [], count: 0 });
  mocks.houseFindByPk.mockResolvedValue(null);
  mocks.houseCreate.mockResolvedValue({ id: 1 });
  mocks.houseUpdate.mockResolvedValue([1]);
  mocks.roomFindAndCountAll.mockResolvedValue({ rows: [], count: 0 });
  mocks.roomFindByPk.mockResolvedValue(null);
  mocks.roomUpdate.mockResolvedValue([1]);
  mocks.serviceFindAndCountAll.mockResolvedValue({ rows: [], count: 0 });
  mocks.serviceFindByPk.mockResolvedValue(null);
  mocks.serviceFindAll.mockResolvedValue([]);
  mocks.amenityFindAndCountAll.mockResolvedValue({ rows: [], count: 0 });
  mocks.roomAmenityFindAll.mockResolvedValue([]);
  mocks.amenityFindAll.mockResolvedValue([]);
  mocks.priceHistoryFindOne.mockResolvedValue(null);
  mocks.sequelizeQuery.mockResolvedValue([]);
});

describe('property repository query construction', () => {
  it('adds house and pending-review filters only when supplied', async () => {
    await repository.listHouses(7, { page: 1, limit: 10 });
    expect(mocks.houseFindAndCountAll.mock.calls[0]?.[0].where).toEqual({ landlordId: 7 });

    await repository.listHouses(7, {
      page: 2,
      limit: 5,
      listingStatus: 'draft',
      provinceName: 'Hồ Chí Minh',
      search: 'central',
    });
    expect(mocks.houseFindAndCountAll.mock.calls[1]?.[0].where).toMatchObject({
      landlordId: 7,
      listingStatus: 'draft',
      provinceName: 'Hồ Chí Minh',
    });

    await repository.listPendingHouses({ page: 1, limit: 10, search: '' });
    expect(mocks.houseFindAndCountAll.mock.calls[2]?.[0].where).toEqual({ listingStatus: 'pending_review' });

    await repository.listPendingHouses({ page: 1, limit: 10, provinceName: 'Hồ Chí Minh', search: 'central' });
    expect(mocks.houseFindAndCountAll.mock.calls[3]?.[0].where).toMatchObject({
      listingStatus: 'pending_review',
      provinceName: 'Hồ Chí Minh',
    });
  });

  it('adds room and service filters for explicit false values and non-empty searches', async () => {
    await repository.listRooms(3, { page: 1, limit: 10 });
    expect(mocks.roomFindAndCountAll.mock.calls[0]?.[0].where).toEqual({ houseId: 3 });

    await repository.listRooms(3, { page: 2, limit: 5, status: 'available', isListed: false, search: 'A-1' });
    expect(mocks.roomFindAndCountAll.mock.calls[1]?.[0].where).toMatchObject({
      houseId: 3,
      status: 'available',
      isListed: false,
    });

    await repository.listServices(3, { page: 1, limit: 10 });
    expect(mocks.serviceFindAndCountAll.mock.calls[0]?.[0].where).toEqual({ houseId: 3 });

    await repository.listServices(3, { page: 1, limit: 10, isActive: false, search: 'water' });
    expect(mocks.serviceFindAndCountAll.mock.calls[1]?.[0].where).toMatchObject({ houseId: 3, isActive: false });
  });

  it('handles empty and populated room-amenity relations and amenity searches', async () => {
    expect(await repository.listRoomAmenities(8)).toEqual([]);
    expect(mocks.amenityFindAll).not.toHaveBeenCalled();

    mocks.roomAmenityFindAll.mockResolvedValueOnce([{ get: () => 4 }, { get: () => 6 }]);
    mocks.amenityFindAll.mockResolvedValueOnce([{ id: 4 }, { id: 6 }]);
    expect(await repository.listRoomAmenities(8)).toEqual([{ id: 4 }, { id: 6 }]);

    await repository.listAmenities({ page: 1, limit: 10 });
    expect(mocks.amenityFindAndCountAll.mock.calls[0]?.[0].where).toEqual({});

    await repository.listAmenities({ page: 1, limit: 10, search: 'air' });
    expect(mocks.amenityFindAndCountAll.mock.calls[1]?.[0].where).toHaveProperty('name');

    await repository.replaceRoomAmenities(8, [], transaction);
    expect(mocks.roomAmenityDestroy).toHaveBeenCalledWith({ where: { roomId: 8 }, transaction });
    expect(mocks.amenityBulkCreate).not.toHaveBeenCalled();

    await repository.replaceRoomAmenities(8, [4, 6], transaction);
    expect(mocks.amenityBulkCreate).toHaveBeenCalledWith(
      [{ roomId: 8, amenityId: 4 }, { roomId: 8, amenityId: 6 }],
      { transaction },
    );
  });
});

describe('property repository transaction options', () => {
  it('supports house and room persistence both inside and outside transactions', async () => {
    await repository.getHouse(1);
    await repository.getHouse(1, transaction);
    expect(mocks.houseFindByPk.mock.calls.map(([id, options]) => [id, options])).toEqual([
      [1, {}],
      [1, { transaction }],
    ]);

    await repository.insertHouse({ name: 'A' } as never);
    await repository.insertHouse({ name: 'B' } as never, transaction);
    expect(mocks.houseCreate.mock.calls[0]?.[1]).toEqual({});
    expect(mocks.houseCreate.mock.calls[1]?.[1]).toEqual({ transaction });

    await repository.saveHouse(1, { name: 'C' } as never);
    await repository.saveHouse(1, { name: 'D' } as never, transaction);
    expect(mocks.houseUpdate.mock.calls[0]?.[1]).toEqual({ where: { id: 1 } });
    expect(mocks.houseUpdate.mock.calls[1]?.[1]).toEqual({ where: { id: 1 }, transaction });

    await repository.getRoom(2);
    await repository.getRoom(2, transaction);
    await repository.insertRoom({ roomNumber: 'A' } as never);
    await repository.insertRoom({ roomNumber: 'B' } as never, transaction);
    await repository.updateRoomVersioned(2, 4, {});
    await repository.updateRoomVersioned(2, 4, {}, transaction);
    await repository.softDeleteRoom(2);
    await repository.softDeleteRoom(2, transaction);

    expect(mocks.roomFindByPk.mock.calls.map(([, options]) => options)).toEqual([{}, { transaction }]);
    expect(mocks.roomCreate.mock.calls.map(([, options]) => options)).toEqual([{}, { transaction }]);
    expect(mocks.roomUpdate.mock.calls.map(([, options]) => options)).toEqual([
      { where: { id: 2, version: 4 } },
      { where: { id: 2, version: 4 }, transaction },
    ]);
    expect(mocks.roomDestroy.mock.calls.map(([options]) => options)).toEqual([
      { where: { id: 2 } },
      { where: { id: 2 }, transaction },
    ]);
  });

  it('forwards optional transactions through image, asset, and service relations', async () => {
    await repository.findHouseImage(1, 2);
    await repository.findHouseImage(1, 2, transaction);
    await repository.deleteHouseImage(1, 2);
    await repository.deleteHouseImage(1, 2, transaction);
    await repository.findRoomImage(3, 4);
    await repository.findRoomImage(3, 4, transaction);
    await repository.findRoomAsset(3, 5);
    await repository.findRoomAsset(3, 5, transaction);
    await repository.insertRoomAsset({ name: 'desk' } as never);
    await repository.insertRoomAsset({ name: 'chair' } as never, transaction);
    await repository.updateRoomAsset(3, 5, {});
    await repository.updateRoomAsset(3, 5, {}, transaction);
    await repository.deleteRoomAsset(3, 5);
    await repository.deleteRoomAsset(3, 5, transaction);
    await repository.getService(6);
    await repository.getService(6, transaction);
    await repository.getServicesByIds([6]);
    await repository.getServicesByIds([6], transaction);
    await repository.getRoomService(3, 6);
    await repository.getRoomService(3, 6, transaction);
    await repository.deleteRoomService(3, 6);
    await repository.deleteRoomService(3, 6, transaction);

    expect(mocks.houseImageFindOne.mock.calls.map(([options]) => options)).toEqual([
      { where: { id: 2, houseId: 1 } },
      { where: { id: 2, houseId: 1 }, transaction },
    ]);
    expect(mocks.houseImageDestroy.mock.calls.map(([options]) => options)).toEqual([
      { where: { id: 2, houseId: 1 } },
      { where: { id: 2, houseId: 1 }, transaction },
    ]);
    expect(mocks.roomImageFindOne.mock.calls.map(([options]) => options)).toEqual([
      { where: { id: 4, roomId: 3 } },
      { where: { id: 4, roomId: 3 }, transaction },
    ]);
    expect(mocks.roomAssetFindOne.mock.calls.map(([options]) => options)).toEqual([
      { where: { id: 5, roomId: 3 } },
      { where: { id: 5, roomId: 3 }, transaction },
    ]);
    expect(mocks.roomAssetCreate.mock.calls.map(([, options]) => options)).toEqual([{}, { transaction }]);
    expect(mocks.roomAssetUpdate.mock.calls.map(([, options]) => options)).toEqual([
      { where: { id: 5, roomId: 3 } },
      { where: { id: 5, roomId: 3 }, transaction },
    ]);
    expect(mocks.roomAssetDestroy.mock.calls.map(([options]) => options)).toEqual([
      { where: { id: 5, roomId: 3 } },
      { where: { id: 5, roomId: 3 }, transaction },
    ]);
    expect(mocks.serviceFindByPk.mock.calls.map(([, options]) => options)).toEqual([{}, { transaction }]);
    expect(mocks.serviceFindAll.mock.calls[0]?.[0].transaction).toBeUndefined();
    expect(mocks.serviceFindAll.mock.calls[1]?.[0].transaction).toBe(transaction);
    expect(mocks.roomServiceFindOne.mock.calls.map(([options]) => options)).toEqual([
      { where: { roomId: 3, serviceId: 6 } },
      { where: { roomId: 3, serviceId: 6 }, transaction },
    ]);
    expect(mocks.roomServiceDestroy.mock.calls.map(([options]) => options)).toEqual([
      { where: { roomId: 3, serviceId: 6 } },
      { where: { roomId: 3, serviceId: 6 }, transaction },
    ]);
  });
});

describe('property repository admin queue and price lookups', () => {
  it('builds admin house filters only when supplied', async () => {
    await repository.listAllHouses({ page: 1, limit: 10 });
    expect(mocks.houseFindAndCountAll.mock.calls[0]?.[0].where).toEqual({});

    await repository.listAllHouses({
      page: 2,
      limit: 5,
      listingStatus: 'hidden',
      provinceName: 'Hồ Chí Minh',
      search: 'central',
    });
    const where = mocks.houseFindAndCountAll.mock.calls[1]?.[0].where as Record<string, unknown>;
    expect(where.listingStatus).toBe('hidden');
    expect(where.provinceName).toBe('Hồ Chí Minh');
    expect(Object.getOwnPropertySymbols(where).length).toBeGreaterThan(0);
  });

  it('forwards optional transactions for room-image deletion and room-service listing', async () => {
    await repository.deleteRoomImage(3, 4);
    await repository.deleteRoomImage(3, 4, transaction);
    expect(mocks.roomImageDestroy.mock.calls.map(([options]) => options)).toEqual([
      { where: { id: 4, roomId: 3 } },
      { where: { id: 4, roomId: 3 }, transaction },
    ]);

    await repository.listRoomServices(5);
    await repository.listRoomServices(5, transaction);
    expect(mocks.roomServiceFindAll.mock.calls.map(([options]) => options)).toEqual([
      { where: { roomId: 5 }, order: [['serviceId', 'ASC']] },
      { where: { roomId: 5 }, order: [['serviceId', 'ASC']], transaction },
    ]);
  });

  it('resolves effective prices from history, service fallback and missing services', async () => {
    mocks.priceHistoryFindOne.mockResolvedValueOnce({ price: '100.00' });
    await expect(repository.findEffectiveServicePrice(9, '2026-01-01')).resolves.toBe('100.00');
    expect(mocks.serviceFindByPk).not.toHaveBeenCalled();

    mocks.priceHistoryFindOne.mockResolvedValueOnce(null);
    mocks.serviceFindByPk.mockResolvedValueOnce({ price: '55.00' });
    await expect(repository.findEffectiveServicePrice(9, '2026-01-01')).resolves.toBe('55.00');

    mocks.priceHistoryFindOne.mockResolvedValueOnce(null);
    mocks.serviceFindByPk.mockResolvedValueOnce(null);
    await expect(repository.findEffectiveServicePrice(9, '2026-01-01')).resolves.toBeNull();

    mocks.priceHistoryFindOne.mockResolvedValueOnce(null);
    mocks.serviceFindByPk.mockResolvedValueOnce({ price: '1.00' });
    await expect(repository.findEffectiveServicePrice(9, '2026-01-01', transaction)).resolves.toBe('1.00');
    expect(mocks.priceHistoryFindOne.mock.calls.at(-1)?.[0].transaction).toBe(transaction);
    expect(mocks.serviceFindByPk.mock.calls.at(-1)?.[1]).toEqual({
      attributes: ['price'],
      transaction,
    });
  });

  it('maps accessible house ids from the RBAC query', async () => {
    mocks.sequelizeQuery.mockResolvedValueOnce([{ houseId: '3' }, { houseId: 4 }]);

    await expect(repository.listAccessibleHouseIds(7)).resolves.toEqual([3, 4]);
    expect(mocks.sequelizeQuery).toHaveBeenCalledWith(
      expect.stringContaining('SELECT DISTINCT ur.houseId'),
      expect.objectContaining({
        replacements: { userId: 7, permissionCode: expect.any(String) },
      }),
    );
  });
});
