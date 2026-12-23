import Decimal from 'decimal.js';
import { Op, UniqueConstraintError } from 'sequelize';
import type { RequestContext } from './session.service';
import {
  BankAccount,
  Contract,
  Deposit,
  House,
  HouseImage,
  LandlordProfile,
  MediaAsset,
  RentalRequest,
  Room,
  RoomAmenity,
  RoomAsset,
  RoomImage,
  RoomService,
  Service,
  ServicePriceHistory,
  User,
} from '../models';
import type {
  HouseAttributes,
  HouseCreationAttributes,
  HouseImageAttributes,
  HouseImageCreationAttributes,
  RoomAttributes,
  RoomCreationAttributes,
  RoomImageAttributes,
  RoomImageCreationAttributes,
  ServiceAttributes,
  ServiceCreationAttributes,
  UserAttributes,
} from '../models';
import type { ModelInstance } from '../models/types';
import * as repository from '../repositories/property.repository';
import { attachMedia } from './media/mediaAttachment.service';
import { queueMediaDeletion, resolveMediaUrls } from './media/media.service';
import { recordActivity } from './activityLog.service';
import { createNotification } from './notification.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import { syncSubscriptions } from './subscription.service';
import { withTransactionRetry } from '../utils/transaction';
import { nowInVietnam } from '../utils/dateTime';
import { logger } from '../utils/logger';
import { appError } from '../utils/AppError';
import type {
  CreateHouseInput,
  CreateRoomAssetInput,
  CreateRoomInput,
  CreateServiceInput,
  ListHousesQuery,
  ListRoomsQuery,
  ListServicesQuery,
  UpdateHouseInput,
  UpdateHousePaymentSettingsInput,
  UpdateImageInput,
  UpdateRoomAssetInput,
  UpdateRoomInput,
  UpdateRoomStatusInput,
  UpdateServiceInput,
  ReplaceRoomServicesInput,
  CreateServicePriceInput,
} from '../validators/property.validator';

const plain = <T>(value: unknown): T => {
  const candidate = value as { get?: (options: { plain: true }) => unknown };
  return (typeof candidate?.get === 'function' ? candidate.get({ plain: true }) : value) as T;
};

const today = (): string => {
  const { year, month, day } = nowInVietnam();
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const syncHouseSubscriptionBestEffort = async (houseId: number): Promise<void> => {
  try {
    await syncSubscriptions(houseId);
  } catch (error) {
    logger.error('subscription_property_sync_failed', {
      operation: 'property_subscription_sync',
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
  }
};

const isPositiveFiniteDecimal = (value: string): boolean => {
  try {
    const decimal = new Decimal(value);
    return decimal.isFinite() && decimal.greaterThan(0);
  } catch {
    return false;
  }
};

const validateBankAccount = async (userId: number, accountId: number | null | undefined, transaction?: import('sequelize').Transaction) => {
  if (accountId === undefined || accountId === null) return;
  const account = await BankAccount.findOne({
    where: { id: accountId, ownerType: 'landlord', userId, isActive: true },
    ...(transaction === undefined ? {} : { transaction }),
  });
  if (account === null) throw appError('HOUSE_BANK_ACCOUNT_NOT_OWNED');
};

type ContentMutation = { requiresReview: boolean };

const assertHouseContentEditable = (house: repository.HouseInstance, actorId?: number): ContentMutation => {
  if (house.hiddenByAdmin) {
    throw appError('FORBIDDEN', { details: { reason: 'house_hidden_by_admin' } });
  }

  if (actorId !== undefined && actorId !== house.landlordId && house.listingStatus === 'published') {
    throw appError('FORBIDDEN', { details: { reason: 'published_listing_requires_review' } });
  }

  if (house.listingStatus === 'pending_review') {
    throw appError('STATE_CONFLICT', { message: 'Nhà đang chờ duyệt nên chưa thể chỉnh sửa.' });
  }

  if (house.listingStatus === 'published') {
    throw appError('STATE_CONFLICT', {
      message: 'Nhà đang được hiển thị nên chưa thể chỉnh sửa nội dung.',
    });
  }

  return { requiresReview: house.listingStatus === 'hidden' };
};

const resetHouseForReviewIfNeeded = async (
  house: repository.HouseInstance,
  mutation: ContentMutation,
  transaction: import('sequelize').Transaction,
): Promise<void> => {
  if (!mutation.requiresReview) return;
  await house.update({ listingStatus: 'draft' }, { transaction });
};

const assertHouseReadyForReview = async (
  house: repository.HouseInstance,
  transaction: import('sequelize').Transaction,
): Promise<void> => {
  const [primaryImage, roomsCount] = await Promise.all([
    HouseImage.findOne({ where: { houseId: house.id, isPrimary: true }, transaction }),
    Room.count({ where: { houseId: house.id }, transaction }),
  ]);
  const hasValidBankAccount =
    house.defaultBankAccountId === null
      ? false
      : (await BankAccount.findOne({
          where: {
            id: house.defaultBankAccountId,
            ownerType: 'landlord',
            userId: house.landlordId,
            isActive: true,
          },
          transaction,
        })) !== null;

  const missing: string[] = [];
  if (!house.description?.trim()) missing.push('description');
  if (!house.address?.trim()) missing.push('address');
  if (house.latitude === null || house.longitude === null) missing.push('coordinates');
  if (primaryImage === null) missing.push('primaryImage');
  if (roomsCount === 0) missing.push('room');
  if (!house.allowDirectPayment) missing.push('paymentMode');
  if (house.allowDirectPayment && !hasValidBankAccount) missing.push('defaultBankAccountId');

  if (missing.length > 0) {
    throw appError('LISTING_NOT_SUBMITTABLE', { details: { missing } });
  }
};

const loadRoomForContentMutation = async (
  roomId: number,
  actorId: number | undefined,
  transaction: import('sequelize').Transaction,
): Promise<repository.RoomInstance> => {
  const room = await repository.getRoom(roomId, transaction);
  if (room === null) throw appError('ROOM_NOT_FOUND');
  const house = await repository.getHouse(room.houseId, transaction);
  if (house === null) throw appError('HOUSE_NOT_FOUND');
  const mutation = assertHouseContentEditable(house, actorId);
  await resetHouseForReviewIfNeeded(house, mutation, transaction);
  return room;
};

const toImages = async <T extends { id: number; mediaId: number; isPrimary: boolean; sortOrder: number }>(images: T[]) => {
  const rows = images.map((image) => plain<T>(image));
  const urls = await resolveMediaUrls(rows.map((image) => image.mediaId));
  return rows.map((image) => ({ ...image, url: urls.get(image.mediaId) ?? null }));
};

export const listLandlordHouses = async (userId: number, query: ListHousesQuery) => {
  const result = await repository.listHouses(userId, query);
  return { houses: result.rows.map((row) => plain<Record<string, unknown>>(row)), total: result.total };
};

export const createHouse = async (userId: number, input: CreateHouseInput, context: RequestContext) => {
  await validateBankAccount(userId, input.defaultBankAccountId);

  try {
    const house = await withTransactionRetry(async (transaction) => {
      const created = await House.create(
        { ...input, landlordId: userId, listingStatus: 'draft' },
        { transaction },
      ) as unknown as ModelInstance<HouseAttributes, HouseCreationAttributes>;
      await recordActivity({
        userId,
        actionType: 'house.create',
        entityType: 'house',
        entityId: created.id,
        description: `Tạo nhà ${created.name}.`,
        newData: { name: created.name, slug: created.slug, address: created.address, propertyType: created.propertyType },
        context,
      }, { transaction });
      return created;
    });
    void bumpPublicCatalogCache();
    return plain<Record<string, unknown>>(house);
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw appError('HOUSE_SLUG_TAKEN');
    throw error;
  }
};

export type HouseInstance = ModelInstance<HouseAttributes, HouseCreationAttributes>;

export const getHouseDetail = async (houseId: number) => {
  const house = await repository.getHouse(houseId);
  if (house === null) throw appError('HOUSE_NOT_FOUND');
  const userAttributes = ['id', 'fullName', 'phone', 'email'] as const;
  const [images, roomsCount, servicesCount, landlord, reviewer] = await Promise.all([
    repository.listHouseImages(houseId),
    Room.count({ where: { houseId } }),
    Service.count({ where: { houseId } }),
    User.findByPk(house.landlordId, { attributes: [...userAttributes] }),
    house.reviewedBy === null
      ? Promise.resolve(null)
      : User.findByPk(house.reviewedBy, { attributes: [...userAttributes] }),
  ] as const);
  const landlordRow = landlord as unknown as Pick<UserAttributes, 'id' | 'fullName' | 'phone' | 'email'> | null;
  const reviewerRow = reviewer as unknown as Pick<UserAttributes, 'id' | 'fullName' | 'phone' | 'email'> | null;
  return {
    house: plain<Record<string, unknown>>(house),
    images: await toImages(plain<Array<{ id: number; mediaId: number; isPrimary: boolean; sortOrder: number }>>(images)),
    summary: { roomsCount, servicesCount },
    landlord: landlordRow === null
      ? null
      : {
          id: landlordRow.id,
          fullName: landlordRow.fullName,
          phone: landlordRow.phone,
          email: landlordRow.email,
        },
    reviewer: reviewerRow === null
      ? null
      : {
          id: reviewerRow.id,
          fullName: reviewerRow.fullName,
          phone: reviewerRow.phone,
          email: reviewerRow.email,
        },
  };
};

export const updateHouse = async (
  actorId: number,
  houseId: number,
  input: UpdateHouseInput,
  context: RequestContext,
) => {
  try {
    const updated = await withTransactionRetry(async (transaction) => {
      const house = await repository.getHouseForUpdate(houseId, transaction);
      if (house === null) throw appError('HOUSE_NOT_FOUND');
      const mutation = assertHouseContentEditable(house, actorId);
      const isOwner = actorId === house.landlordId;
      const touchesPayment = input.allowDirectPayment !== undefined ||
        input.defaultBankAccountId !== undefined;
      if (!isOwner && touchesPayment) {
        throw appError('FORBIDDEN', { details: { reason: 'payment_settings_owner_only' } });
      }

      await validateBankAccount(house.landlordId, input.defaultBankAccountId, transaction);

      const propertyTypeChanged =
        input.propertyType !== undefined && input.propertyType !== house.propertyType;
      const oldData = {
        name: house.name,
        slug: house.slug,
        listingStatus: house.listingStatus,
        propertyType: house.propertyType,
      };
      const nextStatus = mutation.requiresReview ? 'draft' : house.listingStatus;
      await house.update({ ...input, listingStatus: nextStatus }, { transaction });
      const syncedRooms = propertyTypeChanged && input.propertyType !== undefined
        ? await repository.updateRoomsPropertyTypeByHouse(houseId, input.propertyType, transaction)
        : 0;
      await recordActivity({
        userId: actorId,
        actionType: 'house.update',
        entityType: 'house',
        entityId: houseId,
        description: `C?p nh?t th�ng tin nh� ${house.name}.`,
        oldData,
        newData: {
          name: house.name,
          slug: house.slug,
          listingStatus: nextStatus,
          propertyType: house.propertyType,
          syncedRooms,
        },
        context,
      }, { transaction });
      return house;
    });
    void bumpPublicCatalogCache();
    return plain<Record<string, unknown>>(updated);
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw appError('HOUSE_SLUG_TAKEN');
    throw error;
  }
};

export const updateHousePaymentSettings = async (
  actorId: number,
  houseId: number,
  input: UpdateHousePaymentSettingsInput,
  context: RequestContext,
) => {
  const updated = await withTransactionRetry(async (transaction) => {
    const house = await repository.getHouseForUpdate(houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    if (house.listingStatus === 'pending_review') {
      throw appError('STATE_CONFLICT', { message: 'Nhà đang chờ duyệt nên chưa thể chỉnh sửa.' });
    }

    const nextDirect = input.allowDirectPayment ?? house.allowDirectPayment;

    if (input.defaultBankAccountId !== undefined) {
      await validateBankAccount(house.landlordId, input.defaultBankAccountId, transaction);
    }

    const nextAccountId = input.defaultBankAccountId !== undefined
      ? input.defaultBankAccountId
      : house.defaultBankAccountId;
    if (house.listingStatus === 'published' && nextDirect && nextAccountId === null) {
      throw appError('LISTING_NOT_SUBMITTABLE', { details: { missing: ['defaultBankAccountId'] } });
    }

    const oldData = {
      allowDirectPayment: house.allowDirectPayment,
      defaultBankAccountId: house.defaultBankAccountId,
    };

    await house.update(input, { transaction });

    await recordActivity({
      userId: actorId,
      actionType: 'house.payment_settings.update',
      entityType: 'house',
      entityId: houseId,
      description: `Cập nhật cấu hình thanh toán nhà ${house.name}.`,
      oldData,
      newData: {
        allowDirectPayment: nextDirect,
        defaultBankAccountId: input.defaultBankAccountId !== undefined ? input.defaultBankAccountId : house.defaultBankAccountId,
      },
      context,
    }, { transaction });

    return house;
  });
  void bumpPublicCatalogCache();
  return plain<Record<string, unknown>>(updated);
};

export const deleteHouse = async (actorId: number, houseId: number, context: RequestContext): Promise<void> => {
  let mediaIds: number[] = [];
  await withTransactionRetry(async (transaction) => {
    const house = await repository.getHouseForUpdate(houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    const [roomsCount, servicesCount] = await Promise.all([
      Room.count({ where: { houseId }, transaction }),
      Service.count({ where: { houseId, isActive: true }, transaction }),
    ]);
    const allRooms = (await Room.findAll({
      where: { houseId },
      attributes: ['id'],
      paranoid: false,
      transaction,
    })) as unknown as Array<{ id: number }>;
    const allRoomIds = allRooms.map((r) => r.id);
    const [activeContracts, activeDeposits] = allRoomIds.length > 0
      ? await Promise.all([
          Contract.count({
            where: {
              roomId: { [Op.in]: allRoomIds },
              status: { [Op.in]: ['draft', 'pending_signature', 'active'] },
            },
            transaction,
          }),
          Deposit.count({
            where: {
              roomId: { [Op.in]: allRoomIds },
              status: { [Op.in]: ['pending', 'held'] },
            },
            transaction,
          }),
        ])
      : [0, 0];
    if (activeContracts > 0 || activeDeposits > 0 || roomsCount > 0 || servicesCount > 0) {
      throw appError('HOUSE_DELETE_BLOCKED');
    }
    const images = await HouseImage.findAll({ where: { houseId }, attributes: ['mediaId'], transaction });
    mediaIds = [...new Set(images.map((image) =>
      (image as unknown as ModelInstance<HouseImageAttributes, HouseImageCreationAttributes>).mediaId,
    ))];
    await HouseImage.destroy({ where: { houseId }, transaction });
    if (mediaIds.length > 0) {
      await MediaAsset.update(
        { status: 'delete_pending' },
        { where: { id: { [Op.in]: mediaIds }, status: 'attached' }, transaction },
      );
    }
    await recordActivity({
      userId: actorId,
      actionType: 'house.delete',
      entityType: 'house',
      entityId: houseId,
      description: `Ẩn nhà ${house.name}.`,
      oldData: { name: house.name, listingStatus: house.listingStatus },
      context,
    }, { transaction });
    await house.destroy({ transaction });
  });
  await Promise.all(mediaIds.map((mediaId) => queueMediaDeletion(mediaId)));
  void bumpPublicCatalogCache();
  await syncHouseSubscriptionBestEffort(houseId);
};

export const submitHouseForReview = async (actorId: number, houseId: number, context: RequestContext) => {
  const result = await withTransactionRetry(async (transaction) => {
    const house = await repository.getHouseForUpdate(houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    if (house.hiddenByAdmin) throw appError('LISTING_INVALID_STATE', { details: { reason: 'house_hidden_by_admin' } });
    if (house.listingStatus !== 'draft' && house.listingStatus !== 'rejected') throw appError('LISTING_INVALID_STATE');

    await assertHouseReadyForReview(house, transaction);

    const previousStatus = house.listingStatus;
    const affected = await repository.updateHouseStatusIf(
      houseId,
      ['draft', 'rejected'],
      'pending_review',
      { rejectReason: null },
      transaction,
    );
    if (affected !== 1) throw appError('LISTING_INVALID_STATE');
    await recordActivity({
      userId: actorId,
      actionType: 'house.submit_review',
      entityType: 'house',
      entityId: houseId,
      description: `Gửi nhà ${house.name} chờ duyệt.`,
      oldData: { listingStatus: previousStatus },
      newData: { listingStatus: 'pending_review' },
      context,
    }, { transaction });
    const updated = await repository.getHouse(houseId, transaction);
    if (updated === null) throw appError('HOUSE_NOT_FOUND');
    return updated;
  });
  void bumpPublicCatalogCache();
  return plain<Record<string, unknown>>(result);
};

export const setHouseVisibility = async (
  actorId: number,
  houseId: number,
  visibility: 'published' | 'hidden',
  context: RequestContext,
) => {
  const house = await withTransactionRetry(async (transaction) => {
    const current = await repository.getHouseForUpdate(houseId, transaction);
    if (current === null) throw appError('HOUSE_NOT_FOUND');
    if (visibility === 'published' && current.hiddenByAdmin) {
      throw appError('LISTING_INVALID_STATE', { details: { reason: 'house_hidden_by_admin' } });
    }
    const allowed = visibility === 'hidden'
      ? current.listingStatus === 'published'
      : current.listingStatus === 'hidden';
    if (!allowed) throw appError('LISTING_INVALID_STATE');
    const previousStatus = current.listingStatus;
    const affected = await repository.updateHouseStatusIf(
      houseId,
      [previousStatus],
      visibility,
      { hiddenByAdmin: false, hiddenReason: null },
      transaction,
    );
    if (affected !== 1) throw appError('LISTING_INVALID_STATE');
    await recordActivity({
      userId: actorId,
      actionType: visibility === 'hidden' ? 'house.hide' : 'house.show',
      entityType: 'house',
      entityId: houseId,
      description: `${visibility === 'hidden' ? 'Ẩn' : 'Hiển thị lại'} nhà ${current.name}.`,
      oldData: { listingStatus: previousStatus },
      newData: { listingStatus: visibility },
      context,
    }, { transaction });
    const updated = await repository.getHouse(houseId, transaction);
    if (updated === null) throw appError('HOUSE_NOT_FOUND');
    return updated;
  });
  void bumpPublicCatalogCache();
  return plain<Record<string, unknown>>(house);
};

const attachLandlordSummaries = async (rows: HouseInstance[]) => {
  const landlordIds = [...new Set(rows.map((row) => row.landlordId))];
  const landlords =
    landlordIds.length === 0
      ? []
      : ((await User.findAll({
          where: { id: { [Op.in]: landlordIds } },
          attributes: ['id', 'fullName', 'phone'],
        })) as unknown as { id: number; fullName: string; phone: string }[]);
  const landlordById = new Map(landlords.map((landlord) => [landlord.id, landlord]));

  return rows.map((row) => {
    const landlord = landlordById.get(row.landlordId);

    return {
      id: row.id,
      ...plain<Record<string, unknown>>(row),
      landlord:
        landlord === undefined
          ? null
          : { id: landlord.id, fullName: landlord.fullName, phone: landlord.phone },
    };
  });
};

export const listPendingHousesForReview = async (query: ListHousesQuery) => {
  const result = await repository.listPendingHouses(query);
  return { houses: await attachLandlordSummaries(result.rows), total: result.total };
};

export const listAllHousesForAdmin = async (query: ListHousesQuery) => {
  const result = await repository.listAllHouses(query);
  return { houses: await attachLandlordSummaries(result.rows), total: result.total };
};

export const reviewHouse = async (
  reviewerId: number,
  houseId: number,
  input: { decision: 'approve' | 'reject'; rejectReason?: string | null },
  context: RequestContext,
) => {
  const house = await withTransactionRetry(async (transaction) => {
    const current = await repository.getHouseForUpdate(houseId, transaction);
    if (current === null) throw appError('HOUSE_NOT_FOUND');
    if (current.listingStatus !== 'pending_review') throw appError('LISTING_INVALID_STATE');
    if (input.decision === 'reject' && !input.rejectReason?.trim()) throw appError('REASON_REQUIRED');
    if (input.decision === 'approve') {
      const profile = await LandlordProfile.findByPk(current.landlordId, {
        attributes: ['kycStatus'],
        transaction,
      });
      if (
        profile === null ||
        (profile as unknown as { kycStatus: string }).kycStatus !== 'approved'
      ) {
        throw appError('LANDLORD_KYC_REQUIRED');
      }
      await assertHouseReadyForReview(current, transaction);
    }
    const nextStatus = input.decision === 'approve' ? 'published' : 'rejected';
    const previous = current.listingStatus;
    const rejectReason = input.decision === 'reject' ? input.rejectReason?.trim() ?? null : null;
    const affected = await repository.updateHouseStatusIf(
      houseId,
      ['pending_review'],
      nextStatus,
      { reviewedBy: reviewerId, reviewedAt: new Date(), rejectReason, hiddenByAdmin: false, hiddenReason: null },
      transaction,
    );
    if (affected !== 1) throw appError('LISTING_INVALID_STATE');
    await recordActivity({
      userId: reviewerId,
      actionType: input.decision === 'approve' ? 'house.review.approve' : 'house.review.reject',
      entityType: 'house',
      entityId: houseId,
      description: `${input.decision === 'approve' ? 'Duyệt' : 'Từ chối'} nhà ${current.name}.`,
      oldData: { listingStatus: previous },
      newData: { listingStatus: nextStatus, rejectReason },
      context,
    }, { transaction });
    await createNotification(
      {
        userId: current.landlordId,
        title: input.decision === 'approve' ? 'Nhà đã được duyệt hiển thị' : 'Nhà bị từ chối duyệt',
        message:
          input.decision === 'approve'
            ? `Nhà "${current.name}" đã được duyệt và hiển thị công khai.`
            : `Nhà "${current.name}" bị từ chối. Lý do: ${rejectReason ?? ''}`,
        type: 'system',
        relatedType: 'house',
        relatedId: houseId,
      },
      transaction,
    );
    const updated = await repository.getHouse(houseId, transaction);
    if (updated === null) throw appError('HOUSE_NOT_FOUND');
    return updated;
  });
  void bumpPublicCatalogCache();
  return plain<Record<string, unknown>>(house);
};

export const hideHouseByAdmin = async (
  reviewerId: number,
  houseId: number,
  reason: string | null,
  context: RequestContext,
) => {
  const house = await withTransactionRetry(async (transaction) => {
    const current = await repository.getHouseForUpdate(houseId, transaction);
    if (current === null) throw appError('HOUSE_NOT_FOUND');
    if (current.listingStatus !== 'published') throw appError('LISTING_INVALID_STATE');
    const affected = await repository.updateHouseStatusIf(
      houseId,
      ['published'],
      'hidden',
      { hiddenByAdmin: true, hiddenReason: reason },
      transaction,
    );
    if (affected !== 1) throw appError('LISTING_INVALID_STATE');
    await recordActivity({
      userId: reviewerId,
      actionType: 'house.admin_hide',
      entityType: 'house',
      entityId: houseId,
      description: `Quản trị viên ẩn nhà ${current.name}.`,
      oldData: { listingStatus: 'published' },
      newData: { listingStatus: 'hidden', reason },
      context,
    }, { transaction });
    await createNotification(
      {
        userId: current.landlordId,
        title: 'Nhà đã bị quản trị viên ẩn',
        message: reason === null || reason === ''
          ? `Nhà "${current.name}" đã bị quản trị viên ẩn.`
          : `Nhà "${current.name}" đã bị quản trị viên ẩn. Lý do: ${reason}`,
        type: 'system',
        relatedType: 'house',
        relatedId: houseId,
      },
      transaction,
    );
    const updated = await repository.getHouse(houseId, transaction);
    if (updated === null) throw appError('HOUSE_NOT_FOUND');
    return updated;
  });
  void bumpPublicCatalogCache();
  return plain<Record<string, unknown>>(house);
};

export const restoreHouseByAdmin = async (
  reviewerId: number,
  houseId: number,
  context: RequestContext,
) => {
  const house = await withTransactionRetry(async (transaction) => {
    const current = await repository.getHouseForUpdate(houseId, transaction);
    if (current === null) throw appError('HOUSE_NOT_FOUND');
    if (current.listingStatus !== 'hidden' || !current.hiddenByAdmin) {
      throw appError('LISTING_INVALID_STATE');
    }

    const profile = await LandlordProfile.findByPk(current.landlordId, {
      attributes: ['kycStatus'],
      transaction,
    });
    const kycApproved =
      profile !== null &&
      (profile as unknown as { kycStatus: string }).kycStatus === 'approved';
    const nextStatus = kycApproved ? 'published' : 'pending_review';

    const affected = await repository.updateHouseStatusIf(
      houseId,
      ['hidden'],
      nextStatus,
      { hiddenByAdmin: false, hiddenReason: null },
      transaction,
    );
    if (affected !== 1) throw appError('LISTING_INVALID_STATE');

    await recordActivity({
      userId: reviewerId,
      actionType: 'house.admin_restore',
      entityType: 'house',
      entityId: houseId,
      description: `Quản trị viên bỏ ẩn nhà ${current.name}.`,
      oldData: { listingStatus: 'hidden', hiddenByAdmin: true },
      newData: { listingStatus: nextStatus, hiddenByAdmin: false },
      context,
    }, { transaction });

    await createNotification(
      {
        userId: current.landlordId,
        title: 'Nhà đã được hiển thị lại',
        message: kycApproved
          ? `Nhà "${current.name}" đã được quản trị viên hiển thị lại.`
          : `Nhà "${current.name}" đã được bỏ ẩn và đang chờ duyệt lại do hồ sơ chủ trọ chưa được duyệt.`,
        type: 'system',
        relatedType: 'house',
        relatedId: houseId,
      },
      transaction,
    );

    const updated = await repository.getHouse(houseId, transaction);
    if (updated === null) throw appError('HOUSE_NOT_FOUND');
    return updated;
  });
  void bumpPublicCatalogCache();
  return plain<Record<string, unknown>>(house);
};

export const addHouseImage = async (
  actorId: number,
  houseId: number,
  input: { mediaId: number; isPrimary: boolean; sortOrder: number },
) => {
  const image = await withTransactionRetry(async (transaction) => {
    const house = await repository.getHouse(houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    const mutation = assertHouseContentEditable(house, actorId);
    await resetHouseForReviewIfNeeded(house, mutation, transaction);
    const duplicate = await HouseImage.findOne({ where: { houseId, mediaId: input.mediaId }, transaction });
    if (duplicate !== null) throw appError('DUPLICATE_RESOURCE');
    return attachMedia({
      mediaId: input.mediaId,
      actorId,
      purpose: 'house',
      transaction,
      attach: async () => {
        if (input.isPrimary) await repository.clearHousePrimaryImage(houseId, transaction);
        await repository.insertHouseImage({ houseId, ...input }, transaction);
      },
    });
  });
  const images = await repository.listHouseImages(houseId);
  const hydrated = await toImages(plain<Array<{ id: number; mediaId: number; isPrimary: boolean; sortOrder: number }>>(images));
  void bumpPublicCatalogCache();
  return hydrated.find((row) => row.mediaId === image.id) ?? { mediaId: image.id };
};

export const setHousePrimaryImage = async (houseId: number, imageId: number, actorId?: number) => {
  await withTransactionRetry(async (transaction) => {
    const house = await repository.getHouse(houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    const mutation = assertHouseContentEditable(house, actorId);
    await resetHouseForReviewIfNeeded(house, mutation, transaction);
    const image = await repository.findHouseImage(houseId, imageId, transaction);
    if (image === null) throw appError('IMAGE_NOT_FOUND');
    await repository.clearHousePrimaryImage(houseId, transaction);
    await image.update({ isPrimary: true }, { transaction });
  });
  void bumpPublicCatalogCache();
};

export const updateHouseImage = async (houseId: number, imageId: number, input: UpdateImageInput, actorId?: number) => {
  await withTransactionRetry(async (transaction) => {
    const house = await repository.getHouse(houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    const mutation = assertHouseContentEditable(house, actorId);
    await resetHouseForReviewIfNeeded(house, mutation, transaction);
    const image = await repository.findHouseImage(houseId, imageId, transaction);
    if (image === null) throw appError('IMAGE_NOT_FOUND');
    if (input.isPrimary === true) await repository.clearHousePrimaryImage(houseId, transaction);
    const changes: { isPrimary?: boolean; sortOrder?: number } = {};
    if (input.isPrimary === true) changes.isPrimary = true;
    if (input.sortOrder !== undefined) changes.sortOrder = input.sortOrder;
    await image.update(changes, { transaction });
  });
  void bumpPublicCatalogCache();
  const images = await repository.listHouseImages(houseId);
  const hydrated = await toImages(plain<Array<{ id: number; mediaId: number; isPrimary: boolean; sortOrder: number }>>(images));
  return hydrated.find((row) => row.id === imageId) ?? null;
};

export const removeHouseImage = async (houseId: number, imageId: number, actorId?: number): Promise<void> => {
  let mediaId: number | null = null;
  await withTransactionRetry(async (transaction) => {
    const house = await repository.getHouse(houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    const mutation = assertHouseContentEditable(house, actorId);
    await resetHouseForReviewIfNeeded(house, mutation, transaction);
    const image = await repository.findHouseImage(houseId, imageId, transaction);
    if (image === null) throw appError('IMAGE_NOT_FOUND');
    const imageRow = image as unknown as ModelInstance<HouseImageAttributes, HouseImageCreationAttributes>;
    const attachedMediaId = imageRow.mediaId;
    mediaId = attachedMediaId;
    await image.destroy({ transaction });
    if (imageRow.isPrimary) {
      const next = await HouseImage.findOne({ where: { houseId }, order: [['sortOrder', 'ASC'], ['id', 'ASC']], transaction });
      if (next !== null) await next.update({ isPrimary: true }, { transaction });
    }
    await MediaAsset.update({ status: 'delete_pending' }, { where: { id: attachedMediaId, status: 'attached' }, transaction });
  });
  if (mediaId !== null) await queueMediaDeletion(mediaId);
  void bumpPublicCatalogCache();
};

export const listHouseRooms = (houseId: number, query: ListRoomsQuery) => repository.listRooms(houseId, query);

export const createRoom = async (actorId: number, houseId: number, input: CreateRoomInput, context: RequestContext) => {
  try {
    const room = await withTransactionRetry(async (transaction) => {
      const house = await repository.getHouse(houseId, transaction);
      if (house === null) throw appError('HOUSE_NOT_FOUND');
      const mutation = assertHouseContentEditable(house, actorId);
      await resetHouseForReviewIfNeeded(house, mutation, transaction);
      const created = await Room.create({ ...input, houseId, propertyType: house.propertyType }, { transaction }) as unknown as ModelInstance<RoomAttributes, RoomCreationAttributes>;
      await recordActivity({ userId: actorId, actionType: 'room.create', entityType: 'room', entityId: created.id, description: `Tạo phòng ${created.roomNumber}.`, newData: { houseId, roomNumber: created.roomNumber }, context }, { transaction });
      return created;
    });
    void bumpPublicCatalogCache();
    await syncHouseSubscriptionBestEffort(houseId);
    return plain<Record<string, unknown>>(room);
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw appError('ROOM_NUMBER_TAKEN');
    throw error;
  }
};

export const getRoomDetail = async (roomId: number) => {
  const room = await repository.getRoom(roomId);
  if (room === null) throw appError('ROOM_NOT_FOUND');
  const [images, amenities, assets, assignments] = await Promise.all([
    repository.listRoomImages(roomId),
    repository.listRoomAmenities(roomId),
    repository.listRoomAssets(roomId),
    repository.listRoomServices(roomId),
  ]);
  const plainAssignments = assignments.map((item) => plain<Record<string, unknown>>(item));
  const services = plainAssignments.length === 0
    ? []
    : await repository.getServicesByIds(plainAssignments.map((item) => Number(item.serviceId)));
  const serviceById = new Map(services.map((item) => {
    const service = plain<Record<string, unknown>>(item);
    return [Number(service.id), service] as const;
  }));
  return {
    room: plain<Record<string, unknown>>(room),
    images: await toImages(plain<Array<{ id: number; mediaId: number; isPrimary: boolean; sortOrder: number }>>(images)),
    amenities: amenities.map((item) => plain<Record<string, unknown>>(item)),
    assets: assets.map((item) => plain<Record<string, unknown>>(item)),
    services: plainAssignments.map((assignment) => ({
      ...assignment,
      service: serviceById.get(Number(assignment.serviceId)) ?? null,
    })),
  };
};

export const updateRoom = async (actorId: number, roomId: number, input: UpdateRoomInput, context: RequestContext) => {
  try {
    const updated = await withTransactionRetry(async (transaction) => {
      const room = await repository.getRoom(roomId, transaction);
      if (room === null) throw appError('ROOM_NOT_FOUND');
      const house = await repository.getHouse(room.houseId, transaction);
      if (house === null) throw appError('HOUSE_NOT_FOUND');
      const mutation = assertHouseContentEditable(house, actorId);
      await resetHouseForReviewIfNeeded(house, mutation, transaction);
      if (input.maxPeople !== undefined && input.maxPeople < room.currentPeople) throw appError('ROOM_CAPACITY_INVALID');
      const { version, ...changes } = input;
      const affected = await repository.updateRoomVersioned(roomId, version, changes, transaction);
      if (affected !== 1) throw appError('VERSION_CONFLICT');
      await recordActivity({ userId: actorId, actionType: 'room.update', entityType: 'room', entityId: roomId, description: `Cập nhật phòng ${room.roomNumber}.`, oldData: { version: room.version }, newData: { ...changes, version: version + 1 }, context }, { transaction });
      const reloaded = await repository.getRoom(roomId, transaction);
      if (reloaded === null) throw appError('ROOM_NOT_FOUND');
      return reloaded;
    });
    void bumpPublicCatalogCache();
    return plain<Record<string, unknown>>(updated);
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw appError('ROOM_NUMBER_TAKEN');
    throw error;
  }
};

export const updateRoomStatus = async (
  actorId: number,
  roomId: number,
  input: UpdateRoomStatusInput,
  context: RequestContext,
) => {
  const updated = await withTransactionRetry(async (transaction) => {
    const room = await repository.getRoomForUpdate(roomId, transaction);
    if (room === null) throw appError('ROOM_NOT_FOUND');
    if (room.status !== 'available' && room.status !== 'maintenance') {
      throw appError('ROOM_STATUS_LOCKED');
    }
    const affected = await repository.updateRoomStatusIf(
      roomId,
      room.status,
      input.status,
      input.version,
      transaction,
    );
    if (affected !== 1) throw appError('VERSION_CONFLICT');
    await recordActivity({
      userId: actorId,
      actionType: 'room.status.update',
      entityType: 'room',
      entityId: roomId,
      description: `Cập nhật trạng thái phòng ${room.roomNumber}.`,
      oldData: { status: room.status, version: room.version },
      newData: { status: input.status, version: input.version + 1 },
      context,
    }, { transaction });
    const reloaded = await repository.getRoom(roomId, transaction);
    if (reloaded === null) throw appError('ROOM_NOT_FOUND');
    return reloaded;
  });
  void bumpPublicCatalogCache();
  return plain<Record<string, unknown>>(updated);
};

export const deleteRoom = async (actorId: number, roomId: number, context: RequestContext): Promise<void> => {
  let mediaIds: number[] = [];
  let houseIdForSync: number | null = null;
  await withTransactionRetry(async (transaction) => {
    const room = await repository.getRoomForUpdate(roomId, transaction);
    if (room === null) throw appError('ROOM_NOT_FOUND');
    houseIdForSync = room.houseId;
    const house = await repository.getHouse(room.houseId, transaction);
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    const mutation = assertHouseContentEditable(house, actorId);
    await resetHouseForReviewIfNeeded(house, mutation, transaction);
    if (room.currentPeople > 0 || room.status !== 'available') throw appError('ROOM_DELETE_BLOCKED');
    const [activeContracts, activeDeposits, pendingRentalRequests] = await Promise.all([
      Contract.count({ where: { roomId, status: { [Op.in]: ['draft', 'pending_signature', 'active'] } }, transaction }),
      Deposit.count({ where: { roomId, status: { [Op.in]: ['pending', 'held'] } }, transaction }),
      RentalRequest.count({ where: { roomId, status: 'pending' }, transaction }),
    ]);
    if (activeContracts > 0 || activeDeposits > 0 || pendingRentalRequests > 0) throw appError('ROOM_DELETE_BLOCKED');
    const images = await RoomImage.findAll({ where: { roomId }, attributes: ['mediaId'], transaction });
    mediaIds = [...new Set(images.map((image) =>
      (image as unknown as ModelInstance<RoomImageAttributes, RoomImageCreationAttributes>).mediaId,
    ))];
    await Promise.all([
      RoomImage.destroy({ where: { roomId }, transaction }),
      RoomAmenity.destroy({ where: { roomId }, transaction }),
      RoomAsset.destroy({ where: { roomId }, transaction }),
      RoomService.destroy({ where: { roomId }, transaction }),
    ]);
    if (mediaIds.length > 0) {
      await MediaAsset.update(
        { status: 'delete_pending' },
        { where: { id: { [Op.in]: mediaIds }, status: 'attached' }, transaction },
      );
    }
    await recordActivity({ userId: actorId, actionType: 'room.delete', entityType: 'room', entityId: roomId, description: `Ẩn phòng ${room.roomNumber}.`, oldData: { houseId: room.houseId, roomNumber: room.roomNumber }, context }, { transaction });
    await room.destroy({ transaction });
  });
  await Promise.all(mediaIds.map((mediaId) => queueMediaDeletion(mediaId)));
  void bumpPublicCatalogCache();
  if (houseIdForSync !== null) await syncHouseSubscriptionBestEffort(houseIdForSync);
};

export const addRoomImage = async (actorId: number, roomId: number, input: { mediaId: number; isPrimary: boolean; sortOrder: number }) => {
  await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const duplicate = await RoomImage.findOne({ where: { roomId, mediaId: input.mediaId }, transaction });
    if (duplicate !== null) throw appError('DUPLICATE_RESOURCE');
    await attachMedia({ mediaId: input.mediaId, actorId, purpose: 'room', transaction, attach: async () => {
      if (input.isPrimary) await repository.clearRoomPrimaryImage(roomId, transaction);
      await repository.insertRoomImage({ roomId, ...input }, transaction);
    } });
  });
  const images = (await getRoomDetail(roomId)).images as Array<Record<string, unknown>>;
  void bumpPublicCatalogCache();
  return images.find((image) => image.mediaId === input.mediaId) ?? { mediaId: input.mediaId };
};

export const setRoomPrimaryImage = async (roomId: number, imageId: number, actorId?: number) => {
  await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const image = await repository.findRoomImage(roomId, imageId, transaction);
    if (image === null) throw appError('IMAGE_NOT_FOUND');
    await repository.clearRoomPrimaryImage(roomId, transaction);
    await image.update({ isPrimary: true }, { transaction });
  });
  void bumpPublicCatalogCache();
};

export const updateRoomImage = async (roomId: number, imageId: number, input: UpdateImageInput, actorId?: number) => {
  await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const image = await repository.findRoomImage(roomId, imageId, transaction);
    if (image === null) throw appError('IMAGE_NOT_FOUND');
    if (input.isPrimary === true) await repository.clearRoomPrimaryImage(roomId, transaction);
    const changes: { isPrimary?: boolean; sortOrder?: number } = {};
    if (input.isPrimary === true) changes.isPrimary = true;
    if (input.sortOrder !== undefined) changes.sortOrder = input.sortOrder;
    await image.update(changes, { transaction });
  });
  void bumpPublicCatalogCache();
  const images = (await getRoomDetail(roomId)).images as Array<Record<string, unknown>>;
  return images.find((image) => Number(image.id) === imageId) ?? null;
};

export const removeRoomImage = async (roomId: number, imageId: number, actorId?: number): Promise<void> => {
  let mediaId: number | null = null;
  await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const image = await repository.findRoomImage(roomId, imageId, transaction);
    if (image === null) throw appError('IMAGE_NOT_FOUND');
    const attachedMediaId = (image as unknown as ModelInstance<RoomImageAttributes, RoomImageCreationAttributes>).mediaId;
    mediaId = attachedMediaId;
    await image.destroy({ transaction });
    if ((image as unknown as ModelInstance<RoomImageAttributes, RoomImageCreationAttributes>).isPrimary) {
      const next = await RoomImage.findOne({ where: { roomId }, order: [['sortOrder', 'ASC'], ['id', 'ASC']], transaction });
      if (next !== null) await next.update({ isPrimary: true }, { transaction });
    }
    await MediaAsset.update({ status: 'delete_pending' }, { where: { id: attachedMediaId, status: 'attached' }, transaction });
  });
  if (mediaId !== null) await queueMediaDeletion(mediaId);
  void bumpPublicCatalogCache();
};

export const replaceRoomAmenities = async (roomId: number, amenityIds: number[], actorId?: number) => {
  await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const uniqueIds = [...new Set(amenityIds)];
    const amenities = await repository.findAmenitiesByIds(uniqueIds, transaction);
    if (amenities.length !== uniqueIds.length) throw appError('AMENITY_NOT_FOUND');
    await repository.replaceRoomAmenities(roomId, uniqueIds, transaction);
  });
  void bumpPublicCatalogCache();
  return repository.listRoomAmenities(roomId);
};

export const listHouseAmenities = async (houseId: number, query: { page: number; limit: number; search?: string }) => {
  if (await repository.getHouse(houseId) === null) throw appError('HOUSE_NOT_FOUND');
  const result = await repository.listAmenities(query);
  return {
    amenities: result.rows.map((amenity) => plain<Record<string, unknown>>(amenity)),
    total: result.total,
  };
};

export const listRoomAssets = async (roomId: number) => {
  if (await repository.getRoom(roomId) === null) throw appError('ROOM_NOT_FOUND');
  return repository.listRoomAssets(roomId);
};

export const createRoomAsset = async (roomId: number, input: CreateRoomAssetInput, actorId?: number) =>
  withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    return repository.insertRoomAsset({ ...input, roomId }, transaction);
  });

export const updateRoomAsset = async (roomId: number, assetId: number, input: UpdateRoomAssetInput, actorId?: number) =>
  withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const asset = await repository.findRoomAsset(roomId, assetId, transaction);
    if (asset === null) throw appError('ASSET_NOT_FOUND');
    await repository.updateRoomAsset(roomId, assetId, input, transaction);
    return repository.findRoomAsset(roomId, assetId, transaction);
  });

export const deleteRoomAsset = async (roomId: number, assetId: number, actorId?: number): Promise<void> => {
  await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const asset = await repository.findRoomAsset(roomId, assetId, transaction);
    if (asset === null) throw appError('ASSET_NOT_FOUND');
    await repository.deleteRoomAsset(roomId, assetId, transaction);
  });
};

const loadHouseForServiceMutation = async (
  houseId: number,
  actorId: number | undefined,
  transaction: import('sequelize').Transaction,
): Promise<void> => {
  const house = await repository.getHouseForUpdate(houseId, transaction);
  if (house === null) throw appError('HOUSE_NOT_FOUND');
  const mutation = assertHouseContentEditable(house, actorId);
  await resetHouseForReviewIfNeeded(house, mutation, transaction);
};

export const listHouseServices = (houseId: number, query: ListServicesQuery) => repository.listServices(houseId, query);

export const createHouseService = async (actorId: number, houseId: number, input: CreateServiceInput, context: RequestContext) => {
  try {
    const effectiveFrom = input.effectiveFrom ?? today();
    if (effectiveFrom > today()) {
      throw appError('VALIDATION_ERROR', {
        details: [{ path: 'effectiveFrom', message: 'Giá ban đầu của dịch vụ không thể có hiệu lực trong tương lai.' }],
      });
    }
    const created = await withTransactionRetry(async (transaction) => {
      await loadHouseForServiceMutation(houseId, actorId, transaction);
      const { effectiveFrom: _effectiveFrom, ...serviceInput } = input;
      const service = await Service.create({ ...serviceInput, houseId }, { transaction }) as unknown as ModelInstance<ServiceAttributes, ServiceCreationAttributes>;
      await ServicePriceHistory.create({ serviceId: service.id, price: input.price, effectiveFrom, changedBy: actorId }, { transaction });
      await recordActivity({ userId: actorId, actionType: 'service.create', entityType: 'service', entityId: service.id, description: `Tạo dịch vụ ${service.name}.`, newData: { houseId, name: service.name, price: service.price }, context }, { transaction });
      return service;
    });
    void bumpPublicCatalogCache();
    return plain<Record<string, unknown>>(created);
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const fingerprint = `${Object.keys(error.fields ?? {}).join(' ')} ${(error.parent as { sqlMessage?: string } | undefined)?.sqlMessage ?? ''}`.toLowerCase();
      if (fingerprint.includes('price_history') || fingerprint.includes('uq_price_history')) throw appError('SERVICE_PRICE_DATE_TAKEN');
      throw appError('SERVICE_NAME_TAKEN');
    }
    throw error;
  }
};

export const getHouseService = async (serviceId: number) => {
  const service = await repository.getService(serviceId);
  if (service === null) throw appError('SERVICE_NOT_FOUND');
  return plain<Record<string, unknown>>(service);
};

export const updateHouseService = async (actorId: number, serviceId: number, input: UpdateServiceInput, context: RequestContext) => {
  try {
    const updated = await withTransactionRetry(async (transaction) => {
      const service = await repository.getService(serviceId, transaction);
      if (service === null) throw appError('SERVICE_NOT_FOUND');
      await loadHouseForServiceMutation(service.houseId, actorId, transaction);
      const { effectiveFrom, ...changes } = input;
      const oldPrice = new Decimal(service.price);
      const newPrice = changes.price === undefined ? oldPrice : new Decimal(changes.price);
      if (!newPrice.isFinite() || newPrice.isNegative()) throw appError('AMOUNT_INVALID');
      const effectiveDate = effectiveFrom ?? today();
      const priceChanged = changes.price !== undefined && !oldPrice.equals(newPrice);
      if (priceChanged) {
        await ServicePriceHistory.create({ serviceId, price: changes.price as string, effectiveFrom: effectiveDate, changedBy: actorId }, { transaction });
      }
      const serviceChanges: Partial<UpdateServiceInput> = { ...changes };
      if (priceChanged) {
        const latestEffectivePrice = (await ServicePriceHistory.findOne({
          where: { serviceId, effectiveFrom: { [Op.lte]: today() } },
          order: [['effectiveFrom', 'DESC'], ['id', 'DESC']],
          transaction,
        })) as unknown as { effectiveFrom: string } | null;
        const latestDate = latestEffectivePrice?.effectiveFrom ?? null;
        if (effectiveDate > today() || (latestDate !== null && effectiveDate < latestDate)) {
          delete serviceChanges.price;
        }
      }
      await service.update(serviceChanges, { transaction });
      await recordActivity({ userId: actorId, actionType: 'service.update', entityType: 'service', entityId: serviceId, description: `Cập nhật dịch vụ ${service.name}.`, oldData: { price: oldPrice.toFixed(2) }, newData: changes, context }, { transaction });
      return service;
    });
    void bumpPublicCatalogCache();
    return plain<Record<string, unknown>>(updated);
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const fingerprint = `${Object.keys(error.fields ?? {}).join(' ')} ${(error.parent as { sqlMessage?: string } | undefined)?.sqlMessage ?? ''}`.toLowerCase();
      if (fingerprint.includes('price_history') || fingerprint.includes('uq_price_history')) throw appError('SERVICE_PRICE_DATE_TAKEN');
      throw appError('SERVICE_NAME_TAKEN');
    }
    throw error;
  }
};

export const deactivateHouseService = async (actorId: number, serviceId: number, context: RequestContext): Promise<void> => {
  await withTransactionRetry(async (transaction) => {
    const service = await repository.getService(serviceId, transaction);
    if (service === null) throw appError('SERVICE_NOT_FOUND');
    await loadHouseForServiceMutation(service.houseId, actorId, transaction);
    if (!service.isActive) return;
    const affected = await repository.updateServiceActiveIf(serviceId, transaction);
    if (affected !== 1) return;
    await recordActivity({ userId: actorId, actionType: 'service.deactivate', entityType: 'service', entityId: serviceId, description: `Ngừng dịch vụ ${service.name}.`, oldData: { isActive: true }, newData: { isActive: false }, context }, { transaction });
  });
  void bumpPublicCatalogCache();
};

export const listServicePriceHistory = async (serviceId: number) => {
  if (await repository.getService(serviceId) === null) throw appError('SERVICE_NOT_FOUND');
  return repository.listPriceHistory(serviceId);
};

export const addServicePrice = async (actorId: number, serviceId: number, input: CreateServicePriceInput, context: RequestContext) => {
  try {
    const result = await withTransactionRetry(async (transaction) => {
      const service = await repository.getService(serviceId, transaction);
      if (service === null) throw appError('SERVICE_NOT_FOUND');
      await loadHouseForServiceMutation(service.houseId, actorId, transaction);
      const latestEffectivePrice = (await ServicePriceHistory.findOne({
        where: { serviceId, effectiveFrom: { [Op.lte]: today() } },
        order: [['effectiveFrom', 'DESC'], ['id', 'DESC']],
        transaction,
      })) as unknown as { effectiveFrom: string } | null;
      await ServicePriceHistory.create({ serviceId, price: input.price, effectiveFrom: input.effectiveFrom, changedBy: actorId }, { transaction });
      if (
        input.effectiveFrom <= today() &&
        (latestEffectivePrice === null || input.effectiveFrom >= latestEffectivePrice.effectiveFrom)
      ) {
        await service.update({ price: input.price }, { transaction });
      }
      await recordActivity({ userId: actorId, actionType: 'service.price_change', entityType: 'service', entityId: serviceId, description: `Thêm lịch sử giá cho dịch vụ ${service.name}.`, newData: { price: input.price, effectiveFrom: input.effectiveFrom }, context }, { transaction });
      return plain<Record<string, unknown>>(service);
    });
    void bumpPublicCatalogCache();
    return result;
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw appError('SERVICE_PRICE_DATE_TAKEN');
    throw error;
  }
};

export const listRoomServices = async (roomId: number) => {
  if (await repository.getRoom(roomId) === null) throw appError('ROOM_NOT_FOUND');
  const assignments = await repository.listRoomServices(roomId);
  const plainAssignments = assignments.map((item) => plain<Record<string, unknown>>(item));
  const services = await repository.getServicesByIds(
    plainAssignments.map((item) => Number(item.serviceId)),
  );
  const serviceById = new Map(services.map((item) => {
    const service = plain<Record<string, unknown>>(item);
    return [Number(service.id), service] as const;
  }));
  return plainAssignments.map((assignment) => ({
    ...assignment,
    service: serviceById.get(Number(assignment.serviceId)) ?? null,
  }));
};

export const replaceRoomServices = async (
  actorId: number,
  roomId: number,
  input: ReplaceRoomServicesInput,
  context: RequestContext,
) => {
  await withTransactionRetry(async (transaction) => {
    const room = await loadRoomForContentMutation(roomId, actorId, transaction);
    const serviceIds = input.services.map((item) => item.serviceId);
    const services = serviceIds.length === 0
      ? []
      : (await repository.getServicesByIds(serviceIds, transaction)).map((service) =>
          plain<{ id: number; houseId: number; isActive: boolean }>(service),
        );
    if (services.length !== serviceIds.length) throw appError('SERVICE_NOT_FOUND');
    for (const service of services) {
      if (service.houseId !== room.houseId || !service.isActive) throw appError('SERVICE_NOT_FOUND');
    }
    for (const item of input.services) {
      if (!isPositiveFiniteDecimal(item.quantity)) throw appError('ROOM_SERVICE_QUANTITY_INVALID');
    }
    await repository.deleteRoomServicesExcept(roomId, serviceIds, transaction);
    for (const item of input.services) {
      const existing = await repository.getRoomService(roomId, item.serviceId, transaction);
      const changes = { quantity: item.quantity, customPrice: item.customPrice ?? null };
      if (existing !== null) {
        await existing.update(changes, { transaction });
      } else {
        await repository.saveRoomService(
          { roomId, serviceId: item.serviceId, houseId: room.houseId, ...changes },
          transaction,
        );
      }
    }
    await recordActivity({
      userId: actorId,
      actionType: 'room.services.replace',
      entityType: 'room',
      entityId: roomId,
      description: `Cập nhật danh sách dịch vụ của phòng ${room.roomNumber}.`,
      newData: { services: input.services },
      context,
    }, { transaction });
  });
  void bumpPublicCatalogCache();
  return listRoomServices(roomId);
};

export const assignRoomService = async (roomId: number, input: { serviceId: number; quantity: string; customPrice?: string | null }, actorId?: number) => {
  try {
    const result = await withTransactionRetry(async (transaction) => {
      const room = await loadRoomForContentMutation(roomId, actorId, transaction);
      const service = await repository.getService(input.serviceId, transaction);
      if (service === null || service.houseId !== room.houseId || !service.isActive) throw appError('SERVICE_NOT_FOUND');
      if (!isPositiveFiniteDecimal(input.quantity)) throw appError('ROOM_SERVICE_QUANTITY_INVALID');
      const existing = await repository.getRoomService(roomId, input.serviceId, transaction);
      if (existing !== null) {
        await existing.update({ quantity: input.quantity, customPrice: input.customPrice ?? null }, { transaction });
        return plain<Record<string, unknown>>(existing);
      }
      const created = await repository.saveRoomService({ roomId, serviceId: input.serviceId, houseId: room.houseId, quantity: input.quantity, customPrice: input.customPrice ?? null }, transaction);
      return plain<Record<string, unknown>>(created);
    });
    void bumpPublicCatalogCache();
    return result;
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw appError('DUPLICATE_RESOURCE');
    throw error;
  }
};

export const updateAssignedRoomService = async (roomId: number, serviceId: number, input: { quantity?: string; customPrice?: string | null }, actorId?: number) => {
  const result = await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const existing = await repository.getRoomService(roomId, serviceId, transaction);
    if (existing === null) throw appError('SERVICE_NOT_FOUND');
    if (input.quantity !== undefined && !isPositiveFiniteDecimal(input.quantity)) throw appError('ROOM_SERVICE_QUANTITY_INVALID');
    await existing.update(input, { transaction });
    return plain<Record<string, unknown>>(existing);
  });
  void bumpPublicCatalogCache();
  return result;
};

export const removeAssignedRoomService = async (roomId: number, serviceId: number, actorId?: number): Promise<void> => {
  await withTransactionRetry(async (transaction) => {
    await loadRoomForContentMutation(roomId, actorId, transaction);
    const existing = await repository.getRoomService(roomId, serviceId, transaction);
    if (existing === null) throw appError('SERVICE_NOT_FOUND');
    await repository.deleteRoomService(roomId, serviceId, transaction);
  });
  void bumpPublicCatalogCache();
};

