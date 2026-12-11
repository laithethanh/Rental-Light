import { Op, QueryTypes, literal, type Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  Amenity,
  House,
  HouseImage,
  Room,
  RoomAmenity,
  RoomAsset,
  RoomImage,
  RoomService,
  Service,
  ServicePriceHistory,
} from '../models';
import type {
  HouseAttributes,
  HouseCreationAttributes,
  HouseListingStatus,
  RoomAttributes,
  RoomCreationAttributes,
  ServiceAttributes,
  ServiceCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import { PERMISSION_CODES } from '../constants/rbac';
import type {
  CreateHouseInput,
  CreateRoomAssetInput,
  CreateRoomInput,
  CreateServiceInput,
  ListHousesQuery,
  ListRoomsQuery,
  ListServicesQuery,
  UpdateHouseInput,
  UpdateRoomAssetInput,
  UpdateRoomInput,
  UpdateServiceInput,
} from '../validators/property.validator';

export interface PageResult<T> {
  rows: T[];
  total: number;
}

export type HouseInstance = ModelInstance<HouseAttributes, HouseCreationAttributes>;
export type RoomInstance = ModelInstance<RoomAttributes, RoomCreationAttributes>;
export type ServiceInstance = ModelInstance<ServiceAttributes, ServiceCreationAttributes>;

export const listAccessibleHouseIds = async (userId: number): Promise<number[]> => {
  const rows = await sequelize.query<{ houseId: number }>(
    `SELECT DISTINCT ur.houseId
       FROM user_roles ur
       JOIN role_permissions rp ON rp.roleId = ur.roleId
       JOIN permissions p ON p.id = rp.permissionId AND p.code = :permissionCode AND p.isActive = TRUE
      WHERE ur.userId = :userId
        AND ur.scopeType = 'house'
        AND ur.houseId IS NOT NULL
        AND ur.revokedAt IS NULL
        AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())`,
    { replacements: { userId, permissionCode: PERMISSION_CODES.HOUSE_VIEW }, type: QueryTypes.SELECT },
  );

  return rows.map((row) => Number(row.houseId));
};

export const listHouses = async (
  landlordId: number,
  query: ListHousesQuery,
  accessibleHouseIds: number[] = [],
): Promise<PageResult<HouseInstance>> => {
  const ownershipCondition = accessibleHouseIds.length > 0
    ? { [Op.or]: [{ landlordId }, { id: { [Op.in]: accessibleHouseIds } }] }
    : { landlordId };

  const result = await House.findAndCountAll({
    where: {
      ...ownershipCondition,
      ...(query.listingStatus === undefined ? {} : { listingStatus: query.listingStatus }),
      ...(query.provinceName === undefined ? {} : { provinceName: query.provinceName }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : { [Op.or]: [{ name: { [Op.like]: `%${query.search}%` } }, { address: { [Op.like]: `%${query.search}%` } }] }),
    },
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows as unknown as HouseInstance[], total: result.count };
};

export const listPendingHouses = async (query: Pick<ListHousesQuery, 'page' | 'limit' | 'search' | 'provinceName'>) => {
  const result = await House.findAndCountAll({
    where: {
      listingStatus: 'pending_review',
      ...(query.provinceName === undefined ? {} : { provinceName: query.provinceName }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : { [Op.or]: [{ name: { [Op.like]: `%${query.search}%` } }, { address: { [Op.like]: `%${query.search}%` } }] }),
    },
    order: [['updatedAt', 'ASC'], ['id', 'ASC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows as unknown as HouseInstance[], total: result.count };
};

export const listAllHouses = async (query: ListHousesQuery) => {
  const result = await House.findAndCountAll({
    where: {
      ...(query.listingStatus === undefined ? {} : { listingStatus: query.listingStatus }),
      ...(query.provinceName === undefined ? {} : { provinceName: query.provinceName }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : { [Op.or]: [{ name: { [Op.like]: `%${query.search}%` } }, { address: { [Op.like]: `%${query.search}%` } }] }),
    },
    order: [
      [literal('COALESCE(reviewedAt, createdAt)'), 'DESC'],
      ['id', 'DESC'],
    ],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows as unknown as HouseInstance[], total: result.count };
};

export const getHouse = async (houseId: number, transaction?: Transaction): Promise<HouseInstance | null> =>
  (await House.findByPk(houseId, transaction === undefined ? {} : { transaction })) as unknown as HouseInstance | null;

export const getHouseForUpdate = async (
  houseId: number,
  transaction: Transaction,
): Promise<HouseInstance | null> =>
  (await House.findByPk(houseId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as HouseInstance | null;

export const updateHouseStatusIf = async (
  houseId: number,
  fromStatuses: HouseListingStatus[],
  toStatus: HouseListingStatus,
  extra: Partial<Pick<HouseAttributes, 'rejectReason' | 'reviewedBy' | 'reviewedAt' | 'hiddenByAdmin' | 'hiddenReason'>>,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await House.update(
    { listingStatus: toStatus, ...extra },
    {
      where: { id: houseId, listingStatus: { [Op.in]: fromStatuses } },
      transaction,
    },
  );
  return affected;
};

export const insertHouse = async (
  input: CreateHouseInput & { landlordId: number },
  transaction?: Transaction,
): Promise<HouseInstance> =>
  (await House.create(
    { ...input, listingStatus: 'draft' },
    transaction === undefined ? {} : { transaction },
  )) as unknown as HouseInstance;

export const saveHouse = async (
  houseId: number,
  input: UpdateHouseInput,
  transaction?: Transaction,
): Promise<void> => {
  await House.update(input, {
    where: { id: houseId },
    ...(transaction === undefined ? {} : { transaction }),
  });
};

export const softDeleteHouse = (houseId: number): Promise<number> =>
  House.destroy({ where: { id: houseId } });

export const listHouseImages = async (houseId: number) =>
  HouseImage.findAll({ where: { houseId }, order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']] });

export const findHouseImage = (houseId: number, imageId: number, transaction?: Transaction) =>
  HouseImage.findOne({ where: { id: imageId, houseId }, ...(transaction === undefined ? {} : { transaction }) });

export const insertHouseImage = (input: { houseId: number; mediaId: number; isPrimary: boolean; sortOrder: number }, transaction: Transaction) =>
  HouseImage.create(input, { transaction });

export const clearHousePrimaryImage = (houseId: number, transaction: Transaction) =>
  HouseImage.update({ isPrimary: false }, { where: { houseId }, transaction });

export const deleteHouseImage = (houseId: number, imageId: number, transaction?: Transaction) =>
  HouseImage.destroy({ where: { id: imageId, houseId }, ...(transaction === undefined ? {} : { transaction }) });

export const listRooms = async (
  houseId: number,
  query: ListRoomsQuery,
): Promise<PageResult<RoomInstance>> => {
  const result = await Room.findAndCountAll({
    where: {
      houseId,
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.isListed === undefined ? {} : { isListed: query.isListed }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : { roomNumber: { [Op.like]: `%${query.search}%` } }),
    },
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows as unknown as RoomInstance[], total: result.count };
};

export const getRoom = async (roomId: number, transaction?: Transaction): Promise<RoomInstance | null> =>
  (await Room.findByPk(roomId, transaction === undefined ? {} : { transaction })) as unknown as RoomInstance | null;

export const getRoomForUpdate = async (
  roomId: number,
  transaction: Transaction,
): Promise<RoomInstance | null> =>
  (await Room.findByPk(roomId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as RoomInstance | null;

export const insertRoom = async (input: CreateRoomInput & { houseId: number }, transaction?: Transaction): Promise<RoomInstance> =>
  (await Room.create(input, transaction === undefined ? {} : { transaction })) as unknown as RoomInstance;

export const updateRoomVersioned = async (
  roomId: number,
  version: number,
  input: Omit<UpdateRoomInput, 'version'>,
  transaction?: Transaction,
): Promise<number> => {
  const [affected] = await Room.update(
    { ...input, version: version + 1 },
    { where: { id: roomId, version }, ...(transaction === undefined ? {} : { transaction }) },
  );
  return affected;
};

export const updateRoomStatusIf = async (
  roomId: number,
  fromStatus: string,
  toStatus: string,
  version: number,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await Room.update(
    { status: toStatus as RoomAttributes['status'], version: version + 1 },
    { where: { id: roomId, status: fromStatus as RoomAttributes['status'], version }, transaction },
  );
  return affected;
};

export const softDeleteRoom = (roomId: number, transaction?: Transaction): Promise<number> =>
  Room.destroy({ where: { id: roomId }, ...(transaction === undefined ? {} : { transaction }) });

export const listRoomImages = (roomId: number) =>
  RoomImage.findAll({ where: { roomId }, order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']] });

export const findRoomImage = (roomId: number, imageId: number, transaction?: Transaction) =>
  RoomImage.findOne({ where: { id: imageId, roomId }, ...(transaction === undefined ? {} : { transaction }) });

export const insertRoomImage = (input: { roomId: number; mediaId: number; isPrimary: boolean; sortOrder: number }, transaction: Transaction) =>
  RoomImage.create(input, { transaction });

export const clearRoomPrimaryImage = (roomId: number, transaction: Transaction) =>
  RoomImage.update({ isPrimary: false }, { where: { roomId }, transaction });

export const deleteRoomImage = (roomId: number, imageId: number, transaction?: Transaction) =>
  RoomImage.destroy({ where: { id: imageId, roomId }, ...(transaction === undefined ? {} : { transaction }) });

export const listRoomAmenities = async (roomId: number) => {
  const assignments = await RoomAmenity.findAll({ where: { roomId } });
  const amenityIds = assignments.map((assignment) => assignment.get('amenityId') as number);
  if (amenityIds.length === 0) return [];
  return Amenity.findAll({
    where: { id: { [Op.in]: amenityIds } },
    order: [['name', 'ASC'], ['id', 'ASC']],
  });
};

export const listAmenities = async (query: { page: number; limit: number; search?: string }) => {
  const result = await Amenity.findAndCountAll({
    where: query.search === undefined || query.search === ''
      ? {}
      : { name: { [Op.like]: `%${query.search}%` } },
    order: [['name', 'ASC'], ['id', 'ASC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows, total: result.count };
};

export const findAmenitiesByIds = (ids: number[], transaction: Transaction) =>
  Amenity.findAll({ where: { id: { [Op.in]: ids } }, transaction });

export const replaceRoomAmenities = async (roomId: number, amenityIds: number[], transaction: Transaction) => {
  await RoomAmenity.destroy({ where: { roomId }, transaction });
  if (amenityIds.length > 0) {
    await RoomAmenity.bulkCreate(amenityIds.map((amenityId) => ({ roomId, amenityId })), { transaction });
  }
};

export const listRoomAssets = (roomId: number) =>
  RoomAsset.findAll({ where: { roomId }, order: [['createdAt', 'DESC'], ['id', 'DESC']] });

export const findRoomAsset = (roomId: number, assetId: number, transaction?: Transaction) =>
  RoomAsset.findOne({ where: { id: assetId, roomId }, ...(transaction === undefined ? {} : { transaction }) });

export const insertRoomAsset = (input: CreateRoomAssetInput & { roomId: number }, transaction?: Transaction) =>
  RoomAsset.create(input, transaction === undefined ? {} : { transaction });

export const updateRoomAsset = async (roomId: number, assetId: number, input: UpdateRoomAssetInput, transaction?: Transaction) =>
  RoomAsset.update(input, { where: { id: assetId, roomId }, ...(transaction === undefined ? {} : { transaction }) });

export const deleteRoomAsset = (roomId: number, assetId: number, transaction?: Transaction) =>
  RoomAsset.destroy({ where: { id: assetId, roomId }, ...(transaction === undefined ? {} : { transaction }) });

export const listServices = async (
  houseId: number,
  query: ListServicesQuery,
): Promise<PageResult<ServiceInstance>> => {
  const result = await Service.findAndCountAll({
    where: {
      houseId,
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : { name: { [Op.like]: `%${query.search}%` } }),
    },
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows as unknown as ServiceInstance[], total: result.count };
};

export const getService = async (serviceId: number, transaction?: Transaction): Promise<ServiceInstance | null> =>
  (await Service.findByPk(serviceId, transaction === undefined ? {} : { transaction })) as unknown as ServiceInstance | null;

export const insertService = (input: Omit<CreateServiceInput, 'effectiveFrom'> & { houseId: number }, transaction: Transaction) =>
  Service.create(input, { transaction });

export const updateService = async (serviceId: number, input: Partial<UpdateServiceInput>, transaction: Transaction) =>
  Service.update(input, { where: { id: serviceId }, transaction });

export const updateServiceActiveIf = async (serviceId: number, transaction: Transaction): Promise<number> => {
  const [affected] = await Service.update(
    { isActive: false },
    { where: { id: serviceId, isActive: true }, transaction },
  );
  return affected;
};

export const insertPriceHistory = (input: { serviceId: number; price: string; effectiveFrom: string; changedBy: number }, transaction: Transaction) =>
  ServicePriceHistory.create(input, { transaction });

/**
 * Source of truth for billing: the latest price whose `effectiveFrom` is on or
 * before `onDate`, falling back to the service's current price. Billing MUST use
 * this helper instead of reading `services.price` directly so future-dated
 * price changes take effect without a scheduler.
 */
export const findEffectiveServicePrice = async (
  serviceId: number,
  onDate: string,
  transaction?: Transaction,
): Promise<string | null> => {
  const history = (await ServicePriceHistory.findOne({
    where: { serviceId, effectiveFrom: { [Op.lte]: onDate } },
    order: [['effectiveFrom', 'DESC'], ['id', 'DESC']],
    attributes: ['price'],
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as { price: string } | null;

  if (history !== null) {
    return history.price;
  }

  const service = (await Service.findByPk(serviceId, {
    attributes: ['price'],
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as { price: string } | null;

  return service === null ? null : service.price;
};

export const listPriceHistory = (serviceId: number) =>
  ServicePriceHistory.findAll({ where: { serviceId }, order: [['effectiveFrom', 'DESC'], ['id', 'DESC']] });

export const listRoomServices = (roomId: number, transaction?: Transaction) =>
  RoomService.findAll({ where: { roomId }, order: [['serviceId', 'ASC']], ...(transaction === undefined ? {} : { transaction }) });

export const getServicesByIds = (serviceIds: number[], transaction?: Transaction) =>
  Service.findAll({
    where: { id: { [Op.in]: serviceIds } },
    ...(transaction === undefined ? {} : { transaction }),
  });

export const getRoomService = (roomId: number, serviceId: number, transaction?: Transaction) =>
  RoomService.findOne({ where: { roomId, serviceId }, ...(transaction === undefined ? {} : { transaction }) });

export const saveRoomService = (input: { roomId: number; serviceId: number; houseId: number; quantity: string; customPrice: string | null }, transaction: Transaction) =>
  RoomService.create(input, { transaction });

export const updateRoomService = async (roomId: number, serviceId: number, input: { quantity?: string; customPrice?: string | null }, transaction: Transaction) =>
  RoomService.update(input, { where: { roomId, serviceId }, transaction });

export const deleteRoomService = (roomId: number, serviceId: number, transaction?: Transaction) =>
  RoomService.destroy({ where: { roomId, serviceId }, ...(transaction === undefined ? {} : { transaction }) });

export const deleteRoomServicesExcept = (roomId: number, keepServiceIds: number[], transaction: Transaction) =>
  RoomService.destroy({
    where: {
      roomId,
      ...(keepServiceIds.length > 0 ? { serviceId: { [Op.notIn]: keepServiceIds } } : {}),
    },
    transaction,
  });

