import { Op } from 'sequelize';
import { env } from '../../config/env';
import { MediaAsset, type MediaAssetAttributes, type MediaPurpose } from '../../models/media.models';
import type { ProcessedImage } from '../../types/upload';
import { appError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { Semaphore } from '../../utils/semaphore';
import {
  buildCloudinaryPublicId,
  buildMediaUrl,
  destroyCloudinaryAsset,
  uploadToCloudinary,
} from './cloudinary.client';

const uploadSemaphore = new Semaphore(env.upload.concurrency);

export interface PendingMediaInput {
  processed: ProcessedImage;
  purpose: MediaPurpose;
  deliveryType: 'upload' | 'authenticated';
  uploadedBy: number;
}

export const createPendingMedia = async (
  input: PendingMediaInput,
): Promise<MediaAssetAttributes> => {
  const media = await MediaAsset.create({
    publicId: buildCloudinaryPublicId(input.purpose),
    assetId: null,
    resourceType: 'image',
    deliveryType: input.deliveryType,
    format: input.processed.format,
    mimeType: input.processed.mimeType,
    bytes: input.processed.bytes,
    width: input.processed.width,
    height: input.processed.height,
    sha256: input.processed.sha256,
    purpose: input.purpose,
    status: 'pending',
    uploadedBy: input.uploadedBy,
    errorMessage: null,
    attachedAt: null,
    deletedAt: null,
  });

  return media as unknown as MediaAssetAttributes;
};

export const uploadPendingMedia = async (
  media: MediaAssetAttributes,
  path: string,
): Promise<MediaAssetAttributes> => {
  try {
    const result = await uploadSemaphore.run(() =>
      uploadToCloudinary({
        path,
        publicId: media.publicId,
        purpose: media.purpose,
        deliveryType: media.deliveryType,
        resourceType: media.resourceType,
      }),
    );

    await MediaAsset.update(
      {
        assetId: result.asset_id ?? null,
        bytes: result.bytes,
        width: result.width ?? media.width,
        height: result.height ?? media.height,
        format: result.format ?? media.format,
        status: 'uploaded',
        errorMessage: null,
      },
      { where: { id: media.id } },
    );

    return {
      ...media,
      id: media.id,
      assetId: result.asset_id ?? null,
      bytes: result.bytes,
      width: result.width ?? media.width,
      height: result.height ?? media.height,
      format: result.format ?? media.format,
      status: 'uploaded',
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Cloudinary upload failed';

    await MediaAsset.update(
      { status: 'failed', errorMessage: message.slice(0, 500) },
      { where: { id: media.id } },
    );

    logger.error('media_upload_failed', {
      errorType: 'cloudinary',
      operation: 'upload',
      purpose: media.purpose,
    });

    throw error;
  }
};

export const resolveMediaUrl = async (mediaId: number | null): Promise<string | null> => {
  if (mediaId === null) {
    return null;
  }

  const media = (await MediaAsset.findByPk(mediaId)) as unknown as MediaAssetAttributes | null;

  if (media === null || media.status === 'deleted') {
    return null;
  }

  return buildMediaUrl(media);
};

export const resolveMediaUrls = async (
  mediaIds: readonly number[],
): Promise<Map<number, string>> => {
  const uniqueIds = [...new Set(mediaIds)];

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const rows = (await MediaAsset.findAll({
    where: { id: { [Op.in]: uniqueIds }, status: { [Op.ne]: 'deleted' } },
  })) as unknown as MediaAssetAttributes[];

  return new Map(rows.map((media) => [media.id, buildMediaUrl(media)]));
};

export const markMediaAttached = async (mediaId: number): Promise<void> => {
  const [affected] = await MediaAsset.update(
    { status: 'attached', attachedAt: new Date() },
    { where: { id: mediaId, status: { [Op.in]: ['pending', 'uploaded'] } } },
  );

  if (affected !== 1) {
    throw appError('STATE_CONFLICT', {
      message: 'Tệp đã bị thu hồi, vui lòng tải lên lại.',
    });
  }
};

export const queueMediaDeletion = async (mediaId: number): Promise<void> => {
  const media = (await MediaAsset.findByPk(mediaId)) as unknown as MediaAssetAttributes | null;

  if (media === null || media.status === 'deleted') {
    return;
  }

  if (media.status !== 'delete_pending') {
    const [claimed] = await MediaAsset.update(
      { status: 'delete_pending' },
      { where: { id: mediaId, status: { [Op.notIn]: ['deleted', 'delete_pending'] } } },
    );

    if (claimed !== 1) {
      return;
    }
  }

  try {
    await destroyCloudinaryAsset(media);
    await MediaAsset.update(
      { status: 'deleted', deletedAt: new Date() },
      { where: { id: mediaId, status: 'delete_pending' } },
    );
  } catch {
    logger.warn('media_delete_deferred', {
      operation: 'delete',
      purpose: media.purpose,
    });
  }
};
