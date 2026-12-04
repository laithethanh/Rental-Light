import { toPublicUser } from '../mappers/user.mapper';
import { MediaAsset, type MediaAssetAttributes } from '../models';
import type { PublicUser, RoleSummary } from '../types/user';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { assertUserActive } from '../utils/userStatus';
import type { UpdateMeInput } from '../validators/me.validator';
import { attachMedia } from './media/mediaAttachment.service';
import { queueMediaDeletion, resolveMediaUrl } from './media/media.service';
import { getActiveRoleAssignments } from './rbac.service';
import { getAuthenticatedUser } from './user.service';

export interface MyProfileResult {
  user: PublicUser;
  roles: RoleSummary[];
}

export const getMyProfile = async (userId: number): Promise<MyProfileResult> => {
  const user = await getAuthenticatedUser(userId);
  const roles = await getActiveRoleAssignments(userId);

  return {
    user: toPublicUser(user, await resolveMediaUrl(user.avatarMediaId)),
    roles,
  };
};

export const updateMyProfile = async (
  userId: number,
  input: UpdateMeInput,
): Promise<PublicUser> => {
  const user = await withTransactionRetry(async (transaction) => {
    const lockedUser = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(lockedUser);

    await lockedUser.update({ fullName: input.fullName }, { transaction });

    return lockedUser;
  });

  return toPublicUser(user, await resolveMediaUrl(user.avatarMediaId));
};

export const attachMyAvatar = async (
  userId: number,
  mediaId: number,
): Promise<PublicUser> => {
  const { user, previousMediaId } = await withTransactionRetry(async (transaction) => {
    const lockedUser = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(lockedUser);

    const media = (await MediaAsset.findByPk(mediaId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as unknown as MediaAssetAttributes | null;

    if (media === null) {
      throw appError('UPLOAD_NOT_FOUND');
    }

    if (media.uploadedBy !== userId) {
      throw appError('FORBIDDEN');
    }

    if (media.purpose !== 'avatar') {
      throw appError('UPLOAD_CONTENT_MISMATCH', {
        message: 'Tệp đã chọn không phải ảnh đại diện.',
      });
    }

    if (media.status !== 'uploaded' && media.status !== 'attached') {
      throw appError('STATE_CONFLICT', {
        message: 'Ảnh đại diện chưa sẵn sàng, vui lòng thử lại.',
      });
    }

    if (media.status === 'attached' && lockedUser.avatarMediaId !== media.id) {
      throw appError('STATE_CONFLICT', {
        message: 'Ảnh đại diện đã được gắn vào tài khoản khác.',
      });
    }

    const oldMediaId = lockedUser.avatarMediaId;

    if (oldMediaId === media.id) {
      return { user: lockedUser, previousMediaId: null };
    }

    await attachMedia({
      mediaId: media.id,
      actorId: userId,
      purpose: 'avatar',
      transaction,
      attach: async () => {
        if (oldMediaId !== null) {
          await MediaAsset.update(
            { status: 'delete_pending' },
            { where: { id: oldMediaId, status: 'attached' }, transaction },
          );
        }

        await lockedUser.update({ avatarMediaId: media.id }, { transaction });
      },
    });

    return { user: lockedUser, previousMediaId: oldMediaId };
  });

  if (previousMediaId !== null) {
    await queueMediaDeletion(previousMediaId);
  }

  return toPublicUser(user, await resolveMediaUrl(user.avatarMediaId));
};

export const deleteMyAvatar = async (userId: number): Promise<PublicUser> => {
  const { user, previousMediaId } = await withTransactionRetry(async (transaction) => {
    const lockedUser = await getAuthenticatedUser(userId, {
      transaction,
      lockForUpdate: true,
    });
    assertUserActive(lockedUser);

    const oldMediaId = lockedUser.avatarMediaId;

    if (oldMediaId !== null) {
      await lockedUser.update({ avatarMediaId: null }, { transaction });
      await MediaAsset.update(
        { status: 'delete_pending' },
        { where: { id: oldMediaId, status: 'attached' }, transaction },
      );
    }

    return { user: lockedUser, previousMediaId: oldMediaId };
  });

  if (previousMediaId !== null) {
    await queueMediaDeletion(previousMediaId);
  }

  return toPublicUser(user, null);
};
