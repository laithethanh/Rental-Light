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
import { logger } from '../utils/logger';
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
const ORDER_TTL_MS = env.payment.vnpay.expireMinutes * 60 * 1000;
const RECONCILE_GRACE_MS = 10 * 60 * 1000;
const RETURN_QUERY_THROTTLE_MS = 5000;
const returnQueryAttempts = new Map<string, number>();

const shouldThrottleReturnQuery = (code: string): boolean => {
  const now = Date.now();

  if (returnQueryAttempts.size > 1000) {
    for (const [attemptCode, attemptedAt] of returnQueryAttempts) {
      if (now - attemptedAt >= RETURN_QUERY_THROTTLE_MS) {
        returnQueryAttempts.delete(attemptCode);
      }
    }
  }

  const previous = returnQueryAttempts.get(code);
  if (previous !== undefined && now - previous < RETURN_QUERY_THROTTLE_MS) {
    return true;
  }

  returnQueryAttempts.set(code, now);
  return false;
};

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
  overpaidAt: order.overpaidAt,
  overpaidReason: order.overpaidReason,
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

const resolveListingReturnUrl = (clientApp?: string | null): string | undefined =>
  clientApp?.trim().toLowerCase() === 'landlord'
    ? `${env.public.landlordWebBaseUrl}/listings/payment-result`
    : undefined;

const buildOrderPaymentUrl = (
  order: ListingOrderInstance,
  ipAddress: string,
  clientApp?: string | null,
): string | null => {
  const runtime = getRuntimeSettings();

  if (
    order.status !== 'pending' ||
    order.expiresAt === null ||
    new Date(order.expiresAt).getTime() <= Date.now() ||
    order.provider !== runtime.paymentProvider ||
    runtime.currency !== 'VND' ||
    runtime.paymentProvider !== 'vnpay' ||
    !isVnpayConfigured()
  ) {
    return null;
  }

  return buildPaymentUrl({
    orderCode: order.orderCode,
    totalAmount: order.totalAmount,
    orderInfo: `Thanh toan tin dang ${order.orderCode}`,
    ipAddress,
    returnUrl: resolveListingReturnUrl(clientApp),
    createDate: order.createdAt,
    expireDate: new Date(order.expiresAt),
  });
};

const buildOrderResponse = (
  order: ListingOrderInstance,
  ipAddress: string,
  clientApp?: string | null,
) => ({
  order: serializeOrder(order),
  paymentUrl: buildOrderPaymentUrl(order, ipAddress, clientApp),
});

export const createListingOrder = async (input: {
  userId: number;
  listingId: number;
  packageId: number;
  type?: 'new' | 'renew' | 'boost';
  idempotencyKey: string;
  ipAddress: string;
  clientApp?: string | null;
}) => {
  const orderType = input.type ?? 'new';
  const isAllowedListingStatus = (status: string): boolean => {
    if (orderType === 'boost') return status === 'published';
    if (status === 'pending_payment') return true;
    if (orderType === 'renew' && status === 'published') return true;
    return ACTIVE_LIKE_STATUSES.includes(status as (typeof ACTIVE_LIKE_STATUSES)[number]);
  };
  const existing = await repository.getOrderByIdempotencyKey(input.idempotencyKey);
  if (existing !== null) {
    if (
      existing.listingId !== input.listingId ||
      existing.userId !== input.userId ||
      existing.orderType !== orderType
    ) {
      throw appError('IDEMPOTENCY_KEY_REUSED');
    }
    return buildOrderResponse(existing, input.ipAddress, input.clientApp);
  }

  const listing = await repository.getListing(input.listingId);
  if (listing === null) throw appError('LISTING_NOT_FOUND');
  if (listing.userId !== input.userId) throw appError('FORBIDDEN');
  if (listing.hiddenByAdmin) {
    throw appError('FORBIDDEN', { details: { reason: 'listing_hidden_by_admin' } });
  }
  if (!isAllowedListingStatus(listing.status)) throw appError('LISTING_INVALID_STATE');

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

      const now = new Date();
      const pending = await repository.getPendingOrderByListing(
        lockedListing.id,
        orderType,
        transaction,
        true,
      );
      const expectedTotal = toMoney(totalAmount.toFixed(2));
      const reusable =
        pending !== null &&
        pending.expiresAt !== null &&
        new Date(pending.expiresAt).getTime() > now.getTime() &&
        pending.provider === runtime.paymentProvider &&
        pending.packageId === pkg.id &&
        pending.totalAmount === expectedTotal;

      if (reusable) {
        if (!isAllowedListingStatus(lockedListing.status)) {
          throw appError('LISTING_INVALID_STATE');
        }
        return pending;
      }

      let effectiveStatus = lockedListing.status;

      if (pending !== null) {
        await pending.update({ status: 'failed' }, { transaction });
        if (effectiveStatus === 'pending_payment') {
          const stillExpired =
            lockedListing.expiresAt !== null &&
            new Date(lockedListing.expiresAt).getTime() <= now.getTime();
          const restoredStatus = stillExpired ? 'expired' : 'draft';
          await repository.updateListingStatusIf(
            lockedListing.id,
            ['pending_payment'],
            restoredStatus,
            { packageId: null, tier: 'normal' },
            transaction,
          );
          effectiveStatus = restoredStatus;
        }
      }

      if (!isAllowedListingStatus(effectiveStatus)) {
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
          totalAmount: expectedTotal,
          provider: runtime.paymentProvider,
          idempotencyKey: input.idempotencyKey,
          expiresAt: new Date(now.getTime() + ORDER_TTL_MS),
        },
        transaction,
      );

      if (
        orderType !== 'boost' &&
        !(orderType === 'renew' && effectiveStatus === 'published')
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
      if (raced !== null) {
        if (
          raced.listingId !== input.listingId ||
          raced.userId !== input.userId ||
          raced.orderType !== orderType
        ) {
          throw appError('IDEMPOTENCY_KEY_REUSED');
        }
        return buildOrderResponse(raced, input.ipAddress, input.clientApp);
      }

      const pending = await repository.getPendingOrderByListing(input.listingId, orderType);
      if (pending !== null) {
        return buildOrderResponse(pending, input.ipAddress, input.clientApp);
      }

      throw error;
    }

    throw error;
  }

  return buildOrderResponse(created, input.ipAddress, input.clientApp);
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

type OrderFailureOutcome = 'missing' | 'already' | 'pending_failed' | 'ignored';
type OrderSuccessOutcome = 'missing' | 'already' | 'ignored' | 'overpaid' | 'success';

const applyOrderFailure = async (
  orderCode: string,
  gatewayTxnId: string,
  reason = 'gateway_response',
): Promise<OrderFailureOutcome> => {
  const outcome = await withTransactionRetry(
    async (transaction): Promise<OrderFailureOutcome> => {
      const locked = await repository.getOrderByCodeForUpdate(orderCode, transaction);
      if (locked === null) return 'missing';
      if (locked.status === 'success') return 'already';
      if (locked.status !== 'pending') return 'ignored';

      await locked.update({ status: 'failed', gatewayTxnId }, { transaction });

      if (locked.orderType !== 'boost') {
        const listing = await repository.getListingForUpdate(locked.listingId, transaction);
        if (listing !== null && listing.status === 'pending_payment') {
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
      }

      await recordActivity(
        {
          userId: null,
          actionType: 'listing_order.payment_failed',
          entityType: 'listing_order',
          entityId: locked.id,
          description: `Ghi nhận thanh toán đơn đăng tin ${locked.orderCode} thất bại.`,
          oldData: { status: 'pending', listingId: locked.listingId },
          newData: { status: 'failed', reason },
        },
        { transaction },
      );

      return 'pending_failed';
    },
  );

  if (outcome === 'pending_failed') void bumpPublicCatalogCache();
  return outcome;
};

const applyOrderSuccess = async (
  orderCode: string,
  gatewayTxnId: string,
  operation: 'handle_ipn' | 'reconcile' | 'return_query',
): Promise<OrderSuccessOutcome> => {
  const outcome = await withTransactionRetry(
    async (transaction): Promise<OrderSuccessOutcome> => {
      const locked = await repository.getOrderByCodeForUpdate(orderCode, transaction);
      if (locked === null) return 'missing';
      if (locked.status === 'success') return 'already';
      if (
        locked.status !== 'pending' &&
        locked.status !== 'failed' &&
        locked.status !== 'canceled'
      ) {
        return 'ignored';
      }

      const previousStatus = locked.status;
      const now = new Date();
      await locked.update(
        { status: 'success', gatewayTxnId, paidAt: now },
        { transaction },
      );

      const markOverpaid = async (reason: string): Promise<'overpaid'> => {
        await locked.update(
          { overpaidAt: now, overpaidReason: reason },
          { transaction },
        );
        await recordActivity(
          {
            userId: null,
            actionType: 'listing_order.payment_overpaid',
            entityType: 'listing_order',
            entityId: locked.id,
            description: `Ghi nhận thanh toán thừa cho đơn đăng tin ${locked.orderCode}.`,
            oldData: { status: previousStatus, listingId: locked.listingId },
            newData: { status: 'success', overpaidReason: reason },
          },
          { transaction },
        );
        logger.warn('listing_order_overpaid', {
          provider: 'vnpay',
          operation,
          reason,
        });
        return 'overpaid';
      };

      if (
        await repository.hasNewerSuccessfulOrder(
          locked.listingId,
          locked.orderType,
          locked.id,
          transaction,
        )
      ) {
        return markOverpaid('newer_order_succeeded');
      }

      const listing = await repository.getListingForUpdate(locked.listingId, transaction);
      if (listing === null) return markOverpaid('listing_missing');
      if (listing.hiddenByAdmin) return markOverpaid('listing_hidden_by_admin');

      const finishSuccess = async (): Promise<'success'> => {
        await repository.cancelOtherPendingOrders(
          locked.listingId,
          locked.orderType,
          locked.id,
          transaction,
        );
        await recordActivity(
          {
            userId: null,
            actionType: 'listing_order.payment_confirmed',
            entityType: 'listing_order',
            entityId: locked.id,
            description: `Xác nhận thanh toán đơn đăng tin ${locked.orderCode}.`,
            oldData: {
              status: previousStatus,
              listingStatus: listing.status,
            },
            newData: {
              status: 'success',
              listingId: locked.listingId,
              orderType: locked.orderType,
              packageId: locked.packageId,
            },
          },
          { transaction },
        );
        return 'success';
      };

      const pkg = await repository.getPackage(locked.packageId, transaction);
      const durationDays = pkg?.durationDays ?? locked.durationDays;

      if (locked.orderType === 'boost') {
        if (listing.status !== 'published') {
          return markOverpaid('listing_state_conflict');
        }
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
        return finishSuccess();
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
        ? ['pending_payment', 'published', ...ACTIVE_LIKE_STATUSES]
        : ['pending_payment', ...ACTIVE_LIKE_STATUSES];

      if (!fromStatuses.includes(listing.status as ListingStatus)) {
        return markOverpaid('listing_state_conflict');
      }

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

      if (affected === 0) {
        return markOverpaid('listing_state_conflict');
      }

      if (publishVip && !isPublishedRenewal) {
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

      return finishSuccess();
    },
  );

  if (outcome === 'success' || outcome === 'overpaid') void bumpPublicCatalogCache();
  return outcome;
};

export const handleVnpayIpn = async (
  query: Record<string, unknown>,
): Promise<IpnResult> => {
  if (!verifyReturnSignature(query)) {
    return { RspCode: '97', Message: 'Invalid signature' };
  }

  const orderCode = readQueryString(query, 'vnp_TxnRef');
  const responseCode = readQueryString(query, 'vnp_ResponseCode');
  const transactionStatus = readQueryString(query, 'vnp_TransactionStatus');
  const transactionNo = readQueryString(query, 'vnp_TransactionNo') ?? '0';
  const vnpAmount = readQueryString(query, 'vnp_Amount');

  if (orderCode === null || responseCode === null) {
    return { RspCode: '99', Message: 'Missing parameters' };
  }

  if (responseCode === '00' && transactionStatus !== '00') {
    return { RspCode: '99', Message: 'Invalid transaction status' };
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
    if (responseCode !== '00') {
      return order.status === 'success'
        ? { RspCode: '02', Message: 'Order already confirmed' }
        : { RspCode: '00', Message: 'Confirm Success' };
    }

    if (order.status === 'success') {
      return { RspCode: '02', Message: 'Order already confirmed' };
    }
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
      // Concurrent duplicate: the unique key already recorded it.
    }
  }

  const markProcessed = async (): Promise<void> => {
    const currentEvent =
      existingEvent ?? (await repository.findWebhookEvent('vnpay', eventId));
    if (currentEvent !== null && currentEvent.status !== 'processed') {
      await repository.markWebhookProcessed(currentEvent.id);
    }
  };

  if (responseCode !== '00') {
    const outcome = await applyOrderFailure(
      orderCode,
      transactionNo,
      'gateway_response',
    );

    await markProcessed();

    if (outcome === 'already') {
      return { RspCode: '02', Message: 'Order already confirmed' };
    }

    return { RspCode: '00', Message: 'Confirm Success' };
  }

  const outcome = await applyOrderSuccess(orderCode, transactionNo, 'handle_ipn');

  await markProcessed();

  if (outcome === 'missing') {
    return { RspCode: '01', Message: 'Order not found' };
  }
  if (outcome === 'already' || outcome === 'overpaid') {
    return { RspCode: '02', Message: 'Order already confirmed' };
  }
  if (outcome === 'ignored') {
    return { RspCode: '99', Message: 'Invalid order state' };
  }

  return { RspCode: '00', Message: 'Confirm Success' };
};

export const handleVnpayReturn = async (
  query: Record<string, unknown>,
  ipAddress = '127.0.0.1',
) => {
  const valid = verifyReturnSignature(query);

  if (!valid) {
    return { valid: false, orderCode: null, status: null, success: false };
  }

  const orderCode = readQueryString(query, 'vnp_TxnRef');

  if (orderCode === null) {
    return { valid: true, orderCode: null, status: null, success: false };
  }

  const responseCode = readQueryString(query, 'vnp_ResponseCode');
  const transactionNo = readQueryString(query, 'vnp_TransactionNo') ?? '0';
  let order = await repository.getOrderByCode(orderCode);

  if (order === null) {
    return { valid: true, orderCode: null, status: null, success: false };
  }

  if (order.status === 'pending' && responseCode !== null && responseCode !== '00') {
    await applyOrderFailure(order.orderCode, transactionNo, 'return_response_code');
  } else if (
    order.status === 'pending' &&
    responseCode === '00' &&
    isQueryConfigured() &&
    !shouldThrottleReturnQuery(order.orderCode)
  ) {
    try {
      const result = await queryTransaction({
        txnRef: order.orderCode,
        transactionDate: new Date(order.createdAt),
        ipAddress,
      });

      if (
        result.responseCode === '00' &&
        result.transactionStatus === '00' &&
        amountMatches(result.amount, order.totalAmount)
      ) {
        await applyOrderSuccess(
          order.orderCode,
          result.transactionNo ?? '0',
          'return_query',
        );
      }
    } catch {
      // Keep pending for IPN/reconciler when the gateway query is unavailable.
    }
  }

  const latest = (await repository.getOrderByCode(orderCode)) ?? order;

  return {
    valid: true,
    orderCode: latest.orderCode,
    status: latest.status,
    success: responseCode === '00' && latest.status === 'success',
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

const isPastReconcileGrace = (order: ListingOrderInstance): boolean =>
  order.expiresAt !== null &&
  new Date(order.expiresAt).getTime() + RECONCILE_GRACE_MS <= Date.now();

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
      const outcome = await applyOrderFailure(
        order.orderCode,
        '0',
        'reconcile_unconfigured',
      );
      if (outcome === 'pending_failed') failed += 1;
      else skipped += 1;
      continue;
    }

    const pastGrace = isPastReconcileGrace(order);

    try {
      const result = await queryTransaction({
        txnRef: order.orderCode,
        transactionDate: order.createdAt,
        ipAddress: '127.0.0.1',
      });

      if (result.responseCode === '00' && result.transactionStatus === '00') {
        if (!amountMatches(result.amount, order.totalAmount)) {
          logger.warn('listing_order_query_amount_mismatch', {
            provider: 'vnpay',
            operation: 'reconcile',
            reason: 'amount_mismatch',
          });
          if (pastGrace) {
            const outcome = await applyOrderFailure(
              order.orderCode,
              result.transactionNo ?? '0',
              'reconcile_amount_mismatch',
            );
            if (outcome === 'pending_failed') failed += 1;
            else skipped += 1;
          } else {
            skipped += 1;
          }
          continue;
        }

        const outcome = await applyOrderSuccess(
          order.orderCode,
          result.transactionNo ?? '0',
          'reconcile',
        );
        if (outcome === 'success') confirmed += 1;
        else skipped += 1;
        continue;
      }

      const definitiveFailure =
        result.responseCode === '91' ||
        (result.responseCode === '00' &&
          result.transactionStatus !== null &&
          result.transactionStatus !== '00' &&
          result.transactionStatus !== '01');

      if (definitiveFailure) {
        const outcome = await applyOrderFailure(
          order.orderCode,
          result.transactionNo ?? '0',
          'reconcile_gateway_failed',
        );
        if (outcome === 'pending_failed') failed += 1;
        else skipped += 1;
      } else if (pastGrace) {
        const outcome = await applyOrderFailure(
          order.orderCode,
          '0',
          'reconcile_expired',
        );
        if (outcome === 'pending_failed') failed += 1;
        else skipped += 1;
      } else {
        skipped += 1;
      }
    } catch {
      if (pastGrace) {
        const outcome = await applyOrderFailure(
          order.orderCode,
          '0',
          'reconcile_query_failed',
        );
        if (outcome === 'pending_failed') failed += 1;
        else skipped += 1;
      } else {
        skipped += 1;
      }
    }
  }

  return { confirmed, failed, skipped };
};
