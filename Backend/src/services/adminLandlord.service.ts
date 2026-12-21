import { Op, UniqueConstraintError } from 'sequelize';
import { env } from '../config/env';
import { ROLE_NAMES } from '../constants/rbac';
import {
  LandlordProfile,
  House,
  MediaAsset,
  User,
  UserIdentity,
  type LandlordKycStatus,
  type MediaAssetAttributes,
  type UserAttributes,
  type UserIdentityAttributes,
} from '../models';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { buildMediaUrlWithExpiry } from './media/cloudinary.client';
import { recordActivity } from './activityLog.service';
import { createNotification } from './notification.service';
import { invalidateUserAccessCache } from './rbac.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import { ensureRoleAssignmentInTransaction } from './roleAssignment.service';
import { lockAdminRoleRow } from './role.service';
import { getIdentityRow, toIdentityView } from './identity.service';
import { revokeUserSessions, type RequestContext } from './session.service';

interface AdminLandlordProfileRow {
  userId: number;
  displayName: string | null;
  taxCode: string | null;
  kycStatus: LandlordKycStatus;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  commissionPercent: string | null;
  reviewer?: { id: number; fullName: string } | null;
  createdAt: Date;
  updatedAt: Date;
}

interface AdminLandlordUserRow {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  status: string;
  phoneVerifiedAt: Date | null;
  avatarMediaId: number | null;
  createdAt: Date;
}

type AdminLandlordIdentityRow = UserIdentityAttributes;

interface AdminLandlordRow extends AdminLandlordProfileRow {
  user?: (AdminLandlordUserRow & { identity?: AdminLandlordIdentityRow | null }) | null;
}

const toListIdentity = (identity: AdminLandlordIdentityRow | null | undefined) =>
  identity === undefined || identity === null
    ? {
        idCardNumberMasked: null,
        idCardNumberLast3: null,
        isComplete: false,
        idCardIssuedDate: null,
        idCardIssuedPlace: null,
        dateOfBirth: null,
        gender: null,
        hometown: null,
        permanentAddress: null,
      }
    : {
        ...idCardFields(identity),
        isComplete:
          identity.idCardNumber !== null &&
          identity.idCardHash !== null &&
          identity.idCardFrontMediaId !== null &&
          identity.idCardBackMediaId !== null,
      };

const idCardFields = (identity: AdminLandlordIdentityRow) => {
  const view = toIdentityView(identity);

  return {
    idCardNumberMasked: view.idCardNumberMasked,
    idCardNumberLast3: view.idCardNumberLast3,
    idCardIssuedDate: view.idCardIssuedDate,
    idCardIssuedPlace: view.idCardIssuedPlace,
    dateOfBirth: view.dateOfBirth,
    gender: view.gender,
    hometown: view.hometown,
    permanentAddress: view.permanentAddress,
  };
};

export interface AdminLandlordListItem {
  userId: number;
  fullName: string;
  phone: string;
  email: string | null;
  status: string;
  phoneVerifiedAt: Date | null;
  kycStatus: LandlordKycStatus;
  displayName: string | null;
  taxCode: string | null;
  submittedAt: Date;
  reviewedAt: Date | null;
  rejectReason: string | null;
  identity: ReturnType<typeof toListIdentity>;
}

export interface ListLandlordApplicationsQuery {
  page: number;
  limit: number;
  kycStatus?: LandlordKycStatus;
  search?: string;
}

export interface ListLandlordApplicationsResult {
  items: AdminLandlordListItem[];
  total: number;
}

export const listLandlordApplications = async (
  query: ListLandlordApplicationsQuery,
): Promise<ListLandlordApplicationsResult> => {
  const search = query.search?.trim();
  const userWhere =
    search === undefined || search === ''
      ? {}
      : {
          [Op.or]: [
            { fullName: { [Op.like]: `%${search}%` } },
            { phone: { [Op.like]: `%${search}%` } },
            { email: { [Op.like]: `%${search}%` } },
          ],
        };

  const result = await LandlordProfile.findAndCountAll({
    where: query.kycStatus === undefined ? {} : { kycStatus: query.kycStatus },
    include: [
      {
        model: User,
        as: 'user',
        required: true,
        attributes: [
          'id',
          'fullName',
          'phone',
          'email',
          'status',
          'phoneVerifiedAt',
          'avatarMediaId',
          'createdAt',
        ],
        where: userWhere,
        include: [
          {
            model: UserIdentity,
            as: 'identity',
            required: false,
            attributes: [
              'userId',
              'idCardNumber',
              'idCardHash',
              'idCardIssuedDate',
              'idCardIssuedPlace',
              'dateOfBirth',
              'gender',
              'hometown',
              'permanentAddress',
              'idCardFrontMediaId',
              'idCardBackMediaId',
              'updatedAt',
            ],
          },
        ],
      },
    ],
    order: [
      ['createdAt', 'DESC'],
      ['userId', 'DESC'],
    ],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
    distinct: true,
  });

  const rows = result.rows as unknown as AdminLandlordRow[];

  return {
    total: result.count,
    items: rows.map((row) => ({
      userId: row.userId,
      fullName: row.user?.fullName ?? '',
      phone: row.user?.phone ?? '',
      email: row.user?.email ?? null,
      status: row.user?.status ?? 'active',
      phoneVerifiedAt: row.user?.phoneVerifiedAt ?? null,
      kycStatus: row.kycStatus,
      displayName: row.displayName,
      taxCode: row.taxCode,
      submittedAt: row.createdAt,
      reviewedAt: row.reviewedAt,
      rejectReason: row.rejectReason,
      identity: toListIdentity(row.user?.identity),
    })),
  };
};

export interface AdminLandlordDetail {
  profile: AdminLandlordProfileRow;
  user: {
    id: number;
    fullName: string;
    phone: string;
    email: string | null;
    status: string;
    phoneVerifiedAt: Date | null;
    createdAt: Date;
  };
  identity: ReturnType<typeof idCardFields> & {
    isComplete: boolean;
    media: {
      front: { mediaId: number | null; url: string | null; expiresAt: string | null };
      back: { mediaId: number | null; url: string | null; expiresAt: string | null };
    };
  };
}

const mediaUrlOrNull = (
  media: MediaAssetAttributes | undefined,
): { url: string | null; expiresAt: string | null } => {
  if (
    media === undefined ||
    !env.cloudinary.configured ||
    (media.status !== 'uploaded' && media.status !== 'attached')
  ) {
    return { url: null, expiresAt: null };
  }

  const { url, expiresAt } = buildMediaUrlWithExpiry(media);
  return { url, expiresAt };
};

export const getLandlordApplicationDetail = async (
  userId: number,
): Promise<AdminLandlordDetail> => {
  const row = (await LandlordProfile.findByPk(userId, {
    include: [
      {
        model: User,
        as: 'user',
        required: true,
        attributes: [
          'id',
          'fullName',
          'phone',
          'email',
          'status',
          'phoneVerifiedAt',
          'createdAt',
        ],
        include: [
          {
            model: UserIdentity,
            as: 'identity',
            required: false,
            attributes: [
              'userId',
              'idCardNumber',
              'idCardHash',
              'idCardIssuedDate',
              'idCardIssuedPlace',
              'dateOfBirth',
              'gender',
              'hometown',
              'permanentAddress',
              'idCardFrontMediaId',
              'idCardBackMediaId',
              'updatedAt',
            ],
          },
        ],
      },
    ],
  })) as unknown as AdminLandlordRow | null;

  if (row === null || row.user === null || row.user === undefined) {
    throw appError('LANDLORD_APPLICATION_NOT_FOUND');
  }

  const identity = row.user.identity ?? null;
  const frontMediaId = identity?.idCardFrontMediaId ?? null;
  const backMediaId = identity?.idCardBackMediaId ?? null;
  const mediaIds = [frontMediaId, backMediaId].filter(
    (mediaId): mediaId is number => mediaId !== null,
  );
  const mediaRows =
    mediaIds.length === 0
      ? []
      : ((await MediaAsset.findAll({
          where: { id: { [Op.in]: mediaIds } },
        })) as unknown as MediaAssetAttributes[]);
  const mediaById = new Map(mediaRows.map((media) => [media.id, media]));
  const front = mediaUrlOrNull(
    frontMediaId === null ? undefined : mediaById.get(frontMediaId),
  );
  const back = mediaUrlOrNull(
    backMediaId === null ? undefined : mediaById.get(backMediaId),
  );

  const reviewer =
    row.reviewedBy === null
      ? null
      : ((await User.findByPk(row.reviewedBy, {
          attributes: ['id', 'fullName'],
        })) as unknown as Pick<UserAttributes, 'id' | 'fullName'> | null);

  return {
    profile: {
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
      reviewer:
        reviewer === null
          ? null
          : { id: reviewer.id, fullName: reviewer.fullName },
    },
    user: {
      id: row.user.id,
      fullName: row.user.fullName,
      phone: row.user.phone,
      email: row.user.email,
      status: row.user.status,
      phoneVerifiedAt: row.user.phoneVerifiedAt,
      createdAt: row.user.createdAt,
    },
    identity: {
      ...idCardFields(
        identity ?? {
          userId,
          idCardNumber: null,
          idCardHash: null,
          idCardIssuedDate: null,
          idCardIssuedPlace: null,
          dateOfBirth: null,
          gender: null,
          hometown: null,
          permanentAddress: null,
          idCardFrontMediaId: null,
          idCardBackMediaId: null,
          updatedAt: new Date(),
        },
      ),
      isComplete:
        identity !== null &&
        identity.idCardNumber !== null &&
        identity.idCardHash !== null &&
        identity.idCardFrontMediaId !== null &&
        identity.idCardBackMediaId !== null,
      media: {
        front: { mediaId: frontMediaId, ...front },
        back: { mediaId: backMediaId, ...back },
      },
    },
  };
};

const lockApplication = async (
  userId: number,
  transaction: import('sequelize').Transaction,
): Promise<AdminLandlordProfileRow> => {
  const user = (await User.findByPk(userId, {
    attributes: ['id'],
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as { id: number } | null;

  if (user === null) {
    throw appError('USER_NOT_FOUND');
  }

  const profile = (await LandlordProfile.findByPk(userId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  })) as unknown as AdminLandlordProfileRow | null;

  if (profile === null) {
    throw appError('LANDLORD_APPLICATION_NOT_FOUND');
  }

  return profile;
};

const notifyDecision = async (
  userId: number,
  title: string,
  message: string,
  transaction: import('sequelize').Transaction,
): Promise<void> => {
  await createNotification(
    {
      userId,
      title,
      message,
      relatedType: 'landlord_profile',
      relatedId: userId,
    },
    transaction,
  );
};

const ensureLandlordRole = async (
  actorId: number,
  userId: number,
  transaction: import('sequelize').Transaction,
  context: RequestContext,
): Promise<void> => {
  const assignment = await ensureRoleAssignmentInTransaction({
    userId,
    roleName: ROLE_NAMES.LANDLORD,
    scopeType: 'self',
    grantedBy: actorId,
    transaction,
  });

  if (assignment.created) {
    await recordActivity(
      {
        userId: actorId,
        actionType: 'role.assign',
        entityType: 'user_role',
        entityId: assignment.assignmentId,
        description: `Gán vai trò ${ROLE_NAMES.LANDLORD} cho người dùng ${userId}.`,
        newData: {
          userId,
          roleName: ROLE_NAMES.LANDLORD,
          scopeType: 'self',
        },
        context,
      },
      { transaction },
    );

    await revokeUserSessions(userId, context, {
      reason: 'admin',
      eventType: 'session_revoked',
      transaction,
    });
  }
};

const approveInTransaction = async (
  actorId: number,
  userId: number,
  context: RequestContext,
  transaction: import('sequelize').Transaction,
): Promise<void> => {
  await lockAdminRoleRow(transaction);
  const profile = await lockApplication(userId, transaction);

  if (profile.kycStatus !== 'pending') {
    throw appError('LANDLORD_KYC_INVALID_STATE');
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

  await LandlordProfile.update(
    {
      kycStatus: 'approved',
      rejectReason: null,
      reviewedBy: actorId,
      reviewedAt: new Date(),
    },
    { where: { userId }, transaction },
  );

  await ensureLandlordRole(actorId, userId, transaction, context);

  await notifyDecision(
    userId,
    'Hồ sơ chủ trọ đã được duyệt',
    'Chúc mừng! Hồ sơ chủ trọ của bạn đã được duyệt. Bạn có thể bắt đầu quản lý nhà cho thuê.',
    transaction,
  );

  await recordActivity(
    {
      userId: actorId,
      actionType: 'landlord.kyc.approve',
      entityType: 'landlord_profile',
      entityId: userId,
      description: `Duyệt hồ sơ chủ trọ của người dùng ${userId}.`,
      oldData: { kycStatus: profile.kycStatus },
      newData: { kycStatus: 'approved' },
      context,
    },
    { transaction },
  );
};

export const approveLandlordApplication = async (
  actorId: number,
  userId: number,
  context: RequestContext,
): Promise<AdminLandlordDetail> => {
  try {
    await withTransactionRetry((transaction) =>
      approveInTransaction(actorId, userId, context, transaction),
    );
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw appError('ROLE_ALREADY_ASSIGNED');
    }

    throw error;
  }

  await invalidateUserAccessCache(userId);

  return getLandlordApplicationDetail(userId);
};

export const rejectLandlordApplication = async (
  actorId: number,
  userId: number,
  reason: string,
  context: RequestContext,
): Promise<AdminLandlordDetail> => {
  await withTransactionRetry(async (transaction) => {
    const profile = await lockApplication(userId, transaction);

    if (profile.kycStatus !== 'pending') {
      throw appError('LANDLORD_KYC_INVALID_STATE');
    }

    await LandlordProfile.update(
      {
        kycStatus: 'rejected',
        rejectReason: reason,
        reviewedBy: actorId,
        reviewedAt: new Date(),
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

    await notifyDecision(
      userId,
      'Hồ sơ chủ trọ bị từ chối',
      `Hồ sơ chủ trọ của bạn đã bị từ chối. Lý do: ${reason}`,
      transaction,
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'landlord.kyc.reject',
        entityType: 'landlord_profile',
        entityId: userId,
        description: `Từ chối hồ sơ chủ trọ của người dùng ${userId}.`,
        oldData: { kycStatus: profile.kycStatus },
        newData: { kycStatus: 'rejected', rejectReason: reason },
        context,
      },
      { transaction },
    );
  });

  void bumpPublicCatalogCache();
  return getLandlordApplicationDetail(userId);
};

export const suspendLandlord = async (
  actorId: number,
  userId: number,
  reason: string,
  context: RequestContext,
): Promise<AdminLandlordDetail> => {
  await withTransactionRetry(async (transaction) => {
    const profile = await lockApplication(userId, transaction);

    if (profile.kycStatus !== 'approved') {
      throw appError('LANDLORD_KYC_INVALID_STATE');
    }

    await LandlordProfile.update(
      {
        kycStatus: 'suspended',
        rejectReason: reason,
        reviewedBy: actorId,
        reviewedAt: new Date(),
      },
      { where: { userId }, transaction },
    );

    // A suspended landlord's currently visible inventory must stop being
    // advertised immediately. Reinstatement intentionally does not republish:
    // listings remain hidden until they are explicitly reviewed/published again.
    const [hiddenPublishedHouseCount] = await House.update(
      { listingStatus: 'hidden', hiddenByAdmin: false, hiddenReason: null },
      {
        where: { landlordId: userId, listingStatus: 'published' },
        transaction,
      },
    );

    await revokeUserSessions(userId, context, {
      reason: 'admin',
      eventType: 'session_revoked',
      transaction,
    });

    await notifyDecision(
      userId,
      'Tài khoản chủ trọ bị đình chỉ',
      `Tài khoản chủ trọ của bạn đã bị đình chỉ. Lý do: ${reason}`,
      transaction,
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'landlord.kyc.suspend',
        entityType: 'landlord_profile',
        entityId: userId,
        description: `Đình chỉ tài khoản chủ trọ của người dùng ${userId}.`,
        oldData: { kycStatus: profile.kycStatus },
        newData: {
          kycStatus: 'suspended',
          rejectReason: reason,
          hiddenPublishedHouseCount,
        },
        context,
      },
      { transaction },
    );
  });

  await invalidateUserAccessCache(userId);
  void bumpPublicCatalogCache();

  return getLandlordApplicationDetail(userId);
};

export const reinstateLandlord = async (
  actorId: number,
  userId: number,
  context: RequestContext,
): Promise<AdminLandlordDetail> => {
  await withTransactionRetry(async (transaction) => {
    await lockAdminRoleRow(transaction);
    const profile = await lockApplication(userId, transaction);

    if (profile.kycStatus !== 'suspended') {
      throw appError('LANDLORD_KYC_INVALID_STATE');
    }

    await LandlordProfile.update(
      {
        kycStatus: 'approved',
        rejectReason: null,
        reviewedBy: actorId,
        reviewedAt: new Date(),
      },
      { where: { userId }, transaction },
    );

    await ensureLandlordRole(actorId, userId, transaction, context);

    await notifyDecision(
      userId,
      'Tài khoản chủ trọ đã được phục hồi',
      'Tài khoản chủ trọ của bạn đã được phục hồi và có thể tiếp tục hoạt động.',
      transaction,
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'landlord.kyc.reinstate',
        entityType: 'landlord_profile',
        entityId: userId,
        description: `Phục hồi tài khoản chủ trọ của người dùng ${userId}.`,
        oldData: { kycStatus: profile.kycStatus },
        newData: { kycStatus: 'approved' },
        context,
      },
      { transaction },
    );
  });

  await invalidateUserAccessCache(userId);

  return getLandlordApplicationDetail(userId);
};

export const updateLandlordCommission = async (
  actorId: number,
  userId: number,
  commissionPercent: string | null,
  context: RequestContext,
): Promise<AdminLandlordDetail> => {
  const numeric = commissionPercent === null ? null : Number(commissionPercent);

  if (
    numeric !== null &&
    (!Number.isFinite(numeric) || numeric < 0 || numeric > 100)
  ) {
    throw appError('COMMISSION_OUT_OF_RANGE');
  }

  const normalized = numeric === null ? null : numeric.toFixed(2);

  await withTransactionRetry(async (transaction) => {
    const profile = await lockApplication(userId, transaction);

    await LandlordProfile.update(
      { commissionPercent: normalized },
      { where: { userId }, transaction },
    );

    await recordActivity(
      {
        userId: actorId,
        actionType: 'landlord.commission.update',
        entityType: 'landlord_profile',
        entityId: userId,
        description: `Cập nhật hoa hồng chủ trọ ${userId}.`,
        oldData: { commissionPercent: profile.commissionPercent },
        newData: { commissionPercent: normalized },
        context,
      },
      { transaction },
    );
  });

  return getLandlordApplicationDetail(userId);
};
