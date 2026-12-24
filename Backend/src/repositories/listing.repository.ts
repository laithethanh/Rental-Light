import { Op, QueryTypes, literal, type Transaction, type WhereOptions } from 'sequelize';
import { sequelize } from '../config/database';
import {
  Amenity,
  House,
  Listing,
  ListingAmenity,
  ListingBoostPrice,
  ListingFavorite,
  ListingImage,
  ListingOrder,
  ListingPackage,
  PaymentWebhookEvent,
  Room,
  RoomAmenity,
  User,
} from '../models';
import type {
  AmenityAttributes,
  ListingAmenityAttributes,
  ListingAttributes,
  ListingBoostPriceAttributes,
  ListingBoostPriceCreationAttributes,
  ListingCategory,
  ListingCreationAttributes,
  ListingFavoriteAttributes,
  ListingImageAttributes,
  ListingOrderAttributes,
  ListingOrderCreationAttributes,
  ListingPackageAttributes,
  ListingPackageCreationAttributes,
  ListingStatus,
  ListingTier,
  PaymentWebhookEventAttributes,
  PaymentWebhookEventCreationAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import type {
  ListAdminListingsQuery,
  ListAdminOrdersQuery,
  ListMyListingsQuery,
  PublicListingSearchQuery,
  UpdateBoostPriceInput,
  UpdateListingPackageInput,
} from '../validators/listing.validator';
import { roomPublicPredicate } from './public.repository';

export interface PageResult<T> {
  rows: T[];
  total: number;
}

export type ListingInstance = ModelInstance<ListingAttributes, ListingCreationAttributes>;
export type ListingPackageInstance = ModelInstance<
  ListingPackageAttributes,
  ListingPackageCreationAttributes
>;
export type ListingOrderInstance = ModelInstance<
  ListingOrderAttributes,
  ListingOrderCreationAttributes
>;
export type ListingBoostPriceInstance = ModelInstance<
  ListingBoostPriceAttributes,
  ListingBoostPriceCreationAttributes
>;
export type PaymentWebhookEventInstance = ModelInstance<
  PaymentWebhookEventAttributes,
  PaymentWebhookEventCreationAttributes
>;

export const getListing = async (
  listingId: number,
  transaction?: Transaction,
): Promise<ListingInstance | null> =>
  (await Listing.findByPk(
    listingId,
    transaction === undefined ? {} : { transaction },
  )) as unknown as ListingInstance | null;

export const getListingForUpdate = async (
  listingId: number,
  transaction: Transaction,
): Promise<ListingInstance | null> =>
  (await Listing.findByPk(listingId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as ListingInstance | null;

export const insertListing = async (
  input: ListingCreationAttributes,
  transaction?: Transaction,
): Promise<ListingInstance> =>
  (await Listing.create(
    input,
    transaction === undefined ? {} : { transaction },
  )) as unknown as ListingInstance;

export const saveListing = async (
  listingId: number,
  input: Partial<Omit<ListingAttributes, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  transaction?: Transaction,
): Promise<number> => {
  const [affected] = await Listing.update(input, {
    where: { id: listingId },
    ...(transaction === undefined ? {} : { transaction }),
  });
  return affected;
};

export const updateListingStatusIf = async (
  listingId: number,
  fromStatuses: ListingStatus[],
  toStatus: ListingStatus,
  extra: Partial<
    Pick<
      ListingAttributes,
      | 'tier'
      | 'packageId'
      | 'publishedAt'
      | 'expiresAt'
      | 'boostUntil'
      | 'rejectReason'
      | 'hiddenByAdmin'
      | 'hiddenReason'
      | 'reviewedBy'
      | 'reviewedAt'
    >
  >,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await Listing.update(
    { status: toStatus, ...extra },
    {
      where: { id: listingId, status: { [Op.in]: fromStatuses } },
      transaction,
    },
  );
  return affected;
};

export const softDeleteListing = async (
  listingId: number,
  transaction?: Transaction,
): Promise<number> =>
  Listing.destroy({
    where: { id: listingId },
    ...(transaction === undefined ? {} : { transaction }),
  });

export const listMyListings = async (
  userId: number,
  query: ListMyListingsQuery,
): Promise<PageResult<ListingInstance>> => {
  const result = await Listing.findAndCountAll({
    where: {
      userId,
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.category === undefined ? {} : { category: query.category }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : {
            [Op.or]: [
              { title: { [Op.like]: `%${query.search}%` } },
              { address: { [Op.like]: `%${query.search}%` } },
            ],
          }),
    },
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows as unknown as ListingInstance[], total: result.count };
};

export const listAdminListings = async (
  query: ListAdminListingsQuery,
): Promise<PageResult<ListingInstance>> => {
  const result = await Listing.findAndCountAll({
    where: {
      ...(query.userId === undefined ? {} : { userId: query.userId }),
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.category === undefined ? {} : { category: query.category }),
      ...(query.search === undefined || query.search === ''
        ? {}
        : {
            [Op.or]: [
              { title: { [Op.like]: `%${query.search}%` } },
              { address: { [Op.like]: `%${query.search}%` } },
            ],
          }),
    },
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { rows: result.rows as unknown as ListingInstance[], total: result.count };
};

export const listListingImages = async (listingId: number): Promise<ListingImageAttributes[]> =>
  (await ListingImage.findAll({
    where: { listingId },
    order: [['isPrimary', 'DESC'], ['sortOrder', 'ASC'], ['id', 'ASC']],
  })) as unknown as ListingImageAttributes[];

export const replaceListingImages = async (
  listingId: number,
  mediaIds: number[],
  primaryMediaId: number | null,
  transaction: Transaction,
): Promise<void> => {
  await ListingImage.destroy({ where: { listingId }, transaction });

  if (mediaIds.length === 0) {
    return;
  }

  await ListingImage.bulkCreate(
    mediaIds.map((mediaId, index) => ({
      listingId,
      mediaId,
      isPrimary: primaryMediaId !== null ? mediaId === primaryMediaId : index === 0,
      sortOrder: index,
    })),
    { transaction },
  );
};

export const listListingAmenities = async (
  listingId: number,
  transaction?: Transaction,
): Promise<AmenityAttributes[]> => {
  const assignments = (await ListingAmenity.findAll({
    where: { listingId },
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as ListingAmenityAttributes[];

  if (assignments.length === 0) return [];

  const amenityIds = assignments.map((assignment) => assignment.amenityId);
  return (await Amenity.findAll({
    where: { id: { [Op.in]: amenityIds } },
    order: [['name', 'ASC'], ['id', 'ASC']],
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as AmenityAttributes[];
};

export const replaceListingAmenities = async (
  listingId: number,
  amenityIds: number[],
  transaction: Transaction,
): Promise<void> => {
  await ListingAmenity.destroy({ where: { listingId }, transaction });
  if (amenityIds.length > 0) {
    await ListingAmenity.bulkCreate(
      amenityIds.map((amenityId) => ({ listingId, amenityId })),
      { transaction },
    );
  }
};

export const findAmenitiesByIds = (ids: number[], transaction?: Transaction) =>
  Amenity.findAll({
    where: { id: { [Op.in]: ids } },
    ...(transaction === undefined ? {} : { transaction }),
  });

export const listRoomAmenityIds = async (
  roomId: number,
  transaction?: Transaction,
): Promise<number[]> => {
  const rows = (await RoomAmenity.findAll({
    where: { roomId },
    attributes: ['amenityId'],
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as Array<{ amenityId: number }>;

  return rows.map((row) => Number(row.amenityId));
};

export const findListingFavorite = (userId: number, listingId: number) =>
  ListingFavorite.findOne({ where: { userId, listingId } });

export const insertListingFavorite = (userId: number, listingId: number) =>
  ListingFavorite.create({ userId, listingId });

export const deleteListingFavorite = (userId: number, listingId: number) =>
  ListingFavorite.destroy({ where: { userId, listingId } });

export const listFavoriteListingIds = async (
  userId: number,
  listingIds: number[],
): Promise<Set<number>> => {
  if (listingIds.length === 0) return new Set();
  const rows = (await ListingFavorite.findAll({
    where: { userId, listingId: { [Op.in]: listingIds } },
  })) as unknown as ListingFavoriteAttributes[];
  return new Set(rows.map((row) => row.listingId));
};

export const listActivePackages = async (
  category?: ListingCategory,
): Promise<ListingPackageAttributes[]> =>
  (await ListingPackage.findAll({
    where: {
      isActive: true,
      ...(category === undefined
        ? {}
        : { [Op.or]: [{ category: null }, { category }] }),
    },
    order: [
      ['tier', 'ASC'],
      ['sortOrder', 'ASC'],
      ['id', 'ASC'],
    ],
  })) as unknown as ListingPackageAttributes[];

export const listAllPackages = async (): Promise<ListingPackageAttributes[]> =>
  (await ListingPackage.findAll({
    order: [
      ['sortOrder', 'ASC'],
      ['id', 'ASC'],
    ],
  })) as unknown as ListingPackageAttributes[];

export const getPackage = async (
  packageId: number,
  transaction?: Transaction,
): Promise<ListingPackageInstance | null> =>
  (await ListingPackage.findByPk(
    packageId,
    transaction === undefined ? {} : { transaction },
  )) as unknown as ListingPackageInstance | null;

export const getPackageForUpdate = async (
  packageId: number,
  transaction: Transaction,
): Promise<ListingPackageInstance | null> =>
  (await ListingPackage.findByPk(packageId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as ListingPackageInstance | null;

export const insertPackage = (input: {
  code: string;
  name: string;
  tier: ListingTier;
  category: ListingCategory | null;
  durationDays: number;
  price: string;
  isActive: boolean;
  sortOrder: number;
}) => ListingPackage.create(input);

export const savePackage = async (
  packageId: number,
  input: UpdateListingPackageInput,
  transaction?: Transaction,
): Promise<number> => {
  const [affected] = await ListingPackage.update(input, {
    where: { id: packageId },
    ...(transaction === undefined ? {} : { transaction }),
  });
  return affected;
};

export const getOrderByIdempotencyKey = async (
  idempotencyKey: string,
  transaction?: Transaction,
): Promise<ListingOrderInstance | null> =>
  (await ListingOrder.findOne({
    where: { idempotencyKey },
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as ListingOrderInstance | null;

export const getOrderByCode = async (
  orderCode: string,
  transaction?: Transaction,
): Promise<ListingOrderInstance | null> =>
  (await ListingOrder.findOne({
    where: { orderCode },
    ...(transaction === undefined ? {} : { transaction }),
  })) as unknown as ListingOrderInstance | null;

export const getOrderByCodeForUpdate = async (
  orderCode: string,
  transaction: Transaction,
): Promise<ListingOrderInstance | null> =>
  (await ListingOrder.findOne({
    where: { orderCode },
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as ListingOrderInstance | null;

export const getPendingOrderByListing = async (
  listingId: number,
  orderType: ListingOrderAttributes['orderType'],
  transaction?: Transaction,
  lock = false,
): Promise<ListingOrderInstance | null> =>
  (await ListingOrder.findOne({
    where: { listingId, orderType, status: 'pending' },
    order: [['id', 'DESC']],
    ...(transaction === undefined ? {} : { transaction }),
    ...(lock && transaction !== undefined ? { lock: transaction.LOCK.UPDATE } : {}),
  })) as unknown as ListingOrderInstance | null;

export const cancelOtherPendingOrders = async (
  listingId: number,
  orderType: ListingOrderAttributes['orderType'],
  exceptOrderId: number,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await ListingOrder.update(
    { status: 'canceled' },
    {
      where: {
        listingId,
        orderType,
        status: 'pending',
        id: { [Op.ne]: exceptOrderId },
      },
      transaction,
    },
  );
  return affected;
};

export const hasNewerSuccessfulOrder = async (
  listingId: number,
  orderType: ListingOrderAttributes['orderType'],
  orderId: number,
  transaction: Transaction,
): Promise<boolean> => {
  const count = await ListingOrder.count({
    where: {
      listingId,
      id: { [Op.gt]: orderId },
      status: 'success',
      orderType:
        orderType === 'boost'
          ? 'boost'
          : { [Op.in]: ['new', 'renew'] },
    },
    transaction,
  });
  return count > 0;
};

export const insertOrder = async (
  input: ListingOrderCreationAttributes,
  transaction?: Transaction,
): Promise<ListingOrderInstance> =>
  (await ListingOrder.create(
    input,
    transaction === undefined ? {} : { transaction },
  )) as unknown as ListingOrderInstance;

export const listOrdersByListing = async (listingId: number) =>
  ListingOrder.findAll({
    where: { listingId },
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: 20,
  });

export const markOrderSuccess = async (
  orderId: number,
  gatewayTxnId: string,
  transaction: Transaction,
): Promise<number> => {
  const [affected] = await ListingOrder.update(
    { status: 'success', gatewayTxnId, paidAt: new Date() },
    { where: { id: orderId, status: 'pending' }, transaction },
  );
  return affected;
};

export const findWebhookEvent = async (
  provider: 'vnpay',
  eventId: string,
): Promise<PaymentWebhookEventInstance | null> =>
  (await PaymentWebhookEvent.findOne({
    where: { provider, eventId },
  })) as unknown as PaymentWebhookEventInstance | null;

export const insertWebhookEvent = async (
  input: PaymentWebhookEventCreationAttributes,
  transaction?: Transaction,
) =>
  PaymentWebhookEvent.create(
    input,
    transaction === undefined ? {} : { transaction },
  );

export const markWebhookProcessed = async (id: number, error?: string): Promise<void> => {
  await PaymentWebhookEvent.update(
    error === undefined
      ? { status: 'processed', processedAt: new Date(), attempts: literal('attempts + 1') }
      : { status: 'failed', lastError: error, attempts: literal('attempts + 1') },
    { where: { id } },
  );
};

export const getHouseForListingSource = async (
  houseId: number,
  transaction?: Transaction,
) =>
  House.findByPk(houseId, transaction === undefined ? {} : { transaction });

export const getRoomForListingSource = async (
  roomId: number,
  transaction?: Transaction,
) =>
  Room.findByPk(roomId, transaction === undefined ? {} : { transaction });

export const countActiveListingsForUser = async (userId: number): Promise<number> =>
  Listing.count({
    where: {
      userId,
      status: { [Op.in]: ['pending_payment', 'pending_review', 'published'] },
    },
  });

export const expireListings = async (): Promise<number> => {
  const [affected] = await Listing.update(
    { status: 'expired' },
    {
      where: {
        status: 'published',
        expiresAt: { [Op.lt]: new Date() },
      },
    },
  );
  return affected;
};

export interface PublicListingRow {
  id: number;
  slug: string;
  title: string;
  category: ListingCategory;
  price: string;
  depositAmount: string | null;
  area: string | null;
  address: string;
  provinceName: string;
  districtName: string | null;
  wardName: string | null;
  tier: ListingTier;
  status: ListingStatus;
  publishedAt: Date | string | null;
  expiresAt: Date | string | null;
  isExpired: number | boolean;
  viewCount: number;
  primaryMediaId: number | null;
  contactName?: string;
  contactPhone?: string;
  description?: string;
  latitude?: string | null;
  longitude?: string | null;
  userId?: number;
  roomId?: number | null;
  houseId?: number | null;
  effectiveHouseId?: number | null;
  roomNumber?: string | null;
  roomFloor?: number | null;
  roomStatus?: string | null;
  roomMaxPeople?: number | null;
  roomCurrentPeople?: number | null;
  houseName?: string | null;
  houseSlug?: string | null;
  allowDirectPayment?: number | boolean | null;
}

export interface ListingSourceRoomRow {
  id: number;
  houseId: number;
  roomNumber: string;
  floor: number | null;
  priceRoom: string;
  depositAmount: string;
  area: string | null;
  maxPeople: number;
  currentPeople: number;
  status: string;
  propertyType: string;
}

export interface ListingSourceHouseRow {
  id: number;
  slug: string;
  name: string;
  address: string;
  provinceName: string;
  districtName: string | null;
  wardName: string | null;
  latitude: string | null;
  longitude: string | null;
  contactName: string | null;
  contactPhone: string | null;
}

export interface ListingSourceAmenityRow {
  roomId: number;
  id: number;
  name: string;
  icon: string | null;
}

const publicListingConditions = (
  query: PublicListingSearchQuery,
): { sql: string; replacements: Record<string, unknown> } => {
  const clauses: string[] = [
    "l.deletedAt IS NULL",
    "l.status IN ('published','expired')",
    "EXISTS (SELECT 1 FROM users u WHERE u.id = l.userId AND u.status = 'active' AND u.deletedAt IS NULL)",
    "((l.houseId IS NULL AND l.roomId IS NULL) OR EXISTS (SELECT 1 FROM houses h WHERE h.id = COALESCE(r.houseId, l.houseId) AND h.listingStatus = 'published' AND h.deletedAt IS NULL))",
  ];
  const replacements: Record<string, unknown> = {};

  if (query.q !== undefined && query.q !== '') {
    clauses.push("(l.title LIKE :q ESCAPE '!' OR l.address LIKE :q ESCAPE '!')");
    replacements.q = `%${query.q.replace(/[!%_]/g, '!$&')}%`;
  }
  if (query.category !== undefined) {
    clauses.push('l.category = :category');
    replacements.category = query.category;
  }
  if (query.tier !== undefined) {
    clauses.push('l.tier = :tier');
    replacements.tier = query.tier;
  }
  if (query.excludeExpired === true) {
    clauses.push("l.status <> 'expired'");
    clauses.push('(l.expiresAt IS NULL OR l.expiresAt >= NOW())');
  }
  if (query.provinceName !== undefined) {
    clauses.push('l.provinceName = :provinceName');
    replacements.provinceName = query.provinceName;
  }
  if (query.wardName !== undefined) {
    clauses.push('l.wardName = :wardName');
    replacements.wardName = query.wardName;
  }
  if (query.minPrice !== undefined) {
    clauses.push('COALESCE(r.priceRoom, l.price) >= :minPrice');
    replacements.minPrice = query.minPrice;
  }
  if (query.maxPrice !== undefined) {
    clauses.push('COALESCE(r.priceRoom, l.price) <= :maxPrice');
    replacements.maxPrice = query.maxPrice;
  }
  if (query.minArea !== undefined) {
    clauses.push('COALESCE(r.area, l.area) >= :minArea');
    replacements.minArea = query.minArea;
  }
  if (query.maxArea !== undefined) {
    clauses.push('COALESCE(r.area, l.area) <= :maxArea');
    replacements.maxArea = query.maxArea;
  }
  if (query.amenities !== undefined && query.amenities.length > 0) {
    const placeholders = query.amenities.map((amenityId, index) => {
      replacements[`laAmenity${index}`] = amenityId;
      return `:laAmenity${index}`;
    });
    clauses.push(
      `(SELECT COUNT(DISTINCT la.amenityId) FROM listing_amenities la WHERE la.listingId = l.id AND la.amenityId IN (${placeholders.join(', ')})) = ${query.amenities.length}`,
    );
  }

  return { sql: clauses.join(' AND '), replacements };
};

const listingExpiredExpr =
  "(l.status = 'expired' OR (l.expiresAt IS NOT NULL AND l.expiresAt < NOW()))";

const publicListingOrder = (sort: PublicListingSearchQuery['sort']): string => {
  const vipFirst = "(l.tier = 'vip') DESC";
  const expiryDesc =
    "(l.expiresAt IS NULL) ASC, l.expiresAt DESC, COALESCE(l.publishedAt, l.createdAt) DESC, l.id DESC";
  let by: string;
  if (sort === 'price_asc') {
    by = 'COALESCE(r.priceRoom, l.price) ASC, l.id DESC';
  } else if (sort === 'price_desc') {
    by = 'COALESCE(r.priceRoom, l.price) DESC, l.id DESC';
  } else {
    by = expiryDesc;
  }
  return `${listingExpiredExpr} ASC, ${vipFirst}, ${by}`;
};

export const searchPublicListings = async (
  query: PublicListingSearchQuery,
  includePartiallyRented: boolean,
): Promise<PageResult<PublicListingRow>> => {
  const { sql, replacements } = publicListingConditions(query);
  const offset = (query.page - 1) * query.limit;
  const fromListings = `FROM listings l LEFT JOIN rooms r ON r.id = l.roomId`;
  const availability = `(l.roomId IS NULL OR (${roomPublicPredicate('r', includePartiallyRented)}))`;

  const rows = await sequelize.query<PublicListingRow>(
    `SELECT l.id, l.slug, l.title, l.category,
            COALESCE(r.priceRoom, l.price) AS price,
            COALESCE(r.depositAmount, l.depositAmount) AS depositAmount,
            COALESCE(r.area, l.area) AS area,
            l.address, l.provinceName, l.districtName, l.wardName, l.tier, l.status,
            l.publishedAt, l.expiresAt, l.viewCount,
            (l.status = 'expired' OR (l.expiresAt IS NOT NULL AND l.expiresAt < NOW())) AS isExpired,
            (SELECT li.mediaId FROM listing_images li WHERE li.listingId = l.id
              ORDER BY li.isPrimary DESC, li.sortOrder ASC, li.id ASC LIMIT 1) AS primaryMediaId
       ${fromListings}
      WHERE ${sql} AND ${availability}
      ORDER BY ${publicListingOrder(query.sort)}
      LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit: query.limit, offset }, type: QueryTypes.SELECT },
  );

  const countRows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total ${fromListings} WHERE ${sql} AND ${availability}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(countRows[0]?.total ?? 0) };
};

export interface SimilarListingBase {
  id: number;
  category: ListingCategory;
  provinceName: string;
  districtName: string | null;
  wardName: string | null;
  price: string;
  area: string | null;
}

const similarListingWhere = (includePartiallyRented: boolean): string => `
  l.deletedAt IS NULL
  AND l.status = 'published'
  AND (l.expiresAt IS NULL OR l.expiresAt >= NOW())
  AND l.id <> :baseId
  AND l.provinceName = :baseProvince
  AND l.category = :baseCategory
  AND EXISTS (SELECT 1 FROM users u WHERE u.id = l.userId AND u.status = 'active' AND u.deletedAt IS NULL)
  AND ((l.houseId IS NULL AND l.roomId IS NULL) OR EXISTS (
    SELECT 1 FROM houses h
     WHERE h.id = COALESCE(r.houseId, l.houseId)
       AND h.listingStatus = 'published' AND h.deletedAt IS NULL
  ))
  AND (l.roomId IS NULL OR (${roomPublicPredicate('r', includePartiallyRented)}))
`;

const similarListingLocationRank = `
  (CASE
     WHEN :baseWard IS NOT NULL AND l.wardName = :baseWard THEN 3
     WHEN :baseDistrict IS NOT NULL AND l.districtName = :baseDistrict THEN 2
     ELSE 1
   END)
`;

const similarListingScore = `
  ROUND(30 * (1 - ABS(COALESCE(r.priceRoom, l.price) - CAST(:basePrice AS DECIMAL(15,2)))
      / GREATEST(COALESCE(r.priceRoom, l.price), CAST(:basePrice AS DECIMAL(15,2)), 1)))
  + (CASE
       WHEN :baseArea IS NULL OR COALESCE(r.area, l.area) IS NULL THEN 0
       ELSE ROUND(20 * (1 - ABS(COALESCE(r.area, l.area) - CAST(:baseArea AS DECIMAL(15,2)))
         / GREATEST(COALESCE(r.area, l.area), CAST(:baseArea AS DECIMAL(15,2)), 1)))
     END)
  + LEAST(20, 5 * (
       SELECT COUNT(*)
         FROM listing_amenities la2
        WHERE la2.listingId = l.id
          AND la2.amenityId IN (
            SELECT la3.amenityId FROM listing_amenities la3 WHERE la3.listingId = :baseId
          )
     ))
  + (CASE WHEN l.tier = 'vip' THEN 10 ELSE 0 END)
  + LEAST(10, ROUND(10 * (1 - LEAST(DATEDIFF(NOW(), COALESCE(l.publishedAt, l.createdAt)), 30) / 30)))
`;

export const findSimilarListings = async (
  base: SimilarListingBase,
  page: number,
  limit: number,
  includePartiallyRented: boolean,
): Promise<PageResult<PublicListingRow>> => {
  const offset = (page - 1) * limit;
  const where = similarListingWhere(includePartiallyRented);
  const replacements = {
    baseId: base.id,
    baseCategory: base.category,
    baseProvince: base.provinceName,
    baseDistrict: base.districtName,
    baseWard: base.wardName,
    basePrice: base.price,
    baseArea: base.area,
    limit,
    offset,
  };

  const rows = await sequelize.query<PublicListingRow>(
    `SELECT l.id, l.slug, l.title, l.category,
            COALESCE(r.priceRoom, l.price) AS price,
            COALESCE(r.depositAmount, l.depositAmount) AS depositAmount,
            COALESCE(r.area, l.area) AS area,
            l.address, l.provinceName, l.districtName, l.wardName, l.tier, l.status,
            l.publishedAt, l.expiresAt, l.viewCount,
            (l.status = 'expired' OR (l.expiresAt IS NOT NULL AND l.expiresAt < NOW())) AS isExpired,
            (SELECT li.mediaId FROM listing_images li WHERE li.listingId = l.id
              ORDER BY li.isPrimary DESC, li.sortOrder ASC, li.id ASC LIMIT 1) AS primaryMediaId,
            ${similarListingLocationRank} AS locationRank,
            ${similarListingScore} AS similarityScore
       FROM listings l
       LEFT JOIN rooms r ON r.id = l.roomId
      WHERE ${where}
      ORDER BY locationRank DESC, similarityScore DESC, l.publishedAt DESC, l.id DESC
      LIMIT :limit OFFSET :offset`,
    { replacements, type: QueryTypes.SELECT },
  );

  const countRows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total FROM listings l LEFT JOIN rooms r ON r.id = l.roomId WHERE ${where}`,
    { replacements, type: QueryTypes.SELECT },
  );

  return { rows, total: Number(countRows[0]?.total ?? 0) };
};

export const getPublicListingBySlug = async (
  slug: string,
  includePartiallyRented: boolean,
): Promise<PublicListingRow | null> => {
  const rows = await sequelize.query<PublicListingRow>(
    `SELECT l.id, l.userId, l.slug, l.title, l.category, l.description,
            l.roomId, l.houseId,
            COALESCE(r.houseId, l.houseId) AS effectiveHouseId,
            r.roomNumber, r.floor AS roomFloor, r.status AS roomStatus,
            r.maxPeople AS roomMaxPeople, r.currentPeople AS roomCurrentPeople,
            h.name AS houseName, h.slug AS houseSlug, h.allowDirectPayment,
            COALESCE(r.priceRoom, l.price) AS price,
            COALESCE(r.depositAmount, l.depositAmount) AS depositAmount,
            COALESCE(r.area, l.area) AS area,
            l.address, l.provinceName, l.districtName, l.wardName,
            l.latitude, l.longitude, l.contactName, l.contactPhone, l.tier, l.status,
            l.publishedAt, l.expiresAt, l.viewCount,
            (l.status = 'expired' OR (l.expiresAt IS NOT NULL AND l.expiresAt < NOW())) AS isExpired,
            (SELECT li.mediaId FROM listing_images li WHERE li.listingId = l.id
              ORDER BY li.isPrimary DESC, li.sortOrder ASC, li.id ASC LIMIT 1) AS primaryMediaId
       FROM listings l
       LEFT JOIN rooms r ON r.id = l.roomId
       LEFT JOIN houses h ON h.id = COALESCE(r.houseId, l.houseId)
      WHERE l.slug = :slug AND l.deletedAt IS NULL
        AND l.status IN ('published','expired')
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = l.userId AND u.status = 'active' AND u.deletedAt IS NULL)
        AND ((l.houseId IS NULL AND l.roomId IS NULL) OR (h.listingStatus = 'published' AND h.deletedAt IS NULL))
        AND (l.roomId IS NULL OR (${roomPublicPredicate('r', includePartiallyRented)}))
      LIMIT 1`,
    { replacements: { slug }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
};

const publicListingSelect = `SELECT l.id, l.slug, l.title, l.category,
            COALESCE(r.priceRoom, l.price) AS price,
            COALESCE(r.depositAmount, l.depositAmount) AS depositAmount,
            COALESCE(r.area, l.area) AS area,
            l.address, l.provinceName, l.districtName, l.wardName, l.tier, l.status,
            l.publishedAt, l.expiresAt, l.viewCount,
            (l.status = 'expired' OR (l.expiresAt IS NOT NULL AND l.expiresAt < NOW())) AS isExpired,
            (SELECT li.mediaId FROM listing_images li WHERE li.listingId = l.id
              ORDER BY li.isPrimary DESC, li.sortOrder ASC, li.id ASC LIMIT 1) AS primaryMediaId
       FROM listings l LEFT JOIN rooms r ON r.id = l.roomId`;

export const listFavoriteListings = async (
  userId: number,
  includePartiallyRented = false,
): Promise<PublicListingRow[]> =>
  sequelize.query<PublicListingRow>(
    `${publicListingSelect}
       JOIN listing_favorites lf ON lf.listingId = l.id
      WHERE lf.userId = :userId AND l.deletedAt IS NULL
        AND l.status IN ('published','expired')
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = l.userId AND u.status = 'active' AND u.deletedAt IS NULL)
        AND ((l.houseId IS NULL AND l.roomId IS NULL) OR EXISTS (
          SELECT 1 FROM houses h
           WHERE h.id = COALESCE(r.houseId, l.houseId)
             AND h.listingStatus = 'published' AND h.deletedAt IS NULL
        ))
        AND (l.roomId IS NULL OR (${roomPublicPredicate('r', includePartiallyRented)}))
      ORDER BY lf.createdAt DESC, l.id DESC`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );

export const listMyListingSourceHouses = async (
  userId: number,
): Promise<ListingSourceHouseRow[]> =>
  sequelize.query<ListingSourceHouseRow>(
    `SELECT h.id, h.slug, h.name, h.address, h.provinceName, h.districtName, h.wardName,
            h.latitude, h.longitude,
            u.fullName AS contactName, u.phone AS contactPhone
       FROM houses h
       JOIN users u ON u.id = h.landlordId
      WHERE h.landlordId = :userId AND h.listingStatus = 'published' AND h.deletedAt IS NULL
      ORDER BY h.name ASC, h.id ASC`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );

export const listMyListingSourceRooms = async (
  userId: number,
): Promise<ListingSourceRoomRow[]> =>
  sequelize.query<ListingSourceRoomRow>(
    `SELECT r.id, r.houseId, r.roomNumber, r.floor, r.priceRoom, r.depositAmount, r.area,
            r.maxPeople, r.currentPeople, r.status, r.propertyType
       FROM rooms r
       JOIN houses h ON h.id = r.houseId
      WHERE h.landlordId = :userId AND h.listingStatus = 'published' AND h.deletedAt IS NULL
        AND r.deletedAt IS NULL
      ORDER BY r.houseId ASC, r.roomNumber ASC, r.id ASC`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );

export const listRoomAmenitiesForSource = async (
  roomIds: number[],
): Promise<ListingSourceAmenityRow[]> => {
  if (roomIds.length === 0) return [];

  return sequelize.query<ListingSourceAmenityRow>(
    `SELECT ra.roomId, a.id, a.name, a.icon
       FROM room_amenities ra
       JOIN amenities a ON a.id = ra.amenityId
      WHERE ra.roomId IN (:roomIds)
      ORDER BY a.name ASC, a.id ASC`,
    { replacements: { roomIds }, type: QueryTypes.SELECT },
  );
};

export const incrementListingView = async (listingId: number): Promise<void> => {
  await Listing.update({ viewCount: literal('viewCount + 1') }, { where: { id: listingId } });
};

export const getBoostPrice = async (
  packageId: number,
  transaction?: Transaction,
): Promise<ListingBoostPriceInstance | null> =>
  (await ListingBoostPrice.findByPk(
    packageId,
    transaction === undefined ? {} : { transaction },
  )) as unknown as ListingBoostPriceInstance | null;

export const listBoostPrices = async (): Promise<ListingBoostPriceAttributes[]> =>
  (await ListingBoostPrice.findAll({
    order: [['packageId', 'ASC']],
  })) as unknown as ListingBoostPriceAttributes[];

export const saveBoostPrice = async (
  packageId: number,
  input: UpdateBoostPriceInput,
  transaction?: Transaction,
): Promise<ListingBoostPriceInstance> => {
  const existing = await getBoostPrice(packageId, transaction);

  if (existing === null) {
    return (await ListingBoostPrice.create(
      {
        packageId,
        price: input.price,
        durationDays: input.durationDays ?? 7,
        isActive: input.isActive ?? true,
      },
      transaction === undefined ? {} : { transaction },
    )) as unknown as ListingBoostPriceInstance;
  }

  await existing.update(input, transaction === undefined ? {} : { transaction });
  return existing;
};

export const findSuccessfulOrderByListing = async (
  listingId: number,
): Promise<ListingOrderInstance | null> =>
  (await ListingOrder.findOne({
    where: { listingId, status: 'success' },
    order: [['id', 'DESC']],
  })) as unknown as ListingOrderInstance | null;

export const listAdminOrders = async (query: ListAdminOrdersQuery) => {
  const where: WhereOptions = {
    ...(query.status === undefined ? {} : { status: query.status }),
    ...(query.orderType === undefined ? {} : { orderType: query.orderType }),
    ...(query.listingId === undefined ? {} : { listingId: query.listingId }),
    ...(query.userId === undefined ? {} : { userId: query.userId }),
    ...(query.search === undefined || query.search === ''
      ? {}
      : {
          [Op.or]: [
            { orderCode: { [Op.like]: `%${query.search}%` } },
            { '$listing.title$': { [Op.like]: `%${query.search}%` } },
          ],
        }),
  };

  const result = await ListingOrder.findAndCountAll({
    where,
    include: [
      { model: Listing, as: 'listing', attributes: ['id', 'title', 'slug', 'status'] },
      { model: ListingPackage, as: 'package', attributes: ['id', 'code', 'name', 'tier'] },
      { model: User, as: 'buyer', attributes: ['id', 'fullName', 'phone', 'email'] },
    ],
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
    subQuery: false,
  });

  return { rows: result.rows as unknown as ListingOrderInstance[], total: result.count };
};

export const listPendingOrdersPastExpiry = async (
  limit = 50,
): Promise<ListingOrderInstance[]> =>
  (await ListingOrder.findAll({
    where: {
      status: 'pending',
      expiresAt: { [Op.lt]: new Date() },
    },
    order: [
      ['expiresAt', 'ASC'],
      ['id', 'ASC'],
    ],
    limit,
  })) as unknown as ListingOrderInstance[];

export const listRetryableWebhookEvents = async (
  limit = 50,
): Promise<PaymentWebhookEventInstance[]> =>
  (await PaymentWebhookEvent.findAll({
    where: {
      status: { [Op.in]: ['received', 'failed'] },
      attempts: { [Op.lt]: 5 },
      receivedAt: { [Op.gt]: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
    order: [
      ['receivedAt', 'ASC'],
      ['id', 'ASC'],
    ],
    limit,
  })) as unknown as PaymentWebhookEventInstance[];

export const markWebhookFailed = async (id: number, error: string): Promise<void> => {
  await PaymentWebhookEvent.update(
    { status: 'failed', lastError: error.slice(0, 500), attempts: literal('attempts + 1') },
    { where: { id } },
  );
};
