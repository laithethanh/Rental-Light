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
): Promise<number> => {
  const [affected] = await ListingPackage.update(input, { where: { id: packageId } });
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
}

const publicListingConditions = (
  query: PublicListingSearchQuery,
): { sql: string; replacements: Record<string, unknown> } => {
  const clauses: string[] = [
    "l.deletedAt IS NULL",
    "l.status IN ('published','expired')",
    "EXISTS (SELECT 1 FROM users u WHERE u.id = l.userId AND u.status = 'active' AND u.deletedAt IS NULL)",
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

  return { sql: clauses.join(' AND '), replacements };
};

const publicListingOrder = (sort: PublicListingSearchQuery['sort']): string => {
  if (sort === 'price_asc') return 'COALESCE(r.priceRoom, l.price) ASC, l.id DESC';
  if (sort === 'price_desc') return 'COALESCE(r.priceRoom, l.price) DESC, l.id DESC';
  if (sort === 'vip') {
    return "(l.tier = 'vip') DESC, COALESCE(l.publishedAt, l.createdAt) DESC, l.id DESC";
  }
  return 'COALESCE(l.publishedAt, l.createdAt) DESC, l.id DESC';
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

export const getPublicListingBySlug = async (
  slug: string,
): Promise<PublicListingRow | null> => {
  const rows = await sequelize.query<PublicListingRow>(
    `SELECT l.id, l.userId, l.slug, l.title, l.category, l.description,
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
      WHERE l.slug = :slug AND l.deletedAt IS NULL
        AND l.status IN ('published','expired')
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = l.userId AND u.status = 'active' AND u.deletedAt IS NULL)
      LIMIT 1`,
    { replacements: { slug }, type: QueryTypes.SELECT },
  );

  return rows[0] ?? null;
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
): Promise<ListingBoostPriceInstance> => {
  const existing = await getBoostPrice(packageId);

  if (existing === null) {
    return (await ListingBoostPrice.create({
      packageId,
      price: input.price,
      durationDays: input.durationDays ?? 7,
      isActive: input.isActive ?? true,
    })) as unknown as ListingBoostPriceInstance;
  }

  await existing.update(input);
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
