import { unlink } from 'node:fs/promises';
import { Op } from 'sequelize';
import { toPublicUser } from '../mappers/user.mapper';
import { MediaAsset, type MediaAssetAttributes } from '../models';
import type { PublicUser, RoleSummary } from '../types/user';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { assertUserActive } from '../utils/userStatus';
import type { UpdateMeInput } from '../validators/me.validator';
import {
  createPendingMedia,
  queueMediaDeletion,
  resolveMediaUrl,
  uploadPendingMedia,
} from './media/media.service';
import { IMAGE_UPLOAD_TARGETS } from './media/media.constants';
import { processImage } from './media/image.processor';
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

export const uploadMyAvatar = async (
  userId: number,
  file: Express.Multer.File | undefined,
): Promise<PublicUser> => {
  if (file === undefined) {
    throw appError('VALIDATION_ERROR', {
      details: [{ field: 'file', message: 'Vui lòng chọn ảnh đại diện.' }],
    });
  }

  const target = IMAGE_UPLOAD_TARGETS.avatar;
  let processedPath: string | null = null;

  try {
    const activeUser = await getAuthenticatedUser(userId);
    assertUserActive(activeUser);

    const processed = await processImage(file.path, target);
    processedPath = processed.path;

    const pending = await createPendingMedia({
      processed,
      purpose: target.purpose,
      deliveryType: target.deliveryType,
      uploadedBy: userId,
    });

    let uploaded: MediaAssetAttributes;

    try {
      uploaded = await uploadPendingMedia(pending, processed.path);
    } catch {
      throw appError('DEPENDENCY_FAILED', {
        message: 'Không thể tải ảnh lên dịch vụ lưu trữ.',
      });
    }

    const { user, previousMediaId } = await withTransactionRetry(async (transaction) => {
      const lockedUser = await getAuthenticatedUser(userId, {
        transaction,
        lockForUpdate: true,
      });
      assertUserActive(lockedUser);

      const oldMediaId = lockedUser.avatarMediaId;

      const [attached] = await MediaAsset.update(
        { status: 'attached', attachedAt: new Date() },
        {
          where: { id: uploaded.id, status: { [Op.in]: ['pending', 'uploaded'] } },
          transaction,
        },
      );

      if (attached !== 1) {
        throw appError('STATE_CONFLICT', {
          message: 'Ảnh đã bị thu hồi, vui lòng tải lên lại.',
        });
      }

      if (oldMediaId !== null && oldMediaId !== uploaded.id) {
        await MediaAsset.update(
          { status: 'delete_pending' },
          { where: { id: oldMediaId, status: 'attached' }, transaction },
        );
      }

      await lockedUser.update({ avatarMediaId: uploaded.id }, { transaction });

      return { user: lockedUser, previousMediaId: oldMediaId };
    });

    if (previousMediaId !== null && previousMediaId !== uploaded.id) {
      await queueMediaDeletion(previousMediaId);
    }

    return toPublicUser(user, await resolveMediaUrl(user.avatarMediaId));
  } finally {
    await unlink(file.path).catch(() => undefined);

    if (processedPath !== null) {
      await unlink(processedPath).catch(() => undefined);
    }
  }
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
