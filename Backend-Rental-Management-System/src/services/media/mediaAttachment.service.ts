import type { Transaction } from 'sequelize';
import {
  MediaAsset,
  type MediaAssetAttributes,
  type MediaPurpose,
} from '../../models/media.models';
import { appError } from '../../utils/AppError';

export interface AttachMediaInput {
  mediaId: number;
  actorId: number;
  purpose: MediaPurpose;
  transaction: Transaction;
  attach: (media: MediaAssetAttributes) => Promise<void>;
}

export const attachMedia = async (input: AttachMediaInput): Promise<MediaAssetAttributes> => {
  const media = (await MediaAsset.findByPk(input.mediaId, {
    transaction: input.transaction,
    lock: input.transaction.LOCK.UPDATE,
  })) as unknown as MediaAssetAttributes | null;

  if (media === null) {
    throw appError('UPLOAD_NOT_FOUND');
  }

  if (media.uploadedBy !== input.actorId) {
    throw appError('FORBIDDEN');
  }

  if (media.purpose !== input.purpose) {
    throw appError('UPLOAD_CONTENT_MISMATCH');
  }

  if (media.status !== 'uploaded') {
    throw appError('STATE_CONFLICT', {
      message: 'Tệp đã được thu hồi, vui lòng tải lên lại.',
    });
  }

  await input.attach(media);

  const attachedAt = new Date();
  const [attached] = await MediaAsset.update(
    { status: 'attached', attachedAt },
    {
      where: { id: media.id, status: 'uploaded' },
      transaction: input.transaction,
    },
  );

  if (attached !== 1) {
    throw appError('STATE_CONFLICT', {
      message: 'Tệp đã được thu hồi, vui lòng tải lên lại.',
    });
  }

  const mediaData = (media as unknown as {
    get?: (options: { plain: true }) => MediaAssetAttributes;
  }).get?.({ plain: true }) ?? media;

  return {
    ...mediaData,
    status: 'attached',
    attachedAt,
  };
};
