import { randomBytes } from 'node:crypto';
import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import Decimal from 'decimal.js';
import { sequelize } from '../config/database';
import { env } from '../config/env';
import { PERMISSION_CODES } from '../constants/rbac';
import { matchingPermissionGrants } from '../middleware/permissionPolicy';
import {
  AppSetting,
  House,
  ListingPackage,
  MediaAsset,
  Room,
  User,
  type AppSettingAttributes,
  type HouseAttributes,
  type ListingAttributes,
  type ListingPackageAttributes,
  type ListingStatus,
  type RoomAttributes,
  type UserAttributes,
} from '../models';
import * as repository from '../repositories/listing.repository';
import type {
  ListingInstance,
  ListingOrderInstance,
  PublicListingRow,
} from '../repositories/listing.repository';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { resolveMediaUrls } from './media/media.service';
import { createNotification } from './notification.service';
import { getAccessSnapshot } from './rbac.service';
import { isLandlordApproved } from './landlordAccess.service';
import { isHouseSubscriptionLocked } from './subscription.service';
import type { RequestContext } from './session.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import { getHouseReviewSummary } from './review.service';
import { getRuntimeSettings } from './runtimeSettings.service';
import {
  amountMatches,
  buildPaymentUrl,
  isQueryConfigured,
  isVnpayConfigured,
  queryTransaction,
  readQueryString,
  verifyReturnSignature,
} from './platform/vnpay.service';
import type {
  CreateListingInput,
  ListAdminListingsQuery,
  ListAdminOrdersQuery,
  ListMyListingsQuery,
  PublicListingSearchQuery,
  UpdateBoostPriceInput,
  UpdateListingInput,
  UpdateListingPackageInput,
} from '../validators/listing.validator';

const ACTIVE_LIKE_STATUSES = ['draft', 'rejected', 'expired', 'hidden'] as const;

const markRoomListed = async (
  roomId: number | null,
  transaction?: Transaction,
): Promise<void> => {
  if (roomId === null) return;
  await Room.update(
    { isListed: true },
    { where: { id: roomId }, ...(transaction === undefined ? {} : { transaction }) },
  );
};

const slugify = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 200);

const uniqueSlug = async (title: string): Promise<string> => {
  const base = slugify(title) || 'tin-dang';
  return `${base}-${randomBytes(4).toString('hex')}`;
};

const toMoney = (value: string, scale = 2): string =>
  new Decimal(value).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP).toFixed(scale);

const readSettings = async (): Promise<AppSettingAttributes> => {
  const settings = (await AppSetting.findByPk(1)) as unknown as AppSettingAttributes | null;

  return (
    settings ?? ({
      vatPercent: '8',
      subscriptionPricePerRoom: '10000',
      subscriptionGraceDays: 7,
      subscriptionWarnDaysBefore: 3,
    } as unknown as AppSettingAttributes)
  );
};

const validateMediaIds = async (
  userId: number,
  mediaIds: number[],
): Promise<number[]> => {
  const unique = [...new Set(mediaIds)];
  if (unique.length === 0) return [];

  const media = (await MediaAsset.findAll({
    where: {
      id: { [Op.in]: unique },
      uploadedBy: userId,
      purpose: 'listing',
      status: { [Op.in]: ['uploaded', 'attached'] },
    },
  })) as unknown as Array<{ id: number }>;

  if (media.length !== unique.length) {
    throw appError('UPLOAD_NOT_FOUND');
  }

  return unique;
};

const attachMedia = async (
  mediaIds: number[],
  transaction: Parameters<typeof repository.replaceListingImages>[3],
): Promise<void> => {
  if (mediaIds.length === 0) return;
  await MediaAsset.update(
    { status: 'attached', attachedAt: new Date() },
    { where: { id: { [Op.in]: mediaIds } }, transaction },
  );
};

const resolveSource = async (
  userId: number,
  input: Pick<CreateListingInput, 'houseId' | 'roomId'>,
): Promise<{ houseId: number | null; roomId: number | null }> => {
  if (input.roomId !== undefined) {
    const room = await repository.getRoomForListingSource(input.roomId);
    if (room === null) throw appError('ROOM_NOT_FOUND');
    const houseId = Number(room.get('houseId'));
    const house = await repository.getHouseForListingSource(houseId);
    if (house === null) throw appError('HOUSE_NOT_FOUND');

    if (Number(house.get('landlordId')) !== userId) {
      throw appError('FORBIDDEN', { details: { reason: 'house_not_owned' } });
    }
    if (house.get('listingStatus') !== 'published') {
      throw appError('LISTING_SOURCE_NOT_APPROVED');
    }
    if (input.houseId !== undefined && input.houseId !== houseId) {
      throw appError('BUSINESS_RULE_VIOLATION', {
        message: 'Phòng không thuộc nhà đã chọn.',
      });
    }

    return { houseId, roomId: input.roomId };
  }

  if (input.houseId !== undefined) {
    const house = await repository.getHouseForListingSource(input.houseId);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    if (Number(house.get('landlordId')) !== userId) {
      throw appError('FORBIDDEN', { details: { reason: 'house_not_owned' } });
    }
    if (house.get('listingStatus') !== 'published') {
      throw appError('LISTING_SOURCE_NOT_APPROVED');
    }
    return { houseId: input.houseId, roomId: null };
  }

  return { houseId: null, roomId: null };
};

const validateAmenities = async (amenityIds: number[]): Promise<number[]> => {
  const unique = [...new Set(amenityIds)];
  if (unique.length === 0) return [];
  const found = await repository.findAmenitiesByIds(unique);
  if (found.length !== unique.length) throw appError('AMENITY_NOT_FOUND');
  return unique;
};

const createBaseAttributes = (
  input: CreateListingInput,
  userId: number,
  slug: string,
  source: { houseId: number | null; roomId: number | null },
) => ({
  userId,
  houseId: source.houseId,
  roomId: source.roomId,
  category: input.category,
  title: input.title,
  slug,
  description: input.description,
  price: input.price,
  depositAmount: input.depositAmount ?? null,
  area: input.area ?? null,
  address: input.address,
  provinceName: input.provinceName,
  districtName: input.districtName ?? null,
  wardName: input.wardName ?? null,
  latitude: input.latitude === undefined ? null : input.latitude.toFixed(7),
  longitude: input.longitude === undefined ? null : input.longitude.toFixed(7),
  contactName: input.contactName,
  contactPhone: input.contactPhone,
  status: 'draft' as const,
  deletedAt: null,
});

const serializeListing = (listing: ListingInstance) => ({
  id: listing.id,
  userId: listing.userId,
  houseId: listing.houseId,
  roomId: listing.roomId,
  category: listing.category,
  title: listing.title,
  slug: listing.slug,
  description: listing.description,
  price: listing.price,
  depositAmount: listing.depositAmount,
  area: listing.area,
  address: listing.address,
  provinceName: listing.provinceName,
  districtName: listing.districtName,
  wardName: listing.wardName,
  latitude: listing.latitude,
  longitude: listing.longitude,
  contactName: listing.contactName,
  contactPhone: listing.contactPhone,
  status: listing.status,
  tier: listing.tier,
  packageId: listing.packageId,
  publishedAt: listing.publishedAt,
  expiresAt: listing.expiresAt,
  boostUntil: listing.boostUntil,
  rejectReason: listing.rejectReason,
  hiddenByAdmin: Boolean(listing.hiddenByAdmin),
  hiddenReason: listing.hiddenReason,
  reviewedBy: listing.reviewedBy,
  reviewedAt: listing.reviewedAt,
  viewCount: listing.viewCount,
  createdAt: listing.createdAt,
  updatedAt: listing.updatedAt,
});

const DAY_MS = 24 * 60 * 60 * 1000;

const serializeOrder = (order: ListingOrderInstance) => ({
  id: order.id,
  orderCode: order.orderCode,
  listingId: order.listingId,
  packageId: order.packageId,
  tier: order.tier,
  durationDays: order.durationDays,
  orderType: order.orderType,
  boostDays: order.boostDays,
  amount: order.amount,
  vatPercent: order.vatPercent,
  vatAmount: order.vatAmount,
  totalAmount: order.totalAmount,
  status: order.status,
  provider: order.provider,
  paidAt: order.paidAt,
  expiresAt: order.expiresAt,
  createdAt: order.createdAt,
});

const detailOf = async (listing: ListingInstance) => {
  const userAttributes = ['id', 'fullName', 'phone', 'email'] as const;
  const [images, amenities, orders, poster, house, room, reviewer, pkg] = await Promise.all([
    repository.listListingImages(listing.id),
    repository.listListingAmenities(listing.id),
    repository.listOrdersByListing(listing.id),
    User.findByPk(listing.userId, { attributes: [...userAttributes] }),
    listing.houseId === null
      ? Promise.resolve(null)
      : House.findByPk(listing.houseId, { attributes: ['id', 'name', 'slug'] }),
    listing.roomId === null
      ? Promise.resolve(null)
      : Room.findByPk(listing.roomId, { attributes: ['id', 'roomNumber'] }),
    listing.reviewedBy === null
      ? Promise.resolve(null)
      : User.findByPk(listing.reviewedBy, { attributes: ['id', 'fullName'] }),
    listing.packageId === null
      ? Promise.resolve(null)
      : ListingPackage.findByPk(listing.packageId, { attributes: ['id', 'code', 'name', 'tier'] }),
  ] as const);

  const posterRow = poster as unknown as Pick<UserAttributes, 'id' | 'fullName' | 'phone' | 'email'> | null;
  const houseRow = house as unknown as Pick<HouseAttributes, 'id' | 'name' | 'slug'> | null;
  const roomRow = room as unknown as Pick<RoomAttributes, 'id' | 'roomNumber'> | null;
  const reviewerRow = reviewer as unknown as Pick<UserAttributes, 'id' | 'fullName'> | null;
  const pkgRow = pkg as unknown as Pick<ListingPackageAttributes, 'id' | 'code' | 'name' | 'tier'> | null;
  const urls = await resolveMediaUrls(images.map((image) => image.mediaId));

  return {
    ...serializeListing(listing),
    images: images.map((image) => ({
      id: image.id,
      mediaId: image.mediaId,
      isPrimary: Boolean(image.isPrimary),
      sortOrder: image.sortOrder,
      url: urls.get(image.mediaId) ?? null,
    })),
    amenities: amenities.map((amenity) => ({
      id: amenity.id,
      name: amenity.name,
      icon: amenity.icon,
    })),
    orders: orders.map((order) => serializeOrder(order as unknown as ListingOrderInstance)),
    poster: posterRow === null
      ? null
      : {
          id: posterRow.id,
          fullName: posterRow.fullName,
          phone: posterRow.phone,
          email: posterRow.email,
        },
    house: houseRow === null ? null : { id: houseRow.id, name: houseRow.name, slug: houseRow.slug },
    room: roomRow === null ? null : { id: roomRow.id, roomNumber: roomRow.roomNumber },
    reviewer: reviewerRow === null
      ? null
      : { id: reviewerRow.id, fullName: reviewerRow.fullName },
    package: pkgRow === null
      ? null
      : { id: pkgRow.id, code: pkgRow.code, name: pkgRow.name, tier: pkgRow.tier },
  };
};

const isPlatformModerator = async (userId: number): Promise<boolean> => {
  const access = await getAccessSnapshot(userId);
  return matchingPermissionGrants(access.permissions, PERMISSION_CODES.LISTING_MODERATE).some(
    (grant) => grant.scopeType === 'platform',
  );
};

export const createListing = async (userId: number, input: CreateListingInput) => {
  const source = await resolveSource(userId, input);
  const mediaIds = input.mediaIds === undefined ? [] : await validateMediaIds(userId, input.mediaIds);
  const amenityIds =
    source.roomId !== null
      ? await repository.listRoomAmenityIds(source.roomId)
      : input.amenities === undefined
        ? []
        : await validateAmenities(input.amenities);
  const slug = await uniqueSlug(input.title);

  const listing = await sequelize.transaction(async (transaction) => {
    const created = await repository.insertListing(
      createBaseAttributes(input, userId, slug, source),
      transaction,
    );

    await repository.replaceListingImages(
      created.id,
      mediaIds,
      mediaIds[0] ?? null,
      transaction,
    );
    await attachMedia(mediaIds, transaction);
    await repository.replaceListingAmenities(created.id, amenityIds, transaction);

    return created;
  });

  return detailOf(listing);
};

export const updateListing = async (
  userId: number,
  listingId: number,
  input: UpdateListingInput,
) => {
  const listing = await repository.getListing(listingId);
  if (listing === null) throw appError('LISTING_NOT_FOUND');
  if (listing.userId !== userId) throw appError('FORBIDDEN');
  if (listing.hiddenByAdmin) {
    throw appError('FORBIDDEN', { details: { reason: 'listing_hidden_by_admin' } });
  }
  if (!ACTIVE_LIKE_STATUSES.includes(listing.status as (typeof ACTIVE_LIKE_STATUSES)[number])) {
    throw appError('LISTING_INVALID_STATE');
  }

  const mediaIds =
    input.mediaIds === undefined ? undefined : await validateMediaIds(userId, input.mediaIds);
  const amenityIds =
    listing.roomId !== null
      ? await repository.listRoomAmenityIds(listing.roomId)
      : input.amenities === undefined
        ? undefined
        : await validateAmenities(input.amenities);

  await sequelize.transaction(async (transaction) => {
    const patch: Partial<ListingAttributes> = {};

    if (input.category !== undefined) patch.category = input.category;
    if (input.title !== undefined) patch.title = input.title;
    if (input.description !== undefined) patch.description = input.description;
    if (input.price !== undefined) patch.price = input.price;
    if (input.depositAmount !== undefined) patch.depositAmount = input.depositAmount;
    if (input.area !== undefined) patch.area = input.area;
    if (input.address !== undefined) patch.address = input.address;
    if (input.provinceName !== undefined) patch.provinceName = input.provinceName;
    if (input.districtName !== undefined) patch.districtName = input.districtName;
    if (input.wardName !== undefined) patch.wardName = input.wardName;
    if (input.latitude !== undefined) {
      patch.latitude = input.latitude === null ? null : input.latitude.toFixed(7);
    }
    if (input.longitude !== undefined) {
      patch.longitude = input.longitude === null ? null : input.longitude.toFixed(7);
    }
    if (input.contactName !== undefined) patch.contactName = input.contactName;
    if (input.contactPhone !== undefined) patch.contactPhone = input.contactPhone;

    if (Object.keys(patch).length > 0) {
      await repository.saveListing(listingId, patch, transaction);
    }

    if (mediaIds !== undefined) {
      await repository.replaceListingImages(
        listingId,
        mediaIds,
        mediaIds[0] ?? null,
        transaction,
      );
      await attachMedia(mediaIds, transaction);
    }

    if (amenityIds !== undefined) {
      await repository.replaceListingAmenities(listingId, amenityIds, transaction);
    }
  });

  const updated = await repository.getListing(listingId);
  if (updated === null) throw appError('LISTING_NOT_FOUND');
  void bumpPublicCatalogCache();
  return detailOf(updated);
};

export const getListingForViewer = async (viewerId: number, listingId: number) => {
  const listing = await repository.getListing(listingId);
  if (listing === null) throw appError('LISTING_NOT_FOUND');

  if (listing.userId !== viewerId && !(await isPlatformModerator(viewerId))) {
    throw appError('FORBIDDEN');
  }

  return detailOf(listing);
};

export const listMyListings = async (userId: number, query: ListMyListingsQuery) => {
  const result = await repository.listMyListings(userId, query);
  return {
    items: result.rows.map(serializeListing),
    pagination: {
      page: query.page,
      limit: query.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / query.limit),
    },
  };
};

export const listAdminListings = async (query: ListAdminListingsQuery) => {
  const result = await repository.listAdminListings(query);
  const posterIds = [...new Set(result.rows.map((row) => row.userId))];
  const posters =
    posterIds.length === 0
      ? []
      : ((await User.findAll({
          where: { id: { [Op.in]: posterIds } },
          attributes: ['id', 'fullName', 'phone', 'email'],
        })) as unknown as Pick<UserAttributes, 'id' | 'fullName' | 'phone' | 'email'>[]);
  const posterById = new Map(posters.map((poster) => [poster.id, poster]));
  return {
    items: result.rows.map((row) => {
      const poster = posterById.get(row.userId);
      return {
        ...serializeListing(row),
        poster:
          poster === undefined
            ? null
            : {
                id: poster.id,
                fullName: poster.fullName,
                phone: poster.phone,
                email: poster.email,
              },
      };
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / query.limit),
    },
  };
};

export const deleteListing = async (userId: number, listingId: number): Promise<void> => {
  const listing = await repository.getListing(listingId);
  if (listing === null) throw appError('LISTING_NOT_FOUND');
  if (listing.userId !== userId) throw appError('FORBIDDEN');
  if (listing.hiddenByAdmin) {
    throw appError('FORBIDDEN', { details: { reason: 'listing_hidden_by_admin' } });
  }
  if (listing.status === 'pending_payment') throw appError('LISTING_INVALID_STATE');

  await repository.saveListing(listingId, { status: 'canceled' });
  await repository.softDeleteListing(listingId);
  void bumpPublicCatalogCache();
};

export const setListingVisibility = async (
  userId: number,
  listingId: number,
  hidden: boolean,
  context?: RequestContext,
) => {
  const updated = await withTransactionRetry(async (transaction) => {
    const listing = await repository.getListingForUpdate(listingId, transaction);
    if (listing === null) throw appError('LISTING_NOT_FOUND');
    if (listing.userId !== userId) throw appError('FORBIDDEN');

    let nextStatus: ListingStatus;

    if (hidden) {
      if (listing.status !== 'published' && listing.status !== 'expired') {
        throw appError('LISTING_INVALID_STATE');
      }
      nextStatus = 'hidden';
      await repository.saveListing(
        listingId,
        { status: nextStatus, hiddenByAdmin: false, hiddenReason: null },
        transaction,
      );
    } else {
      if (listing.status !== 'hidden') throw appError('LISTING_INVALID_STATE');
      if (listing.hiddenByAdmin) {
        throw appError('LISTING_INVALID_STATE', {
          details: { reason: 'listing_hidden_by_admin' },
        });
      }
      const stillValid =
        listing.expiresAt !== null && new Date(listing.expiresAt).getTime() > Date.now();
      nextStatus = stillValid ? 'published' : 'expired';
      await repository.saveListing(
        listingId,
        { status: nextStatus, hiddenByAdmin: false, hiddenReason: null },
        transaction,
      );
    }

    await recordActivity(
      {
        userId,
        actionType: hidden ? 'listing.hide' : 'listing.show',
        entityType: 'listing',
        entityId: listingId,
        description: `${hidden ? 'Ẩn' : 'Hiển thị lại'} tin đăng ${listing.title}.`,
        oldData: { status: listing.status },
        newData: { status: nextStatus },
        context,
      },
      { transaction },
    );

    const row = await repository.getListing(listingId, transaction);
    if (row === null) throw appError('LISTING_NOT_FOUND');
    return row;
  });

  void bumpPublicCatalogCache();
  return detailOf(updated);
};

export const addFavorite = async (userId: number, listingId: number): Promise<void> => {
  const listing = await repository.getListing(listingId);
  if (listing === null) throw appError('LISTING_NOT_FOUND');
  const existing = await repository.findListingFavorite(userId, listingId);
  if (existing === null) await repository.insertListingFavorite(userId, listingId);
};

export const removeFavorite = async (userId: number, listingId: number): Promise<void> => {
  await repository.deleteListingFavorite(userId, listingId);
};

export const listPackages = async (category?: PublicListingSearchQuery['category']) => {
  const [packages, settings, boostPrices] = await Promise.all([
    repository.listActivePackages(category),
    readSettings(),
    repository.listBoostPrices(),
  ]);

  const boostByPackage = new Map(boostPrices.map((item) => [item.packageId, item]));

  return {
    vatPercent: settings.vatPercent,
    packages: packages.map((item) => {
      const boost = boostByPackage.get(item.id);
      return {
        id: item.id,
        code: item.code,
        name: item.name,
        tier: item.tier,
        category: item.category,
        durationDays: item.durationDays,
        price: item.price,
        isVip: item.tier === 'vip',
        boostPrice:
          boost === undefined || !boost.isActive
            ? null
            : {
                price: boost.price,
                durationDays: boost.durationDays,
              },
      };
    }),
  };
};

export const listAllBoostPrices = async () => {
  const [packages, boostPrices] = await Promise.all([
    repository.listAllPackages(),
    repository.listBoostPrices(),
  ]);
  const boostByPackage = new Map(boostPrices.map((item) => [item.packageId, item]));

  return packages.map((item) => {
    const boost = boostByPackage.get(item.id);
    return {
      packageId: item.id,
      packageCode: item.code,
      packageName: item.name,
      tier: item.tier,
      price: boost?.price ?? null,
      durationDays: boost?.durationDays ?? 7,
      isActive: boost?.isActive ?? false,
    };
  });
};

export const updateBoostPrice = async (
  actorId: number,
  packageId: number,
  input: UpdateBoostPriceInput,
  context?: RequestContext,
) => {
  return withTransactionRetry(async (transaction) => {
    const pkg = await repository.getPackageForUpdate(packageId, transaction);
    if (pkg === null) throw appError('LISTING_PACKAGE_NOT_FOUND');

    const previous = await repository.getBoostPrice(packageId, transaction);
    const saved = await repository.saveBoostPrice(packageId, input, transaction);

    await recordActivity(
      {
        userId: actorId,
        actionType: 'listing_boost_price.update',
        entityType: 'listing_boost_price',
        entityId: packageId,
        description: `Cập nhật giá đẩy tin của gói ${pkg.code}.`,
        oldData:
          previous === null
            ? null
            : {
                price: previous.price,
                durationDays: previous.durationDays,
                isActive: previous.isActive,
              },
        newData: {
          price: saved.price,
          durationDays: saved.durationDays,
          isActive: saved.isActive,
        },
        context,
      },
      { transaction },
    );

    return saved;
  });
};

export const updatePackage = async (
  actorId: number,
  packageId: number,
  input: UpdateListingPackageInput,
  context?: RequestContext,
) => {
  return withTransactionRetry(async (transaction) => {
    const pkg = await repository.getPackageForUpdate(packageId, transaction);
    if (pkg === null) throw appError('LISTING_PACKAGE_NOT_FOUND');

    const affected = await repository.savePackage(packageId, input, transaction);
    if (affected === 0) throw appError('LISTING_PACKAGE_NOT_FOUND');
    const updated = await repository.getPackage(packageId, transaction);
    if (updated === null) throw appError('LISTING_PACKAGE_NOT_FOUND');

    await recordActivity(
      {
        userId: actorId,
        actionType: 'listing_package.update',
        entityType: 'listing_package',
        entityId: packageId,
        description: `Cập nhật gói đăng tin ${pkg.code}.`,
        oldData: {
          name: pkg.name,
          tier: pkg.tier,
          category: pkg.category,
          durationDays: pkg.durationDays,
          price: pkg.price,
          isActive: pkg.isActive,
          sortOrder: pkg.sortOrder,
        },
        newData: {
          name: updated.name,
          tier: updated.tier,
          category: updated.category,
          durationDays: updated.durationDays,
          price: updated.price,
          isActive: updated.isActive,
          sortOrder: updated.sortOrder,
        },
        context,
      },
      { transaction },
    );

    return updated;
  });
};

const buildOrderResponse = (order: ListingOrderInstance) => {
  let paymentUrl: string | null = null;
  const runtime = getRuntimeSettings();

  if (
    order.status === 'pending' &&
    order.provider === runtime.paymentProvider &&
    runtime.currency === 'VND' &&
    runtime.paymentProvider === 'vnpay' &&
    isVnpayConfigured()
  ) {
    paymentUrl = buildPaymentUrl({
      orderCode: order.orderCode,
      totalAmount: order.totalAmount,
      orderInfo: `Thanh toan tin dang ${order.orderCode}`,
      ipAddress: '127.0.0.1',
    });
  }

  return { order: serializeOrder(order), paymentUrl };
};

export const createListingOrder = async (input: {
  userId: number;
  listingId: number;
  packageId: number;
  type?: 'new' | 'renew' | 'boost';
  idempotencyKey: string;
  ipAddress: string;
}) => {
  const orderType = input.type ?? 'new';
  const existing = await repository.getOrderByIdempotencyKey(input.idempotencyKey);
  if (existing !== null) {
    if (
      existing.listingId !== input.listingId ||
      existing.userId !== input.userId ||
      existing.orderType !== orderType
    ) {
      throw appError('IDEMPOTENCY_KEY_REUSED');
    }
    const response = buildOrderResponse(existing);
    if (response.paymentUrl !== null) {
      response.paymentUrl = buildPaymentUrl({
        orderCode: existing.orderCode,
        totalAmount: existing.totalAmount,
        orderInfo: `Thanh toan tin dang ${existing.orderCode}`,
        ipAddress: input.ipAddress,
      });
    }
    return response;
  }

  const listing = await repository.getListing(input.listingId);
  if (listing === null) throw appError('LISTING_NOT_FOUND');
  if (listing.userId !== input.userId) throw appError('FORBIDDEN');
  if (listing.hiddenByAdmin) {
    throw appError('FORBIDDEN', { details: { reason: 'listing_hidden_by_admin' } });
  }

  if (orderType === 'boost') {
    if (listing.status !== 'published') throw appError('LISTING_INVALID_STATE');
  } else if (orderType === 'renew') {
    if (
      listing.status !== 'published' &&
      !ACTIVE_LIKE_STATUSES.includes(listing.status as (typeof ACTIVE_LIKE_STATUSES)[number])
    ) {
      throw appError('LISTING_INVALID_STATE');
    }
  } else if (
    !ACTIVE_LIKE_STATUSES.includes(listing.status as (typeof ACTIVE_LIKE_STATUSES)[number])
  ) {
    throw appError('LISTING_INVALID_STATE');
  }

  const pkg = await repository.getPackage(input.packageId);
  if (pkg === null || !pkg.isActive) throw appError('LISTING_PACKAGE_NOT_FOUND');
  if (pkg.category !== null && pkg.category !== listing.category) {
    throw appError('BUSINESS_RULE_VIOLATION', {
      message: 'Gói đăng tin không áp dụng cho loại tin này.',
    });
  }

  const boostPrice = orderType === 'boost' ? await repository.getBoostPrice(pkg.id) : null;
  if (orderType === 'boost' && (boostPrice === null || !boostPrice.isActive)) {
    throw appError('LISTING_PACKAGE_NOT_FOUND');
  }

  const settings = await readSettings();
  const runtime = getRuntimeSettings();
  const basePrice = orderType === 'boost' ? boostPrice!.price : pkg.price;
  const durationDays =
    orderType === 'boost' ? boostPrice!.durationDays : pkg.durationDays;
  const amount = new Decimal(basePrice);
  const vatPercent = new Decimal(settings.vatPercent);
  const vatAmount = amount.times(vatPercent).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const totalAmount = amount.plus(vatAmount);

  if (runtime.paymentProvider !== 'vnpay' || !isVnpayConfigured()) {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chưa được cấu hình.',
    });
  }

  if (runtime.currency !== 'VND') {
    throw appError('FEATURE_DISABLED', {
      message: 'Cổng thanh toán VNPay chỉ hỗ trợ tiền tệ VND.',
    });
  }

  const orderCode = `LD${Date.now()}${randomBytes(3).toString('hex').toUpperCase()}`;

  let created: ListingOrderInstance;

  try {
    created = await withTransactionRetry(async (transaction) => {
      const reused = await repository.getOrderByIdempotencyKey(
        input.idempotencyKey,
        transaction,
      );

      if (reused !== null) {
        if (
          reused.listingId !== input.listingId ||
          reused.userId !== input.userId ||
          reused.orderType !== orderType
        ) {
          throw appError('IDEMPOTENCY_KEY_REUSED');
        }
        return reused;
      }

      const lockedListing = await repository.getListingForUpdate(input.listingId, transaction);
      if (lockedListing === null) throw appError('LISTING_NOT_FOUND');
      if (lockedListing.userId !== input.userId) throw appError('FORBIDDEN');
      if (lockedListing.hiddenByAdmin) {
        throw appError('FORBIDDEN', { details: { reason: 'listing_hidden_by_admin' } });
      }

      if (orderType === 'boost') {
        if (lockedListing.status !== 'published') throw appError('LISTING_INVALID_STATE');
      } else if (orderType === 'renew') {
        if (
          lockedListing.status !== 'published' &&
          !ACTIVE_LIKE_STATUSES.includes(
            lockedListing.status as (typeof ACTIVE_LIKE_STATUSES)[number],
          )
        ) {
          throw appError('LISTING_INVALID_STATE');
        }
      } else if (
        !ACTIVE_LIKE_STATUSES.includes(
          lockedListing.status as (typeof ACTIVE_LIKE_STATUSES)[number],
        )
      ) {
        throw appError('LISTING_INVALID_STATE');
      }

      const order = await repository.insertOrder(
        {
          orderCode,
          listingId: input.listingId,
          userId: input.userId,
          packageId: pkg.id,
          tier: pkg.tier,
          durationDays,
          orderType,
          boostDays: orderType === 'boost' ? durationDays : null,
          amount: toMoney(amount.toFixed(2)),
          vatPercent: toMoney(settings.vatPercent),
          vatAmount: toMoney(vatAmount.toFixed(2)),
          totalAmount: toMoney(totalAmount.toFixed(2)),
          provider: runtime.paymentProvider,
          idempotencyKey: input.idempotencyKey,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
        transaction,
      );

      if (
        orderType !== 'boost' &&
        !(orderType === 'renew' && lockedListing.status === 'published')
      ) {
        await repository.saveListing(
          input.listingId,
          {
            status: 'pending_payment',
            tier: pkg.tier,
            packageId: pkg.id,
            hiddenByAdmin: false,
            hiddenReason: null,
          },
          transaction,
        );
      }

      return order;
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const raced = await repository.getOrderByIdempotencyKey(input.idempotencyKey);
      if (raced === null) throw error;
      if (
        raced.listingId !== input.listingId ||
        raced.userId !== input.userId ||
        raced.orderType !== orderType
      ) {
        throw appError('IDEMPOTENCY_KEY_REUSED');
      }
      const response = buildOrderResponse(raced);
      if (response.paymentUrl !== null) {
        response.paymentUrl = buildPaymentUrl({
          orderCode: raced.orderCode,
          totalAmount: raced.totalAmount,
          orderInfo: `Thanh toan tin dang ${raced.orderCode}`,
          ipAddress: input.ipAddress,
        });
      }
      return response;
    }

    throw error;
  }

  return {
    order: serializeOrder(created),
    paymentUrl: buildPaymentUrl({
      orderCode: created.orderCode,
      totalAmount: created.totalAmount,
      orderInfo: `Thanh toan tin dang ${created.orderCode}`,
      ipAddress: input.ipAddress,
    }),
  };
};

export interface IpnResult {
  RspCode: string;
  Message: string;
}

const canAutoPublishVipListing = async (
  listing: ListingInstance,
  transaction?: import('sequelize').Transaction,
): Promise<boolean> => {
  if (listing.hiddenByAdmin) return false;

  if (listing.houseId === null) {
    return listing.roomId === null;
  }

  if (!(await isLandlordApproved(listing.userId))) return false;

  const house = (await repository.getHouseForListingSource(
    listing.houseId,
    transaction,
  )) as unknown as HouseAttributes | null;
  if (
    house === null ||
    house.deletedAt !== null ||
    house.listingStatus !== 'published' ||
    house.hiddenByAdmin
  ) {
    return false;
  }
  if (await isHouseSubscriptionLocked(listing.houseId)) return false;

  if (listing.roomId !== null) {
    const room = (await repository.getRoomForListingSource(
      listing.roomId,
    )) as unknown as RoomAttributes | null;
    if (room === null || room.deletedAt !== null) return false;
  }

  return true;
};

const applyOrderFailure = async (
  orderCode: string,
  gatewayTxnId: string,
): Promise<void> => {
  await sequelize.transaction(async (transaction) => {
    const locked = await repository.getOrderByCodeForUpdate(orderCode, transaction);
    if (locked === null || locked.status !== 'pending') return;

    await locked.update({ status: 'failed', gatewayTxnId }, { transaction });

    if (locked.orderType !== 'boost') {
      const listing = await repository.getListingForUpdate(locked.listingId, transaction);
      if (listing === null || listing.status !== 'pending_payment') return;

      const stillExpired =
        listing.expiresAt !== null &&
        new Date(listing.expiresAt).getTime() <= Date.now();
      await repository.updateListingStatusIf(
        locked.listingId,
        ['pending_payment'],
        stillExpired ? 'expired' : 'draft',
        { packageId: null, tier: 'normal' },
        transaction,
      );
    }
  });
  void bumpPublicCatalogCache();
};

const applyOrderSuccess = async (
  orderCode: string,
  gatewayTxnId: string,
): Promise<boolean> => {
  const applied = await sequelize.transaction(async (transaction) => {
    const locked = await repository.getOrderByCodeForUpdate(orderCode, transaction);
    if (locked === null || locked.status !== 'pending') return false;

    await repository.markOrderSuccess(locked.id, gatewayTxnId, transaction);

    const listing = await repository.getListingForUpdate(locked.listingId, transaction);
    if (listing === null) return false;

    const pkg = await repository.getPackage(locked.packageId, transaction);
    const durationDays = pkg?.durationDays ?? locked.durationDays;
    const now = new Date();

    if (locked.orderType === 'boost') {
      if (listing.hiddenByAdmin) return true;
      const currentBoost =
        listing.boostUntil !== null && new Date(listing.boostUntil).getTime() > now.getTime()
          ? new Date(listing.boostUntil)
          : now;
      const boostDays = locked.boostDays ?? durationDays;
      await repository.saveListing(
        listing.id,
        { boostUntil: new Date(currentBoost.getTime() + boostDays * DAY_MS) },
        transaction,
      );
      return true;
    }

    const baseExpiry =
      listing.expiresAt !== null && new Date(listing.expiresAt).getTime() > now.getTime()
        ? new Date(listing.expiresAt)
        : now;
    const expiresAt = new Date(baseExpiry.getTime() + durationDays * DAY_MS);
    const isRenewal = locked.orderType === 'renew';
    const isPublishedRenewal = isRenewal && listing.status === 'published';
    const publishVip =
      isPublishedRenewal ||
      (locked.tier === 'vip' && (await canAutoPublishVipListing(listing, transaction)));
    const fromStatuses: ListingStatus[] = isRenewal
      ? ['pending_payment', 'published']
      : ['pending_payment'];
    const nextStatus: ListingStatus = publishVip ? 'published' : 'pending_review';

    const extra: Partial<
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
      >
    > = {
      tier: locked.tier,
      packageId: locked.packageId,
      rejectReason: null,
      hiddenByAdmin: false,
      hiddenReason: null,
    };

    if (publishVip) {
      extra.publishedAt = listing.publishedAt ?? now;
      extra.expiresAt = expiresAt;
      if (!isPublishedRenewal) {
        extra.boostUntil = new Date(now.getTime() + 7 * DAY_MS);
      }
    }

    const affected = await repository.updateListingStatusIf(
      listing.id,
      fromStatuses,
      nextStatus,
      extra,
      transaction,
    );

    if (affected > 0 && publishVip && !isPublishedRenewal) {
      await markRoomListed(listing.roomId, transaction);
      await recordActivity(
        {
          userId: listing.userId,
          actionType: 'listing.vip_auto_publish',
          entityType: 'listing',
          entityId: listing.id,
          description: `Tự động xuất bản tin VIP ${listing.title}.`,
          oldData: { status: listing.status, tier: listing.tier },
          newData: { status: 'published', tier: locked.tier, expiresAt },
        },
        { transaction },
      );
    }

    return true;
  });
  if (applied) void bumpPublicCatalogCache();
  return applied;
};

export const handleVnpayIpn = async (
  query: Record<string, unknown>,
): Promise<IpnResult> => {
  if (!verifyReturnSignature(query)) {
    return { RspCode: '97', Message: 'Invalid signature' };
  }

  const orderCode = readQueryString(query, 'vnp_TxnRef');
  const responseCode = readQueryString(query, 'vnp_ResponseCode');
  const transactionNo = readQueryString(query, 'vnp_TransactionNo') ?? '0';
  const vnpAmount = readQueryString(query, 'vnp_Amount');

  if (orderCode === null || responseCode === null) {
    return { RspCode: '99', Message: 'Missing parameters' };
  }

  const order = await repository.getOrderByCode(orderCode);
  if (order === null) {
    return { RspCode: '01', Message: 'Order not found' };
  }

  if (!amountMatches(vnpAmount, order.totalAmount)) {
    return { RspCode: '04', Message: 'Invalid amount' };
  }

  const eventId = `${orderCode}:${transactionNo}:${responseCode}`;
  const existingEvent = await repository.findWebhookEvent('vnpay', eventId);

  if (existingEvent !== null && existingEvent.status === 'processed') {
    return order.status === 'success'
      ? { RspCode: '02', Message: 'Order already confirmed' }
      : { RspCode: '00', Message: 'Confirm Success' };
  }

  if (existingEvent === null) {
    try {
      await repository.insertWebhookEvent({
        provider: 'vnpay',
        eventId,
        txnRef: orderCode,
        payload: query,
      });
    } catch {
      // Concurrent duplicate: fall through, the unique key already recorded it.
    }
  }

  if (responseCode !== '00') {
    await applyOrderFailure(orderCode, transactionNo);

    const currentEvent = existingEvent ?? (await repository.findWebhookEvent('vnpay', eventId));
    if (currentEvent !== null) await repository.markWebhookProcessed(currentEvent.id);
    return { RspCode: '00', Message: 'Confirm Success' };
  }

  await applyOrderSuccess(orderCode, transactionNo);

  const currentEvent = existingEvent ?? (await repository.findWebhookEvent('vnpay', eventId));
  if (currentEvent !== null) await repository.markWebhookProcessed(currentEvent.id);

  return { RspCode: '00', Message: 'Confirm Success' };
};

export const handleVnpayReturn = async (query: Record<string, unknown>) => {
  const valid = verifyReturnSignature(query);
  const orderCode = readQueryString(query, 'vnp_TxnRef');
  const order = orderCode === null ? null : await repository.getOrderByCode(orderCode);

  return {
    valid,
    orderCode,
    status: order?.status ?? null,
    success:
      valid &&
      order !== null &&
      order.status === 'success' &&
      readQueryString(query, 'vnp_ResponseCode') === '00',
  };
};

export const approveListing = async (
  adminId: number,
  listingId: number,
  context?: RequestContext,
) => {
  const updated = await withTransactionRetry(async (transaction) => {
    const listing = await repository.getListingForUpdate(listingId, transaction);
    if (listing === null) throw appError('LISTING_NOT_FOUND');
    if (listing.status !== 'pending_review') throw appError('LISTING_INVALID_STATE');

    const pkg =
      listing.packageId === null
        ? null
        : await repository.getPackage(listing.packageId, transaction);
    const durationDays = pkg?.durationDays ?? 30;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationDays * DAY_MS);

    await repository.saveListing(
      listingId,
      {
        status: 'published',
        publishedAt: now,
        expiresAt,
        reviewedBy: adminId,
        reviewedAt: now,
        rejectReason: null,
        hiddenByAdmin: false,
        hiddenReason: null,
      },
      transaction,
    );

    await markRoomListed(listing.roomId, transaction);

    await recordActivity(
      {
        userId: adminId,
        actionType: 'listing.approve',
        entityType: 'listing',
        entityId: listingId,
        description: `Duyệt tin đăng ${listing.title}.`,
        oldData: { status: listing.status },
        newData: { status: 'published', publishedAt: now, expiresAt },
        context,
      },
      { transaction },
    );

    await createNotification(
      {
        userId: listing.userId,
        title: 'Tin đăng đã được duyệt',
        message: `Tin đăng "${listing.title}" đã được duyệt và hiển thị công khai.`,
        type: 'system',
        relatedType: 'listing',
        relatedId: listingId,
      },
      transaction,
    );

    const row = await repository.getListing(listingId, transaction);
    if (row === null) throw appError('LISTING_NOT_FOUND');
    return row;
  });

  void bumpPublicCatalogCache();
  return detailOf(updated);
};

export const rejectListing = async (
  adminId: number,
  listingId: number,
  reason: string,
  context?: RequestContext,
) => {
  const normalizedReason = reason.trim();
  const updated = await withTransactionRetry(async (transaction) => {
    const listing = await repository.getListingForUpdate(listingId, transaction);
    if (listing === null) throw appError('LISTING_NOT_FOUND');
    if (listing.status !== 'pending_review') throw appError('LISTING_INVALID_STATE');

    await repository.saveListing(
      listingId,
      {
        status: 'rejected',
        rejectReason: normalizedReason,
        reviewedBy: adminId,
        reviewedAt: new Date(),
        hiddenByAdmin: false,
        hiddenReason: null,
      },
      transaction,
    );

    await recordActivity(
      {
        userId: adminId,
        actionType: 'listing.reject',
        entityType: 'listing',
        entityId: listingId,
        description: `Từ chối tin đăng ${listing.title}.`,
        oldData: { status: listing.status },
        newData: { status: 'rejected', rejectReason: normalizedReason },
        context,
      },
      { transaction },
    );

    await createNotification(
      {
        userId: listing.userId,
        title: 'Tin đăng bị từ chối',
        message: `Tin đăng "${listing.title}" bị từ chối. Lý do: ${normalizedReason}`,
        type: 'system',
        relatedType: 'listing',
        relatedId: listingId,
      },
      transaction,
    );

    const row = await repository.getListing(listingId, transaction);
    if (row === null) throw appError('LISTING_NOT_FOUND');
    return row;
  });

  void bumpPublicCatalogCache();
  return detailOf(updated);
};

const toPublicCard = async (
  row: PublicListingRow,
  primaryUrls: Map<number, string>,
) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  category: row.category,
  price: row.price,
  depositAmount: row.depositAmount,
  area: row.area,
  location: {
    provinceName: row.provinceName,
    districtName: row.districtName,
    wardName: row.wardName,
    address: row.address,
  },
  tier: row.tier,
  status: row.status,
  expired: row.isExpired === true || Number(row.isExpired) === 1,
  publishedAt: row.publishedAt,
  expiresAt: row.expiresAt,
  viewCount: Number(row.viewCount),
  primaryImageUrl:
    row.primaryMediaId === null ? null : primaryUrls.get(row.primaryMediaId) ?? null,
});

export const searchPublicListings = async (query: PublicListingSearchQuery) => {
  const result = await repository.searchPublicListings(
    query,
    env.public.includePartiallyRented,
  );

  const primaryIds = result.rows
    .map((row) => row.primaryMediaId)
    .filter((id): id is number => id !== null);
  const primaryUrls = await resolveMediaUrls(primaryIds);

  return {
    items: await Promise.all(result.rows.map((row) => toPublicCard(row, primaryUrls))),
    pagination: {
      page: query.page,
      limit: query.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / query.limit),
    },
  };
};

export const getSimilarPublicListings = async (
  slug: string,
  page: number,
  limit: number,
) => {
  const base = await repository.getPublicListingBySlug(
    slug,
    env.public.includePartiallyRented,
  );
  if (base === null) throw appError('LISTING_NOT_FOUND');

  const result = await repository.findSimilarListings(
    {
      id: base.id,
      category: base.category,
      provinceName: base.provinceName,
      districtName: base.districtName,
      wardName: base.wardName,
      price: base.price,
      area: base.area,
    },
    page,
    limit,
    env.public.includePartiallyRented,
  );

  const primaryIds = result.rows
    .map((row) => row.primaryMediaId)
    .filter((id): id is number => id !== null);
  const primaryUrls = await resolveMediaUrls(primaryIds);

  return {
    items: await Promise.all(result.rows.map((row) => toPublicCard(row, primaryUrls))),
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.max(1, Math.ceil(result.total / limit)),
    },
  };
};

export const getPublicListingDetail = async (
  slug: string,
  viewerId: number | undefined,
) => {
  const row = await repository.getPublicListingBySlug(
    slug,
    env.public.includePartiallyRented,
  );
  if (row === null) throw appError('LISTING_NOT_FOUND');

  const [images, amenities, isFavorite, reviewSummary] = await Promise.all([
    repository.listListingImages(row.id),
    repository.listListingAmenities(row.id),
    viewerId === undefined
      ? Promise.resolve(false)
      : repository.findListingFavorite(viewerId, row.id).then((item) => item !== null),
    getHouseReviewSummary(row.effectiveHouseId ?? null),
  ]);

  const urls = await resolveMediaUrls(images.map((image) => image.mediaId));
  const expired = row.isExpired === true || Number(row.isExpired) === 1;

  void repository.incrementListingView(row.id);

  return {
    listing: {
      id: row.id,
      slug: row.slug,
      title: row.title,
      category: row.category,
      description: row.description,
      price: row.price,
      depositAmount: row.depositAmount,
      area: row.area,
      location: {
        provinceName: row.provinceName,
        districtName: row.districtName,
        wardName: row.wardName,
        address: row.address,
        latitude: row.latitude ?? null,
        longitude: row.longitude ?? null,
      },
      contact: {
        name: expired ? null : (row.contactName ?? null),
        phone: expired ? null : (row.contactPhone ?? null),
      },
      tier: row.tier,
      status: row.status,
      expired,
      expiredWarning: expired
        ? 'Tin đăng này đã hết hạn. Thông tin có thể không còn chính xác.'
        : null,
      publishedAt: row.publishedAt,
      expiresAt: row.expiresAt,
      viewCount: Number(row.viewCount) + 1,
      isFavorite,
    },
    room:
      row.roomId === null || row.roomId === undefined
        ? null
        : {
            id: row.roomId,
            roomNumber: row.roomNumber ?? '',
            floor: row.roomFloor ?? null,
            status: row.roomStatus ?? 'available',
            maxPeople: row.roomMaxPeople ?? 0,
            currentPeople: row.roomCurrentPeople ?? 0,
            houseId: row.houseId ?? null,
            houseName: row.houseName ?? '',
            houseSlug: row.houseSlug ?? '',
            allowDirectPayment:
              row.allowDirectPayment === true || Number(row.allowDirectPayment) === 1,
          },
    images: images.map((image) => ({
      id: image.id,
      mediaId: image.mediaId,
      isPrimary: Boolean(image.isPrimary),
      sortOrder: image.sortOrder,
      url: urls.get(image.mediaId) ?? null,
    })),
    amenities: amenities.map((amenity) => ({
      id: amenity.id,
      name: amenity.name,
      icon: amenity.icon,
    })),
    reviewSummary,
  };
};

export const listFavoriteListings = async (userId: number) => {
  const rows = await repository.listFavoriteListings(
    userId,
    env.public.includePartiallyRented,
  );
  const primaryIds = rows
    .map((row) => row.primaryMediaId)
    .filter((id): id is number => id !== null);
  const primaryUrls = await resolveMediaUrls(primaryIds);

  return {
    listings: await Promise.all(rows.map((row) => toPublicCard(row, primaryUrls))),
  };
};

export const listListingSources = async (userId: number) => {
  const [houses, rooms] = await Promise.all([
    repository.listMyListingSourceHouses(userId),
    repository.listMyListingSourceRooms(userId),
  ]);
  const roomAmenities = await repository.listRoomAmenitiesForSource(
    rooms.map((room) => room.id),
  );

  return {
    houses: houses.map((house) => ({
      ...house,
      rooms: rooms
        .filter((room) => room.houseId === house.id)
        .map((room) => ({
          id: room.id,
          roomNumber: room.roomNumber,
          floor: room.floor,
          priceRoom: room.priceRoom,
          depositAmount: room.depositAmount,
          area: room.area,
          maxPeople: room.maxPeople,
          currentPeople: room.currentPeople,
          status: room.status,
          propertyType: room.propertyType,
          amenities: roomAmenities
            .filter((amenity) => Number(amenity.roomId) === room.id)
            .map((amenity) => ({ id: amenity.id, name: amenity.name, icon: amenity.icon })),
        })),
    })),
  };
};

export const listAllPackages = async (): Promise<ListingPackageAttributes[]> =>
  repository.listAllPackages();

export const getListingOrder = async (orderCode: string) =>
  repository.getOrderByCode(orderCode);

export const submitListing = async (userId: number, listingId: number) => {
  const listing = await repository.getListing(listingId);
  if (listing === null) throw appError('LISTING_NOT_FOUND');
  if (listing.userId !== userId) throw appError('FORBIDDEN');
  if (listing.hiddenByAdmin) {
    throw appError('FORBIDDEN', { details: { reason: 'listing_hidden_by_admin' } });
  }
  if (listing.status !== 'draft' && listing.status !== 'rejected') {
    throw appError('LISTING_INVALID_STATE');
  }
  if (listing.packageId === null) {
    throw appError('LISTING_INVALID_STATE', {
      message: 'Tin đăng cần được thanh toán trước khi gửi duyệt.',
    });
  }

  const paidOrder = await repository.findSuccessfulOrderByListing(listingId);
  if (
    paidOrder === null ||
    paidOrder.packageId !== listing.packageId ||
    paidOrder.tier !== listing.tier
  ) {
    throw appError('LISTING_INVALID_STATE', {
      message: 'Tin đăng cần được thanh toán trước khi gửi duyệt.',
    });
  }

  const pkg = await repository.getPackage(listing.packageId);
  const now = new Date();
  const publishNow =
    listing.tier === 'vip' && (await canAutoPublishVipListing(listing));
  const durationDays = pkg?.durationDays ?? paidOrder.durationDays;

  const nextStatus: ListingStatus = publishNow ? 'published' : 'pending_review';

  await repository.saveListing(listingId, {
    status: nextStatus,
    publishedAt: publishNow ? (listing.publishedAt ?? now) : listing.publishedAt,
    expiresAt: publishNow
      ? new Date(now.getTime() + durationDays * DAY_MS)
      : listing.expiresAt,
    rejectReason: null,
  });

  if (publishNow) await markRoomListed(listing.roomId);

  const updated = await repository.getListing(listingId);
  if (updated === null) throw appError('LISTING_NOT_FOUND');
  void bumpPublicCatalogCache();
  return detailOf(updated);
};

export const adminHideListing = async (
  adminId: number,
  listingId: number,
  reason?: string | null,
  context?: RequestContext,
) => {
  const updated = await withTransactionRetry(async (transaction) => {
    const listing = await repository.getListingForUpdate(listingId, transaction);
    if (listing === null) throw appError('LISTING_NOT_FOUND');
    if (listing.status !== 'published' && listing.status !== 'expired') {
      throw appError('LISTING_INVALID_STATE');
    }

    const normalizedReason = reason?.trim() || null;

    await repository.saveListing(
      listingId,
      {
        status: 'hidden',
        hiddenByAdmin: true,
        hiddenReason: normalizedReason,
        reviewedBy: adminId,
        reviewedAt: new Date(),
      },
      transaction,
    );

    await recordActivity(
      {
        userId: adminId,
        actionType: 'listing.admin_hide',
        entityType: 'listing',
        entityId: listingId,
        description: `Quản trị viên ẩn tin đăng ${listing.title}.`,
        oldData: { status: listing.status, hiddenByAdmin: listing.hiddenByAdmin },
        newData: {
          status: 'hidden',
          hiddenByAdmin: true,
          hiddenReason: normalizedReason,
        },
        context,
      },
      { transaction },
    );

    await createNotification(
      {
        userId: listing.userId,
        title: 'Tin đăng đã bị ẩn',
        message:
          normalizedReason === null
            ? `Tin đăng "${listing.title}" đã bị quản trị viên ẩn.`
            : `Tin đăng "${listing.title}" đã bị quản trị viên ẩn. Lý do: ${normalizedReason}`,
        type: 'system',
        relatedType: 'listing',
        relatedId: listingId,
      },
      transaction,
    );

    const row = await repository.getListing(listingId, transaction);
    if (row === null) throw appError('LISTING_NOT_FOUND');
    return row;
  });

  void bumpPublicCatalogCache();
  return detailOf(updated);
};

export const adminRestoreListing = async (
  adminId: number,
  listingId: number,
  context?: RequestContext,
) => {
  const updated = await withTransactionRetry(async (transaction) => {
    const listing = await repository.getListingForUpdate(listingId, transaction);
    if (listing === null) throw appError('LISTING_NOT_FOUND');
    if (listing.status !== 'hidden' || !listing.hiddenByAdmin) {
      throw appError('LISTING_INVALID_STATE');
    }

    const now = new Date();
    const stillValid =
      listing.expiresAt !== null && new Date(listing.expiresAt).getTime() > now.getTime();
    const nextStatus: ListingStatus = stillValid ? 'published' : 'expired';

    await repository.saveListing(
      listingId,
      {
        status: nextStatus,
        hiddenByAdmin: false,
        hiddenReason: null,
        publishedAt:
          nextStatus === 'published' ? (listing.publishedAt ?? now) : listing.publishedAt,
      },
      transaction,
    );

    if (nextStatus === 'published') await markRoomListed(listing.roomId, transaction);

    await recordActivity(
      {
        userId: adminId,
        actionType: 'listing.admin_restore',
        entityType: 'listing',
        entityId: listingId,
        description: `Quản trị viên bỏ ẩn tin đăng ${listing.title}.`,
        oldData: {
          status: listing.status,
          hiddenByAdmin: true,
          hiddenReason: listing.hiddenReason,
        },
        newData: { status: nextStatus, hiddenByAdmin: false, hiddenReason: null },
        context,
      },
      { transaction },
    );

    await createNotification(
      {
        userId: listing.userId,
        title: 'Tin đăng đã được bỏ ẩn',
        message:
          nextStatus === 'published'
            ? `Tin đăng "${listing.title}" đã được quản trị viên hiển thị lại.`
            : `Tin đăng "${listing.title}" đã được bỏ ẩn nhưng đã hết hạn.`,
        type: 'system',
        relatedType: 'listing',
        relatedId: listingId,
      },
      transaction,
    );

    const row = await repository.getListing(listingId, transaction);
    if (row === null) throw appError('LISTING_NOT_FOUND');
    return row;
  });

  void bumpPublicCatalogCache();
  return detailOf(updated);
};

type AdminOrderRow = ListingOrderInstance & {
  listing?: { id: number; title: string; slug: string; status: string } | null;
  package?: { id: number; code: string; name: string; tier: string } | null;
  buyer?: { id: number; fullName: string; phone: string | null; email: string | null } | null;
};

const serializeAdminOrder = (order: AdminOrderRow) => {
  const included = order as unknown as {
    listing?: { id: number; title: string; slug: string; status: string } | null;
    package?: { id: number; code: string; name: string; tier: string } | null;
    buyer?: { id: number; fullName: string; phone: string | null; email: string | null } | null;
  };

  return {
    ...serializeOrder(order),
    userId: order.userId,
    listing: included.listing ?? null,
    package: included.package ?? null,
    buyer: included.buyer ?? null,
  };
};

export const listAdminOrders = async (query: ListAdminOrdersQuery) => {
  const result = await repository.listAdminOrders(query);
  return {
    items: result.rows.map((row) => serializeAdminOrder(row as unknown as AdminOrderRow)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / query.limit),
    },
  };
};

export const reconcilePendingOrders = async (): Promise<{
  confirmed: number;
  failed: number;
  skipped: number;
}> => {
  const orders = await repository.listPendingOrdersPastExpiry(50);

  let confirmed = 0;
  let failed = 0;
  let skipped = 0;

  for (const order of orders) {
    if (!isQueryConfigured()) {
      await applyOrderFailure(order.orderCode, '0');
      failed += 1;
      continue;
    }

    try {
      const result = await queryTransaction({
        txnRef: order.orderCode,
        transactionDate: order.createdAt,
        ipAddress: '127.0.0.1',
      });

      if (
        result.responseCode === '00' &&
        result.transactionStatus === '00' &&
        amountMatches(result.amount, order.totalAmount)
      ) {
        const applied = await applyOrderSuccess(
          order.orderCode,
          result.transactionNo ?? '0',
        );
        if (applied) confirmed += 1;
        else skipped += 1;
      } else {
        await applyOrderFailure(order.orderCode, result.transactionNo ?? '0');
        failed += 1;
      }
    } catch {
      skipped += 1;
    }
  }

  return { confirmed, failed, skipped };
};
