import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Op, UniqueConstraintError } from 'sequelize';
import type { Transaction } from 'sequelize';

const mocks = vi.hoisted(() => ({
  transaction: { id: 'property-service-transaction' },
  bankFindOne: vi.fn(),
  houseCreate: vi.fn(),
  houseFindByPk: vi.fn(),
  houseImageFindAll: vi.fn(),
  houseImageFindOne: vi.fn(),
  houseImageFindByPk: vi.fn(),
  houseImageCount: vi.fn(),
  houseImageDestroy: vi.fn(),
  houseImageUpdate: vi.fn(),
  roomCreate: vi.fn(),
  roomFindByPk: vi.fn(),
  roomCount: vi.fn(),
  roomUpdate: vi.fn(),
  roomDestroy: vi.fn(),
  roomImageFindAll: vi.fn(),
  roomImageFindOne: vi.fn(),
  roomImageDestroy: vi.fn(),
  roomAmenityDestroy: vi.fn(),
  roomAssetDestroy: vi.fn(),
  roomServiceDestroy: vi.fn(),
  serviceCreate: vi.fn(),
  serviceFindByPk: vi.fn(),
  serviceCount: vi.fn(),
  priceHistoryCreate: vi.fn(),
  priceHistoryFindOne: vi.fn(),
  mediaUpdate: vi.fn(),
  userRoleCount: vi.fn(),
  contractCount: vi.fn(),
  depositCount: vi.fn(),
  rentalRequestCount: vi.fn(),
  listHouses: vi.fn(),
  listPendingHouses: vi.fn(),
  getHouse: vi.fn(),
  getHouseForUpdate: vi.fn(),
  updateHouseStatusIf: vi.fn(),
  clearHousePrimaryImage: vi.fn(),
  insertHouseImage: vi.fn(),
  findHouseImage: vi.fn(),
  listHouseImages: vi.fn(),
  listRooms: vi.fn(),
  getRoom: vi.fn(),
  getRoomForUpdate: vi.fn(),
  clearRoomPrimaryImage: vi.fn(),
  insertRoomImage: vi.fn(),
  findRoomImage: vi.fn(),
  listRoomImages: vi.fn(),
  listRoomAmenities: vi.fn(),
  listRoomAssets: vi.fn(),
  listRoomServices: vi.fn(),
  updateRoomVersioned: vi.fn(),
  listAmenities: vi.fn(),
  findAmenitiesByIds: vi.fn(),
  replaceRoomAmenities: vi.fn(),
  insertRoomAsset: vi.fn(),
  findRoomAsset: vi.fn(),
  updateRoomAsset: vi.fn(),
  deleteRoomAsset: vi.fn(),
  listServices: vi.fn(),
  getService: vi.fn(),
  updateServiceActiveIf: vi.fn(),
  listPriceHistory: vi.fn(),
  getRoomService: vi.fn(),
  getServicesByIds: vi.fn(),
  listRoomServiceAssignments: vi.fn(),
  saveRoomService: vi.fn(),
  deleteRoomService: vi.fn(),
  attachMedia: vi.fn(),
  queueMediaDeletion: vi.fn(),
  resolveMediaUrls: vi.fn(),
  recordActivity: vi.fn(),
}));

vi.mock('../../models', () => ({
  BankAccount: { findOne: mocks.bankFindOne },
  Contract: { count: mocks.contractCount },
  Deposit: { count: mocks.depositCount },
  RentalRequest: { count: mocks.rentalRequestCount },
  House: { create: mocks.houseCreate },
  HouseImage: {
    findAll: mocks.houseImageFindAll,
    findOne: mocks.houseImageFindOne,
    findByPk: mocks.houseImageFindByPk,
    count: mocks.houseImageCount,
    destroy: mocks.houseImageDestroy,
    update: mocks.houseImageUpdate,
  },
  MediaAsset: { update: mocks.mediaUpdate },
  Room: {
    create: mocks.roomCreate,
    count: mocks.roomCount,
    update: mocks.roomUpdate,
    destroy: mocks.roomDestroy,
  },
  RoomImage: {
    findAll: mocks.roomImageFindAll,
    findOne: mocks.roomImageFindOne,
    destroy: mocks.roomImageDestroy,
  },
  RoomAmenity: { destroy: mocks.roomAmenityDestroy },
  RoomAsset: { destroy: mocks.roomAssetDestroy },
  RoomService: { destroy: mocks.roomServiceDestroy },
  Service: {
    create: mocks.serviceCreate,
    count: mocks.serviceCount,
  },
  ServicePriceHistory: {
    create: mocks.priceHistoryCreate,
    findOne: mocks.priceHistoryFindOne,
  },
  UserRole: { count: mocks.userRoleCount },
}));

vi.mock('../../repositories/property.repository', () => ({
  listHouses: mocks.listHouses,
  listPendingHouses: mocks.listPendingHouses,
  getHouse: mocks.getHouse,
  getHouseForUpdate: mocks.getHouseForUpdate,
  updateHouseStatusIf: mocks.updateHouseStatusIf,
  clearHousePrimaryImage: mocks.clearHousePrimaryImage,
  insertHouseImage: mocks.insertHouseImage,
  findHouseImage: mocks.findHouseImage,
  listHouseImages: mocks.listHouseImages,
  listRooms: mocks.listRooms,
  getRoom: mocks.getRoom,
  getRoomForUpdate: mocks.getRoomForUpdate,
  clearRoomPrimaryImage: mocks.clearRoomPrimaryImage,
  insertRoomImage: mocks.insertRoomImage,
  findRoomImage: mocks.findRoomImage,
  listRoomImages: mocks.listRoomImages,
  listRoomAmenities: mocks.listRoomAmenities,
  listRoomAssets: mocks.listRoomAssets,
  listRoomServices: mocks.listRoomServices,
  updateRoomVersioned: mocks.updateRoomVersioned,
  listAmenities: mocks.listAmenities,
  findAmenitiesByIds: mocks.findAmenitiesByIds,
  replaceRoomAmenities: mocks.replaceRoomAmenities,
  insertRoomAsset: mocks.insertRoomAsset,
  findRoomAsset: mocks.findRoomAsset,
  updateRoomAsset: mocks.updateRoomAsset,
  deleteRoomAsset: mocks.deleteRoomAsset,
  listServices: mocks.listServices,
  getService: mocks.getService,
  updateServiceActiveIf: mocks.updateServiceActiveIf,
  listPriceHistory: mocks.listPriceHistory,
  getRoomService: mocks.getRoomService,
  getServicesByIds: mocks.getServicesByIds,
  saveRoomService: mocks.saveRoomService,
  deleteRoomService: mocks.deleteRoomService,
}));

vi.mock('../../utils/transaction', () => ({
  withTransactionRetry: (callback: (transaction: unknown) => unknown) => callback(mocks.transaction),
}));

vi.mock('../../services/media/mediaAttachment.service', () => ({ attachMedia: mocks.attachMedia }));
vi.mock('../../services/media/media.service', () => ({
  queueMediaDeletion: mocks.queueMediaDeletion,
  resolveMediaUrls: mocks.resolveMediaUrls,
}));
vi.mock('../../services/activityLog.service', () => ({ recordActivity: mocks.recordActivity }));

import {
  addHouseImage,
  addRoomImage,
  addServicePrice,
  assignRoomService,
  createHouse,
  createHouseService,
  createRoom,
  deactivateHouseService,
  deleteHouse,
  deleteRoom,
  getHouseDetail,
  getRoomDetail,
  listRoomServices,
  removeHouseImage,
  removeRoomImage,
  removeAssignedRoomService,
  replaceRoomAmenities,
  reviewHouse,
  setHouseVisibility,
  setRoomPrimaryImage,
  submitHouseForReview,
  updateAssignedRoomService,
  updateHouse,
  updateHouseService,
  updateRoom,
} from '../../services/property.service';

const tx = mocks.transaction as unknown as Transaction;
const context = { ipAddress: '127.0.0.1', userAgent: 'vitest' };
const uniqueError = (fields: Record<string, unknown> = {}) =>
  new UniqueConstraintError({ message: 'duplicate key', errors: [], fields });

const model = <T extends Record<string, unknown>>(values: T) => {
  const instance = {
    ...values,
    update: vi.fn(async (changes: Record<string, unknown>) => Object.assign(instance, changes)),
    destroy: vi.fn(async () => undefined),
    get: vi.fn(({ plain }: { plain: true }) => (plain ? { ...values } : values)),
  };
  return instance;
};

const makeHouse = (overrides: Record<string, unknown> = {}) => model({
  id: 3,
  landlordId: 7,
  name: 'House 3',
  slug: 'house-3',
  address: 'Address',
  listingStatus: 'draft',
  description: 'Description',
  allowDirectPayment: true,
  allowPlatformPayment: true,
  ...overrides,
});

const makeRoom = (overrides: Record<string, unknown> = {}) => model({
  id: 5,
  houseId: 3,
  roomNumber: 'A-101',
  currentPeople: 0,
  status: 'available',
  version: 2,
  ...overrides,
});

const makeService = (overrides: Record<string, unknown> = {}) => model({
  id: 9,
  houseId: 3,
  name: 'Water',
  price: '100.00',
  isActive: true,
  ...overrides,
});

beforeEach(() => {
  Object.values(mocks).forEach((mock) => {
    if (typeof mock === 'function' && 'mockReset' in mock) mock.mockReset();
  });
  mocks.bankFindOne.mockResolvedValue({ id: 20 });
  mocks.houseCreate.mockResolvedValue({ id: 3, name: 'House 3', slug: 'house-3', address: 'Address' });
  mocks.houseImageFindAll.mockResolvedValue([]);
  mocks.houseImageFindOne.mockResolvedValue(null);
  mocks.houseImageFindByPk.mockResolvedValue(null);
  mocks.houseImageCount.mockResolvedValue(0);
  mocks.roomCreate.mockResolvedValue({ id: 5, roomNumber: 'A-101' });
  mocks.roomFindByPk.mockResolvedValue(null);
  mocks.roomCount.mockResolvedValue(0);
  mocks.roomUpdate.mockResolvedValue([1]);
  mocks.roomImageFindAll.mockResolvedValue([]);
  mocks.roomImageFindOne.mockResolvedValue(null);
  mocks.serviceCreate.mockResolvedValue({ id: 9, name: 'Water', price: '100.00' });
  mocks.serviceCount.mockResolvedValue(0);
  mocks.priceHistoryCreate.mockResolvedValue(undefined);
  mocks.priceHistoryFindOne.mockResolvedValue(null);
  mocks.mediaUpdate.mockResolvedValue([1]);
  mocks.userRoleCount.mockResolvedValue(0);
  mocks.contractCount.mockResolvedValue(0);
  mocks.depositCount.mockResolvedValue(0);
  mocks.rentalRequestCount.mockResolvedValue(0);
  mocks.getHouse.mockResolvedValue(makeHouse());
  mocks.getHouseForUpdate.mockResolvedValue(makeHouse());
  mocks.updateHouseStatusIf.mockResolvedValue(1);
  mocks.getRoomForUpdate.mockResolvedValue(makeRoom());
  mocks.updateServiceActiveIf.mockResolvedValue(1);
  mocks.findHouseImage.mockResolvedValue(null);
  mocks.findRoomImage.mockResolvedValue(null);
  mocks.listHouseImages.mockResolvedValue([]);
  mocks.getRoom.mockResolvedValue(makeRoom());
  mocks.listRoomImages.mockResolvedValue([]);
  mocks.listRoomAmenities.mockResolvedValue([]);
  mocks.listRoomAssets.mockResolvedValue([]);
  mocks.listRoomServices.mockResolvedValue([]);
  mocks.updateRoomVersioned.mockResolvedValue(1);
  mocks.listAmenities.mockResolvedValue({ rows: [], total: 0 });
  mocks.findAmenitiesByIds.mockResolvedValue([]);
  mocks.insertRoomAsset.mockResolvedValue({ id: 1 });
  mocks.findRoomAsset.mockResolvedValue(null);
  mocks.updateRoomAsset.mockResolvedValue([1]);
  mocks.deleteRoomAsset.mockResolvedValue(1);
  mocks.listServices.mockResolvedValue({ rows: [], total: 0 });
  mocks.getService.mockResolvedValue(makeService());
  mocks.listPriceHistory.mockResolvedValue([]);
  mocks.getRoomService.mockResolvedValue(null);
  mocks.getServicesByIds.mockResolvedValue([]);
  mocks.saveRoomService.mockResolvedValue({ id: 1, roomId: 5, serviceId: 9 });
  mocks.deleteRoomService.mockResolvedValue(1);
  mocks.attachMedia.mockImplementation(async ({ mediaId, attach }: { mediaId: number; attach: () => Promise<void> }) => {
    await attach();
    return { id: mediaId, status: 'attached' };
  });
  mocks.resolveMediaUrls.mockResolvedValue(new Map());
  mocks.recordActivity.mockResolvedValue(undefined);
  mocks.queueMediaDeletion.mockResolvedValue(undefined);
});

describe('property service house lifecycle', () => {
  it('validates payment modes and bank-account ownership before creating a house', async () => {
    await expect(createHouse(7, {
      allowDirectPayment: false,
      allowPlatformPayment: false,
    } as never, context)).rejects.toMatchObject({ code: 'HOUSE_PAYMENT_MODE_REQUIRED' });

    mocks.bankFindOne.mockResolvedValueOnce(null);
    await expect(createHouse(7, { defaultBankAccountId: 20 } as never, context)).rejects.toMatchObject({
      code: 'HOUSE_BANK_ACCOUNT_NOT_OWNED',
    });

    await createHouse(7, { defaultBankAccountId: null } as never, context);
    expect(mocks.bankFindOne).toHaveBeenCalledTimes(1);
    expect(mocks.houseCreate).toHaveBeenCalledWith(
      expect.objectContaining({ landlordId: 7, listingStatus: 'draft' }),
      { transaction: tx },
    );
  });

  it('maps duplicate house slugs and exercises update state/payment rules', async () => {
    mocks.houseCreate.mockRejectedValueOnce(uniqueError({ slug: 'house-3' }));
    await expect(createHouse(7, {} as never, context)).rejects.toMatchObject({ code: 'HOUSE_SLUG_TAKEN' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(null);
    await expect(updateHouse(7, 3, {} as never, context)).rejects.toMatchObject({ code: 'HOUSE_NOT_FOUND' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ listingStatus: 'pending_review' }));
    await expect(updateHouse(7, 3, {} as never, context)).rejects.toMatchObject({ code: 'STATE_CONFLICT' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ allowDirectPayment: true, allowPlatformPayment: false }));
    await expect(updateHouse(7, 3, { allowDirectPayment: false } as never, context)).rejects.toMatchObject({
      code: 'HOUSE_PAYMENT_MODE_REQUIRED',
    });

    const published = makeHouse({ listingStatus: 'published' });
    mocks.getHouseForUpdate.mockResolvedValueOnce(published);
    await updateHouse(7, 3, { name: 'Updated' } as never, context);
    expect(published.update).toHaveBeenCalledWith(
      { name: 'Updated', listingStatus: 'draft' },
      { transaction: tx },
    );

    const hidden = makeHouse({ listingStatus: 'hidden' });
    mocks.getHouseForUpdate.mockResolvedValueOnce(hidden);
    await updateHouse(7, 3, { name: 'Updated again' } as never, context);
    expect(hidden.update).toHaveBeenCalledWith(
      { name: 'Updated again', listingStatus: 'draft' },
      { transaction: tx },
    );
  });

  it('blocks deletion with children, cleans attached media and queues deletion after commit', async () => {
    mocks.getHouseForUpdate.mockResolvedValueOnce(null);
    await expect(deleteHouse(7, 3, context)).rejects.toMatchObject({ code: 'HOUSE_NOT_FOUND' });

    mocks.roomCount.mockResolvedValueOnce(1);
    await expect(deleteHouse(7, 3, context)).rejects.toMatchObject({ code: 'HOUSE_DELETE_BLOCKED' });

    mocks.roomCount.mockResolvedValueOnce(0);
    mocks.serviceCount.mockResolvedValueOnce(1);
    await expect(deleteHouse(7, 3, context)).rejects.toMatchObject({ code: 'HOUSE_DELETE_BLOCKED' });

    mocks.serviceCount.mockResolvedValueOnce(0);
    mocks.userRoleCount.mockResolvedValueOnce(1);
    await expect(deleteHouse(7, 3, context)).rejects.toMatchObject({ code: 'HOUSE_DELETE_BLOCKED' });

    await deleteHouse(7, 3, context);
    expect(mocks.houseImageDestroy).toHaveBeenCalledWith({ where: { houseId: 3 }, transaction: tx });
    expect(mocks.mediaUpdate).not.toHaveBeenCalled();
    expect(mocks.queueMediaDeletion).not.toHaveBeenCalled();

    mocks.houseImageFindAll.mockResolvedValueOnce([{ mediaId: 12 }, { mediaId: 12 }, { mediaId: 13 }]);
    await deleteHouse(7, 3, context);
    expect(mocks.mediaUpdate).toHaveBeenCalledWith(
      { status: 'delete_pending' },
      { where: { id: { [Op.in]: [12, 13] }, status: 'attached' }, transaction: tx },
    );
    expect(mocks.queueMediaDeletion).toHaveBeenCalledTimes(2);
    expect(mocks.queueMediaDeletion).toHaveBeenNthCalledWith(1, 12);
    expect(mocks.queueMediaDeletion).toHaveBeenNthCalledWith(2, 13);
  });

  it('covers submit readiness, visibility and review decisions', async () => {
    mocks.getHouseForUpdate.mockResolvedValueOnce(null);
    await expect(submitHouseForReview(7, 3, context)).rejects.toMatchObject({ code: 'HOUSE_NOT_FOUND' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ listingStatus: 'published' }));
    await expect(submitHouseForReview(7, 3, context)).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ description: '   ' }));
    await expect(submitHouseForReview(7, 3, context)).rejects.toMatchObject({ code: 'LISTING_NOT_SUBMITTABLE' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse());
    mocks.roomCount.mockResolvedValueOnce(0);
    mocks.houseImageCount.mockResolvedValueOnce(1);
    await expect(submitHouseForReview(7, 3, context)).rejects.toMatchObject({ code: 'LISTING_NOT_SUBMITTABLE' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse());
    mocks.roomCount.mockResolvedValueOnce(1);
    mocks.houseImageCount.mockResolvedValueOnce(0);
    await expect(submitHouseForReview(7, 3, context)).rejects.toMatchObject({ code: 'LISTING_NOT_SUBMITTABLE' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ listingStatus: 'rejected' }));
    mocks.roomCount.mockResolvedValueOnce(1);
    mocks.houseImageCount.mockResolvedValueOnce(1);
    await submitHouseForReview(7, 3, context);
    expect(mocks.updateHouseStatusIf).toHaveBeenCalledWith(
      3,
      ['draft', 'rejected'],
      'pending_review',
      { rejectReason: null },
      tx,
    );

    mocks.getHouseForUpdate.mockResolvedValueOnce(null);
    await expect(setHouseVisibility(7, 3, 'hidden', context)).rejects.toMatchObject({ code: 'HOUSE_NOT_FOUND' });
    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ listingStatus: 'draft' }));
    await expect(setHouseVisibility(7, 3, 'published', context)).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });

    mocks.getHouseForUpdate.mockResolvedValueOnce(null);
    await expect(reviewHouse(8, 3, { decision: 'approve' }, context)).rejects.toMatchObject({ code: 'HOUSE_NOT_FOUND' });
    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ listingStatus: 'draft' }));
    await expect(reviewHouse(8, 3, { decision: 'approve' }, context)).rejects.toMatchObject({ code: 'LISTING_INVALID_STATE' });
    mocks.getHouseForUpdate.mockResolvedValueOnce(makeHouse({ listingStatus: 'pending_review' }));
    await expect(reviewHouse(8, 3, { decision: 'reject', rejectReason: '   ' }, context)).rejects.toMatchObject({
      code: 'REASON_REQUIRED',
    });
  });
});

describe('property service images, rooms and amenities', () => {
  it('hydrates house detail images and returns a null URL when no media URL exists', async () => {
    mocks.getHouse.mockResolvedValueOnce(null);
    await expect(getHouseDetail(3)).rejects.toMatchObject({ code: 'HOUSE_NOT_FOUND' });

    mocks.listHouseImages.mockResolvedValueOnce([{ id: 1, mediaId: 14, isPrimary: true, sortOrder: 0 }]);
    mocks.resolveMediaUrls.mockResolvedValueOnce(new Map());
    const result = await getHouseDetail(3);
    expect(result.images).toEqual([{ id: 1, mediaId: 14, isPrimary: true, sortOrder: 0, url: null }]);
  });

  it('adds house images with duplicate, primary and hydration fallback paths', async () => {
    mocks.getHouse.mockResolvedValueOnce(null);
    await expect(addHouseImage(7, 3, { mediaId: 14, isPrimary: false, sortOrder: 0 })).rejects.toMatchObject({
      code: 'HOUSE_NOT_FOUND',
    });

    mocks.houseImageFindOne.mockResolvedValueOnce({ id: 1 });
    await expect(addHouseImage(7, 3, { mediaId: 14, isPrimary: false, sortOrder: 0 })).rejects.toMatchObject({
      code: 'DUPLICATE_RESOURCE',
    });

    mocks.houseImageFindAll.mockResolvedValueOnce([]);
    await expect(addHouseImage(7, 3, { mediaId: 14, isPrimary: true, sortOrder: 0 })).resolves.toEqual({ mediaId: 14 });
    expect(mocks.attachMedia).toHaveBeenCalledWith(expect.objectContaining({
      mediaId: 14,
      actorId: 7,
      purpose: 'house',
      transaction: tx,
    }));
  });

  it('removes primary and non-primary house images, including when no replacement exists', async () => {
    await expect(removeHouseImage(3, 10)).rejects.toMatchObject({ code: 'IMAGE_NOT_FOUND' });

    const primary = model({ id: 10, mediaId: 15, isPrimary: true });
    mocks.findHouseImage.mockResolvedValueOnce(primary);
    mocks.houseImageFindAll.mockResolvedValueOnce([]);
    await removeHouseImage(3, 10);
    expect(mocks.queueMediaDeletion).toHaveBeenCalledWith(15);

    const nonPrimary = model({ id: 11, mediaId: 16, isPrimary: false });
    mocks.findHouseImage.mockResolvedValueOnce(nonPrimary);
    await removeHouseImage(3, 11);
    expect(mocks.houseImageFindOne).toHaveBeenCalledTimes(1);
    expect(mocks.queueMediaDeletion).toHaveBeenCalledWith(16);
  });

  it('validates room update, optimistic locking and room deletion constraints', async () => {
    mocks.getRoom.mockResolvedValueOnce(null);
    await expect(updateRoom(7, 5, { version: 2 } as never, context)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });

    mocks.getRoom.mockResolvedValueOnce(makeRoom({ currentPeople: 2 }));
    await expect(updateRoom(7, 5, { version: 2, maxPeople: 1 } as never, context)).rejects.toMatchObject({
      code: 'ROOM_CAPACITY_INVALID',
    });

    mocks.updateRoomVersioned.mockResolvedValueOnce(0);
    await expect(updateRoom(7, 5, { version: 2, roomNumber: 'A-102' } as never, context)).rejects.toMatchObject({
      code: 'VERSION_CONFLICT',
    });

    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.getRoom.mockResolvedValueOnce(null);
    await expect(updateRoom(7, 5, { version: 2, roomNumber: 'A-102' } as never, context)).rejects.toMatchObject({
      code: 'ROOM_NOT_FOUND',
    });

    mocks.getRoomForUpdate.mockResolvedValueOnce(null);
    await expect(deleteRoom(7, 5, context)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
    mocks.getRoomForUpdate.mockResolvedValueOnce(makeRoom({ currentPeople: 1 }));
    await expect(deleteRoom(7, 5, context)).rejects.toMatchObject({ code: 'ROOM_DELETE_BLOCKED' });
    mocks.getRoomForUpdate.mockResolvedValueOnce(makeRoom({ status: 'maintenance' }));
    await expect(deleteRoom(7, 5, context)).rejects.toMatchObject({ code: 'ROOM_DELETE_BLOCKED' });
    mocks.contractCount.mockResolvedValueOnce(1);
    await expect(deleteRoom(7, 5, context)).rejects.toMatchObject({ code: 'ROOM_DELETE_BLOCKED' });
    mocks.depositCount.mockResolvedValueOnce(1);
    await expect(deleteRoom(7, 5, context)).rejects.toMatchObject({ code: 'ROOM_DELETE_BLOCKED' });
  });

  it('maps missing houses and duplicate room numbers, then handles room image lifecycle branches', async () => {
    mocks.getHouse.mockResolvedValueOnce(null);
    await expect(createRoom(7, 3, { roomNumber: 'A-101' } as never, context)).rejects.toMatchObject({
      code: 'HOUSE_NOT_FOUND',
    });

    mocks.roomCreate.mockRejectedValueOnce(uniqueError({ roomNumber: 'A-101' }));
    await expect(createRoom(7, 3, { roomNumber: 'A-101' } as never, context)).rejects.toMatchObject({
      code: 'ROOM_NUMBER_TAKEN',
    });

    mocks.getRoom.mockResolvedValueOnce(null);
    await expect(addRoomImage(7, 5, { mediaId: 31, isPrimary: false, sortOrder: 0 })).rejects.toMatchObject({
      code: 'ROOM_NOT_FOUND',
    });

    mocks.roomImageFindOne.mockResolvedValueOnce({ id: 1 });
    await expect(addRoomImage(7, 5, { mediaId: 31, isPrimary: false, sortOrder: 0 })).rejects.toMatchObject({
      code: 'DUPLICATE_RESOURCE',
    });

    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.listRoomImages.mockResolvedValueOnce([]);
    await addRoomImage(7, 5, { mediaId: 31, isPrimary: true, sortOrder: 0 });
    expect(mocks.clearRoomPrimaryImage).toHaveBeenCalledWith(5, tx);
    expect(mocks.insertRoomImage).toHaveBeenCalledWith(
      { roomId: 5, mediaId: 31, isPrimary: true, sortOrder: 0 },
      tx,
    );

    await expect(setRoomPrimaryImage(5, 99)).rejects.toMatchObject({ code: 'IMAGE_NOT_FOUND' });
    const nextPrimary = model({ id: 40, mediaId: 31, isPrimary: false });
    mocks.findRoomImage.mockResolvedValueOnce(nextPrimary);
    await setRoomPrimaryImage(5, 40);
    expect(mocks.clearRoomPrimaryImage).toHaveBeenLastCalledWith(5, tx);
    expect(nextPrimary.update).toHaveBeenCalledWith({ isPrimary: true }, { transaction: tx });

    await expect(removeRoomImage(5, 99)).rejects.toMatchObject({ code: 'IMAGE_NOT_FOUND' });
    const primary = model({ id: 41, mediaId: 32, isPrimary: true });
    const promoted = model({ id: 42, mediaId: 33, isPrimary: false });
    mocks.findRoomImage.mockResolvedValueOnce(primary);
    mocks.roomImageFindOne.mockResolvedValueOnce(promoted);
    await removeRoomImage(5, 41);
    expect(promoted.update).toHaveBeenCalledWith({ isPrimary: true }, { transaction: tx });

    const nonPrimary = model({ id: 43, mediaId: 34, isPrimary: false });
    mocks.findRoomImage.mockResolvedValueOnce(nonPrimary);
    await removeRoomImage(5, 43);
    expect(mocks.roomImageFindOne).toHaveBeenCalledTimes(3);
  });

  it('deletes a room and its media, and checks amenity, detail and asset not-found branches', async () => {
    mocks.roomImageFindAll.mockResolvedValueOnce([{ mediaId: 21 }, { mediaId: 21 }, { mediaId: 22 }]);
    await deleteRoom(7, 5, context);
    expect(mocks.roomImageDestroy).toHaveBeenCalledWith({ where: { roomId: 5 }, transaction: tx });
    expect(mocks.roomAmenityDestroy).toHaveBeenCalledWith({ where: { roomId: 5 }, transaction: tx });
    expect(mocks.roomAssetDestroy).toHaveBeenCalledWith({ where: { roomId: 5 }, transaction: tx });
    expect(mocks.roomServiceDestroy).toHaveBeenCalledWith({ where: { roomId: 5 }, transaction: tx });
    expect(mocks.queueMediaDeletion).toHaveBeenCalledWith(21);
    expect(mocks.queueMediaDeletion).toHaveBeenCalledWith(22);

    mocks.getRoom.mockResolvedValueOnce(null);
    await expect(getRoomDetail(5)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.listRoomImages.mockResolvedValueOnce([{ id: 1, mediaId: 99, isPrimary: false, sortOrder: 1 }]);
    mocks.resolveMediaUrls.mockResolvedValueOnce(new Map([[99, 'https://media.test/99.jpg']]));
    await expect(getRoomDetail(5)).resolves.toMatchObject({
      images: [{ id: 1, mediaId: 99, url: 'https://media.test/99.jpg' }],
    });

    mocks.getRoom.mockResolvedValueOnce(null);
    await expect(replaceRoomAmenities(5, [])).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });
    mocks.findAmenitiesByIds.mockResolvedValueOnce([]);
    await expect(replaceRoomAmenities(5, [1])).rejects.toMatchObject({ code: 'AMENITY_NOT_FOUND' });
    mocks.findAmenitiesByIds.mockResolvedValueOnce([{ id: 1 }]);
    mocks.listRoomAmenities.mockResolvedValueOnce([{ id: 1 }]);
    await expect(replaceRoomAmenities(5, [1, 1])).resolves.toEqual([{ id: 1 }]);
    expect(mocks.replaceRoomAmenities).toHaveBeenCalledWith(5, [1], tx);
  });
});

describe('property service pricing and room-service rules', () => {
  it('rejects a future initial price and maps service creation unique-key failures', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await expect(createHouseService(7, 3, {
      name: 'Water', unit: 'm3', price: '100', effectiveFrom: tomorrow,
    } as never, context)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    mocks.getHouse.mockResolvedValueOnce(null);
    await expect(createHouseService(7, 3, { name: 'Water', unit: 'm3', price: '100' } as never, context)).rejects.toMatchObject({
      code: 'HOUSE_NOT_FOUND',
    });

    mocks.serviceCreate.mockRejectedValueOnce(uniqueError({ price_history: 'duplicate' }));
    await expect(createHouseService(7, 3, { name: 'Water', unit: 'm3', price: '100' } as never, context)).rejects.toMatchObject({
      code: 'SERVICE_PRICE_DATE_TAKEN',
    });

    mocks.serviceCreate.mockRejectedValueOnce(uniqueError({ name: 'Water' }));
    await expect(createHouseService(7, 3, { name: 'Water', unit: 'm3', price: '100' } as never, context)).rejects.toMatchObject({
      code: 'SERVICE_NAME_TAKEN',
    });
  });

  it('updates services with and without a changed price and handles missing/older effective history', async () => {
    mocks.getService.mockResolvedValueOnce(null);
    await expect(updateHouseService(7, 9, { name: 'New name' } as never, context)).rejects.toMatchObject({
      code: 'SERVICE_NOT_FOUND',
    });

    const service = makeService();
    mocks.getService.mockResolvedValueOnce(service);
    await updateHouseService(7, 9, { name: 'Renamed' } as never, context);
    expect(mocks.priceHistoryCreate).not.toHaveBeenCalled();
    expect(service.update).toHaveBeenCalledWith({ name: 'Renamed' }, { transaction: tx });

    const oldDate = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const olderPriceService = makeService();
    mocks.getService.mockResolvedValueOnce(olderPriceService);
    mocks.priceHistoryFindOne.mockResolvedValueOnce({ effectiveFrom: new Date().toISOString().slice(0, 10) });
    await updateHouseService(7, 9, { price: '125.00', effectiveFrom: oldDate } as never, context);
    expect(olderPriceService.update).toHaveBeenCalledWith({}, { transaction: tx });

    const futureDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const futurePriceService = makeService();
    mocks.getService.mockResolvedValueOnce(futurePriceService);
    mocks.priceHistoryFindOne.mockResolvedValueOnce({ effectiveFrom: new Date().toISOString().slice(0, 10) });
    await updateHouseService(7, 9, { price: '150.00', effectiveFrom: futureDate } as never, context);
    expect(futurePriceService.update).toHaveBeenCalledWith({}, { transaction: tx });

    const latestPriceService = makeService();
    mocks.getService.mockResolvedValueOnce(latestPriceService);
    mocks.priceHistoryFindOne.mockResolvedValueOnce(null);
    await updateHouseService(7, 9, { price: '175.00' } as never, context);
    expect(latestPriceService.update).toHaveBeenCalledWith({ price: '175.00' }, { transaction: tx });
  });

  it('deactivates only active services and checks missing history/service lookups', async () => {
    mocks.getService.mockResolvedValueOnce(null);
    await expect(deactivateHouseService(7, 9, context)).rejects.toMatchObject({ code: 'SERVICE_NOT_FOUND' });
    mocks.getService.mockResolvedValueOnce(makeService({ isActive: false }));
    await deactivateHouseService(7, 9, context);
    expect(mocks.recordActivity).not.toHaveBeenCalled();

    mocks.getService.mockResolvedValueOnce(makeService());
    await deactivateHouseService(7, 9, context);
    expect(mocks.recordActivity).toHaveBeenCalledWith(expect.objectContaining({ actionType: 'service.deactivate' }), {
      transaction: tx,
    });

    mocks.getService.mockResolvedValueOnce(null);
    await expect(addServicePrice(7, 9, { price: '10', effectiveFrom: '2026-01-01' } as never, context)).rejects.toMatchObject({
      code: 'SERVICE_NOT_FOUND',
    });
  });

  it('keeps the current service price when a newly added historical price is older than the latest entry', async () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const service = makeService();
    mocks.getService.mockResolvedValueOnce(service);
    mocks.priceHistoryFindOne.mockResolvedValueOnce({ effectiveFrom: new Date().toISOString().slice(0, 10) });
    await addServicePrice(7, 9, { price: '80.00', effectiveFrom: yesterday } as never, context);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('validates room-service assignment and update quantities, including existing assignment upsert', async () => {
    mocks.getRoom.mockResolvedValueOnce(null);
    await expect(assignRoomService(5, { serviceId: 9, quantity: '1' })).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });

    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.getService.mockResolvedValueOnce(null);
    await expect(assignRoomService(5, { serviceId: 9, quantity: '1' })).rejects.toMatchObject({ code: 'SERVICE_NOT_FOUND' });

    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.getService.mockResolvedValueOnce(makeService({ isActive: false }));
    await expect(assignRoomService(5, { serviceId: 9, quantity: '1' })).rejects.toMatchObject({ code: 'SERVICE_NOT_FOUND' });

    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.getService.mockResolvedValueOnce(makeService({ houseId: 4 }));
    await expect(assignRoomService(5, { serviceId: 9, quantity: '1' })).rejects.toMatchObject({ code: 'SERVICE_NOT_FOUND' });

    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.getService.mockResolvedValueOnce(makeService());
    await expect(assignRoomService(5, { serviceId: 9, quantity: 'not-a-number' })).rejects.toMatchObject({
      code: 'ROOM_SERVICE_QUANTITY_INVALID',
    });

    const existing = model({ id: 15, quantity: '1', customPrice: null });
    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.getService.mockResolvedValueOnce(makeService());
    mocks.getRoomService.mockResolvedValueOnce(existing);
    await assignRoomService(5, { serviceId: 9, quantity: '2', customPrice: '50.00' });
    expect(existing.update).toHaveBeenCalledWith({ quantity: '2', customPrice: '50.00' }, { transaction: tx });

    mocks.getRoomService.mockResolvedValueOnce(null);
    mocks.saveRoomService.mockResolvedValueOnce({ id: 20 });
    mocks.getRoom.mockResolvedValueOnce(makeRoom());
    mocks.getService.mockResolvedValueOnce(makeService());
    await assignRoomService(5, { serviceId: 9, quantity: '1' });
    expect(mocks.saveRoomService).toHaveBeenCalledWith(
      { roomId: 5, serviceId: 9, houseId: 3, quantity: '1', customPrice: null },
      tx,
    );
  });

  it('handles missing room-service records and unmatched related service hydration', async () => {
    mocks.getRoom.mockResolvedValueOnce(null);
    await expect(listRoomServices(5)).rejects.toMatchObject({ code: 'ROOM_NOT_FOUND' });

    mocks.listRoomServices.mockResolvedValueOnce([{ roomId: 5, serviceId: 9 }]);
    mocks.getServicesByIds.mockResolvedValueOnce([]);
    await expect(listRoomServices(5)).resolves.toEqual([{ roomId: 5, serviceId: 9, service: null }]);

    mocks.getRoomService.mockResolvedValueOnce(null);
    await expect(updateAssignedRoomService(5, 9, {})).rejects.toMatchObject({ code: 'SERVICE_NOT_FOUND' });

    const assignment = model({ id: 1, quantity: '1', customPrice: null });
    mocks.getRoomService.mockResolvedValueOnce(assignment);
    await expect(updateAssignedRoomService(5, 9, { quantity: '0' })).rejects.toMatchObject({
      code: 'ROOM_SERVICE_QUANTITY_INVALID',
    });
    mocks.getRoomService.mockResolvedValueOnce(assignment);
    await expect(updateAssignedRoomService(5, 9, { quantity: 'invalid' })).rejects.toMatchObject({
      code: 'ROOM_SERVICE_QUANTITY_INVALID',
    });
    mocks.getRoomService.mockResolvedValueOnce(assignment);
    await updateAssignedRoomService(5, 9, { customPrice: null });
    expect(assignment.update).toHaveBeenCalledWith({ customPrice: null }, { transaction: tx });

    mocks.getRoomService.mockResolvedValueOnce(null);
    await expect(removeAssignedRoomService(5, 9)).rejects.toMatchObject({ code: 'SERVICE_NOT_FOUND' });
    mocks.getRoomService.mockResolvedValueOnce(assignment);
    await removeAssignedRoomService(5, 9);
    expect(mocks.deleteRoomService).toHaveBeenCalledWith(5, 9, tx);
  });
});
