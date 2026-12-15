import { UniqueConstraintError } from 'sequelize';
import { portalOfRoles } from '../constants/rbac';
import { withTransactionRetry } from '../utils/transaction';
import { assertUserActive } from '../utils/userStatus';
import { appError } from '../utils/AppError';
import { mapUniqueConstraintError } from '../utils/sequelizeErrors';
import { House, LandlordProfile, type LandlordKycStatus } from '../models';
import type {
  SubmitLandlordApplicationInput,
  UpdateLandlordProfileInput,
} from '../validators/landlord.validator';
import { recordActivity } from './activityLog.service';
import {
  getIdentityRow,
  getMyIdentity,
  type IdentityView,
} from './identity.service';
import { createNotification } from './notification.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import { getActiveRoleNames } from './rbac.service';
import type { RequestContext } from './session.service';
import { getAuthenticatedUser } from './user.service';

const rethrowMappedUniqueError = (error: unknown): never => {
  if (error instanceof UniqueConstraintError) throw mapUniqueConstraintError(error);
  throw error;
};

export interface LandlordProfileView {
  userId: number;
  displayName: string | null;
  taxCode: string | null;
  kycStatus: LandlordKycStatus;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  commissionPercent: string | null;
  createdAt: Date;
  updatedAt: Date;
  identity: IdentityView;
}

type LandlordProfileRow = {
  userId: number;
  displayName: string | null;
  taxCode: string | null;
  kycStatus: LandlordKycStatus;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  commissionPercent: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const toLandlordProfileView = async (
  row: LandlordProfileRow,
): Promise<LandlordProfileView> => ({
  userId: row.userId,
  displayName: row.displayName,
  taxCode: row.taxCode,
  kycStatus: row.kycStatus,
  rejectReason: row.rejectReason,
  reviewedBy: row.reviewedBy,
  reviewedAt: row.reviewedAt,
  commissionPercent: row.commissionPercent,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  identity: await getMyIdentity(row.userId),
});

export const getMyLandlordProfile = async (
  userId: number,
): Promise<{ profile: LandlordProfileView | null }> => {
  const row = (await LandlordProfile.findByPk(userId)) as unknown as LandlordProfileRow | null;

  return { profile: row === null ? null : await toLandlordProfileView(row) };
};

export const submitLandlordApplication = async (
  userId: number,
  input: SubmitLandlordApplicationInput,
  context: RequestContext,
): Promise<LandlordProfileView> => {
  const profile = await withTransactionRetry(async (transaction) => {
    const user = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(user);

    const portal = portalOfRoles(await getActiveRoleNames(userId));

    if (portal !== 'landlord') {
      throw appError('AUTH_WRONG_PORTAL');
    }

    if (user.phoneVerifiedAt === null) {
      throw appError('PHONE_NOT_VERIFIED');
    }

    const identity = await getIdentityRow(userId, { transaction, lock: true });

    if (
      identity === null ||
      identity.idCardNumber === null ||
      identity.idCardHash === null ||
      identity.idCardFrontMediaId === null ||
      identity.idCardBackMediaId === null
    ) {
      throw appError('IDENTITY_INCOMPLETE');
    }

    const existing = (await LandlordProfile.findByPk(userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as LandlordProfileRow | null;

    const displayName = input.displayName?.trim() || user.fullName;
    const taxCode = input.taxCode?.trim() || null;

    if (existing === null) {
      await LandlordProfile.create(
        {
          userId,
          displayName,
          taxCode,
          kycStatus: 'pending',
        },
        { transaction },
      );

      await recordActivity(
        {
          userId,
          actionType: 'landlord.apply',
          entityType: 'landlord_profile',
          entityId: userId,
          description: 'Gửi hồ sơ đăng ký làm chủ trọ.',
          newData: { kycStatus: 'pending' },
          context,
        },
        { transaction },
      );
    } else if (existing.kycStatus === 'pending') {
      throw appError('LANDLORD_APPLICATION_EXISTS');
    } else if (existing.kycStatus === 'approved') {
      throw appError('LANDLORD_APPLICATION_EXISTS');
    } else if (existing.kycStatus === 'suspended') {
      throw appError('LANDLORD_SUSPENDED');
    } else {
      await LandlordProfile.update(
        {
          displayName,
          taxCode,
          kycStatus: 'pending',
          rejectReason: null,
          reviewedBy: null,
          reviewedAt: null,
        },
        { where: { userId }, transaction },
      );

      await recordActivity(
        {
          userId,
          actionType: 'landlord.reapply',
          entityType: 'landlord_profile',
          entityId: userId,
          description: 'Nộp lại hồ sơ chủ trọ sau khi bị từ chối.',
          oldData: { kycStatus: existing.kycStatus, rejectReason: existing.rejectReason },
          newData: { kycStatus: 'pending' },
          context,
        },
        { transaction },
      );
    }

    await createNotification(
      {
        userId,
        title: 'Đã nhận hồ sơ chủ trọ',
        message: 'Hồ sơ đăng ký làm chủ trọ của bạn đang chờ quản trị viên xét duyệt.',
        relatedType: 'landlord_profile',
        relatedId: userId,
      },
      transaction,
    );

    const created = (await LandlordProfile.findByPk(userId, {
      transaction,
    })) as unknown as LandlordProfileRow;

    return created;
  }).catch(rethrowMappedUniqueError);

  return toLandlordProfileView(profile);
};

export const updateMyLandlordProfile = async (
  userId: number,
  input: UpdateLandlordProfileInput,
  context: RequestContext,
): Promise<LandlordProfileView> => {
  const profile = await withTransactionRetry(async (transaction) => {
    const user = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(user);

    const existing = (await LandlordProfile.findByPk(userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as LandlordProfileRow | null;

    if (existing === null) {
      throw appError('LANDLORD_APPLICATION_NOT_FOUND');
    }

    if (existing.kycStatus === 'suspended') {
      throw appError('LANDLORD_SUSPENDED');
    }

    const changes: { displayName?: string; taxCode?: string | null } = {};

    if (input.displayName !== undefined) {
      changes.displayName = input.displayName.trim();
    }

    if (input.taxCode !== undefined) {
      changes.taxCode = input.taxCode === null ? null : input.taxCode.trim() || null;
    }

    const profileChanged =
      (changes.displayName !== undefined && changes.displayName !== existing.displayName) ||
      (changes.taxCode !== undefined && changes.taxCode !== existing.taxCode);

    if (existing.kycStatus === 'approved' && profileChanged) {
      await LandlordProfile.update(
        {
          ...changes,
          kycStatus: 'pending',
          reviewedBy: null,
          reviewedAt: null,
          rejectReason: null,
        },
        { where: { userId }, transaction },
      );

      await House.update(
        { listingStatus: 'hidden', hiddenByAdmin: false, hiddenReason: null },
        {
          where: { landlordId: userId, listingStatus: 'published' },
          transaction,
        },
      );

      await createNotification(
        {
          userId,
          title: 'Hồ sơ chủ trọ cần duyệt lại',
          message:
            'Thông tin hồ sơ chủ trọ vừa thay đổi nên hồ sơ được đưa về trạng thái chờ duyệt và tin đăng đã tạm ẩn.',
          relatedType: 'landlord_profile',
          relatedId: userId,
        },
        transaction,
      );
    } else {
      await LandlordProfile.update(changes, { where: { userId }, transaction });
    }

    await recordActivity(
      {
        userId,
        actionType: 'landlord.profile.update',
        entityType: 'landlord_profile',
        entityId: userId,
        description: 'Cập nhật hồ sơ chủ trọ.',
        oldData: {
          displayName: existing.displayName,
          taxCode: existing.taxCode,
        },
        newData: changes,
        context,
      },
      { transaction },
    );

    const updated = (await LandlordProfile.findByPk(userId, {
      transaction,
    })) as unknown as LandlordProfileRow;

    return updated;
  }).catch(rethrowMappedUniqueError);

  void bumpPublicCatalogCache();

  return toLandlordProfileView(profile);
};
