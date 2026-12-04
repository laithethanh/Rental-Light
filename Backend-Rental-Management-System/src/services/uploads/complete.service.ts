import { unlink } from 'node:fs/promises';
import { UniqueConstraintError } from 'sequelize';
import { env } from '../../config/env';
import {
  MediaAsset,
  type MediaAssetAttributes,
  type MediaPurpose,
  type MediaResourceType,
} from '../../models/media.models';
import { AppError, appError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import {
  buildMediaUrlWithExpiry,
  downloadCloudinaryAssetToTemp,
  fetchRemoteHead,
  getCloudinaryResource,
  type CloudinaryResource,
} from '../media/cloudinary.client';
import { queueMediaDeletion, toPlainMedia } from '../media/media.service';
import { buildObjectKeyFromPublicId, normalizePublicId } from './objectKey';
import { getUploadPolicy, normalizeMimeType } from './upload.policy';
import { isPdfHead, readHead } from './mediaSignatures';
import {
  MalwareDetectedError,
  MalwareScannerUnavailableError,
  scanFile,
} from './malwareScanner';

export interface CompleteInput {
  mediaId: number;
  objectKey?: string;
}

export interface CompleteResult {
  mediaId: number;
  objectKey: string;
  url: string;
  expiresAt: string | null;
  purpose: MediaPurpose;
  resourceType: MediaResourceType;
  format: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  status: 'uploaded' | 'attached';
}

const normalizeFormat = (format: string): string => {
  const normalized = format.toLowerCase();
  return normalized === 'jpeg' ? 'jpg' : normalized;
};

const truncate = (message: string): string => message.slice(0, 500);

const detectImageFormat = (head: Buffer): 'jpg' | 'png' | 'webp' | null => {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return 'jpg';
  }

  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    return 'png';
  }

  if (
    head.length >= 12 &&
    head.toString('ascii', 0, 4) === 'RIFF' &&
    head.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
};

const toResult = (media: MediaAssetAttributes): CompleteResult => {
  const { url, expiresAt } = buildMediaUrlWithExpiry(media);

  return {
    mediaId: media.id,
    objectKey: buildObjectKeyFromPublicId(media.publicId, media.format),
    url,
    expiresAt,
    purpose: media.purpose,
    resourceType: media.resourceType,
    format: media.format,
    mimeType: media.mimeType,
    bytes: media.bytes,
    width: media.width,
    height: media.height,
    status: media.status === 'attached' ? 'attached' : 'uploaded',
  };
};

const reloadMedia = async (mediaId: number): Promise<MediaAssetAttributes | null> => {
  const media = (await MediaAsset.findByPk(mediaId)) as unknown as MediaAssetAttributes | null;
  return media === null ? null : toPlainMedia(media);
};

const resetToPending = async (mediaId: number, message: string): Promise<void> => {
  await MediaAsset.update(
    { status: 'pending', errorMessage: truncate(message) },
    { where: { id: mediaId, status: 'verifying' } },
  );
};

const rejectAndDelete = async (mediaId: number, message: string): Promise<void> => {
  await MediaAsset.update(
    { status: 'delete_pending', errorMessage: truncate(message) },
    { where: { id: mediaId, status: 'verifying' } },
  );
  await queueMediaDeletion(mediaId);
};

const validateResource = (
  media: MediaAssetAttributes,
  resource: CloudinaryResource,
  policyMaxBytes: number,
): { format: string; mimeType: string; publicId: string } => {
  const format = normalizeFormat(resource.format);

  if (resource.bytes <= 0 || resource.bytes > policyMaxBytes) {
    throw appError('UPLOAD_TOO_LARGE', {
      details: [{ field: 'size', maxBytes: policyMaxBytes }],
    });
  }

  if (format !== media.format) {
    throw appError('UPLOAD_CONTENT_MISMATCH', {
      message: 'Định dạng tệp không khớp với khai báo.',
    });
  }

  if (
    resource.resource_type !== media.resourceType ||
    resource.type !== media.deliveryType
  ) {
    throw appError('UPLOAD_CONTENT_MISMATCH', {
      message: 'Loại tệp không khớp với khai báo.',
    });
  }

  const declaredMime =
    format === 'pdf'
      ? 'application/pdf'
      : format === 'jpg'
        ? 'image/jpeg'
        : `image/${format}`;
  const normalizedMime = normalizeMimeType(declaredMime);

  if (media.mimeType !== normalizedMime) {
    throw appError('UPLOAD_CONTENT_MISMATCH', {
      message: 'Kiểu nội dung tệp không khớp với khai báo.',
    });
  }

  return {
    format,
    mimeType: normalizedMime,
    publicId: normalizePublicId(resource.public_id, format),
  };
};

const verifyPdfContent = async (
  media: MediaAssetAttributes,
  publicId: string,
  format: string,
  policyMaxBytes: number,
  shouldScan: boolean,
): Promise<string | null> => {
  const downloaded = await downloadCloudinaryAssetToTemp(
    { ...media, publicId, format },
    policyMaxBytes,
  );

  try {
    const head = await readHead(downloaded.path);

    if (!isPdfHead(head)) {
      throw appError('UPLOAD_CONTENT_MISMATCH', {
        message: 'Tệp không phải PDF hợp lệ.',
      });
    }

    if (shouldScan) {
      await scanFile(downloaded.path);
    }

    return downloaded.sha256;
  } finally {
    await unlink(downloaded.path).catch(() => undefined);
  }
};

const verifyImageContent = async (
  media: MediaAssetAttributes,
  publicId: string,
  format: string,
): Promise<void> => {
  let head: Buffer | null;

  try {
    head = await fetchRemoteHead({ ...media, publicId, format });
  } catch {
    logger.warn('media_signature_check_failed', {
      operation: 'verify-signature',
      purpose: media.purpose,
    });
    throw appError('DEPENDENCY_FAILED', {
      message: 'Không thể xác minh tệp tải lên, vui lòng thử lại.',
    });
  }

  if (head === null) {
    throw appError('DEPENDENCY_FAILED', {
      message: 'Không thể xác minh tệp tải lên, vui lòng thử lại.',
    });
  }

  const detected = detectImageFormat(head);

  if (detected !== format) {
    throw appError('UPLOAD_CONTENT_MISMATCH', {
      message: 'Nội dung tệp không khớp với loại ảnh.',
    });
  }
};

export const completeUpload = async (
  userId: number,
  input: CompleteInput,
): Promise<CompleteResult> => {
  const media = await reloadMedia(input.mediaId);

  if (media === null) {
    throw appError('UPLOAD_NOT_FOUND');
  }

  if (media.uploadedBy !== userId) {
    throw appError('FORBIDDEN');
  }

  if (media.status === 'uploaded' || media.status === 'attached') {
    return toResult(media);
  }

  if (media.status === 'verifying') {
    throw appError('STATE_CONFLICT', {
      message: 'Tệp đang được xác minh, vui lòng thử lại.',
    });
  }

  if (media.status !== 'pending') {
    throw appError('UPLOAD_NOT_FOUND');
  }

  const expiresAt =
    new Date(media.createdAt).getTime() + env.upload.presignTtlMinutes * 60_000;

  if (expiresAt < Date.now()) {
    const [claimedExpired] = await MediaAsset.update(
      { status: 'delete_pending', errorMessage: 'Presign expired' },
      { where: { id: media.id, status: 'pending' } },
    );

    if (claimedExpired === 1) {
      await queueMediaDeletion(media.id);
    }

    throw appError('UPLOAD_NOT_FOUND', {
      message: 'Yêu cầu tải tệp đã hết hạn.',
    });
  }

  const [claimed] = await MediaAsset.update(
    { status: 'verifying', errorMessage: null },
    { where: { id: media.id, status: 'pending' } },
  );

  if (claimed !== 1) {
    const current = await reloadMedia(media.id);

    if (current !== null && (current.status === 'uploaded' || current.status === 'attached')) {
      return toResult(current);
    }

    if (current?.status === 'verifying') {
      throw appError('STATE_CONFLICT', {
        message: 'Tệp đang được xác minh, vui lòng thử lại.',
      });
    }

    throw appError('UPLOAD_NOT_FOUND');
  }

  try {
    const policy = getUploadPolicy(media.purpose);
    const resource = await getCloudinaryResource(
      media.publicId,
      media.resourceType,
      media.deliveryType,
    );

    if (resource === null) {
      throw appError('UPLOAD_NOT_FOUND', {
        message: 'Chưa tìm thấy tệp trên dịch vụ lưu trữ. Vui lòng thử lại sau khi tải lên.',
      });
    }

    const storedMaxBytes = Math.min(policy.maxBytes, env.upload.maxStoredBytes);
    const validated = validateResource(media, resource, storedMaxBytes);
    const expectedObjectKey = buildObjectKeyFromPublicId(
      validated.publicId,
      validated.format,
    );

    if (input.objectKey !== undefined && input.objectKey !== expectedObjectKey) {
      throw appError('UPLOAD_CONTENT_MISMATCH', {
        message: 'Khóa tệp không khớp với yêu cầu tải lên.',
      });
    }

    let sha256: string | null = null;

    if (validated.format === 'pdf') {
      sha256 = await verifyPdfContent(
        media,
        validated.publicId,
        validated.format,
        storedMaxBytes,
        policy.scan,
      );
    } else {
      await verifyImageContent(media, validated.publicId, validated.format);
    }

    const [updated] = await MediaAsset.update(
      {
        publicId: validated.publicId,
        assetId: resource.asset_id ?? null,
        bytes: resource.bytes,
        width: resource.width ?? null,
        height: resource.height ?? null,
        format: validated.format,
        mimeType: validated.mimeType,
        sha256,
        status: 'uploaded',
        errorMessage: null,
      },
      { where: { id: media.id, status: 'verifying' } },
    );

    if (updated !== 1) {
      const current = await reloadMedia(media.id);

      if (current !== null && (current.status === 'uploaded' || current.status === 'attached')) {
        return toResult(current);
      }

      throw appError('STATE_CONFLICT', {
        message: 'Tệp đã được xử lý bởi yêu cầu khác.',
      });
    }

    return toResult({
      ...media,
      publicId: validated.publicId,
      assetId: resource.asset_id ?? null,
      bytes: resource.bytes,
      width: resource.width ?? null,
      height: resource.height ?? null,
      format: validated.format,
      mimeType: validated.mimeType,
      sha256,
      status: 'uploaded',
      errorMessage: null,
    });
  } catch (error: unknown) {
    if (error instanceof UniqueConstraintError) {
      await resetToPending(media.id, 'Cloudinary asset conflict');
      throw appError('STATE_CONFLICT', {
        message: 'Tệp đã được đăng ký bởi bản ghi khác.',
      });
    }

    if (error instanceof MalwareDetectedError) {
      await rejectAndDelete(media.id, 'Malware detected');
      throw appError('UPLOAD_REJECTED_MALWARE');
    }

    if (error instanceof MalwareScannerUnavailableError) {
      await resetToPending(media.id, error.message);
      throw appError('DEPENDENCY_FAILED', {
        message: 'Không thể quét tệp lúc này, vui lòng thử lại.',
      });
    }

    if (error instanceof Error && error.message === 'FILE_TOO_LARGE') {
      await rejectAndDelete(media.id, 'File too large');
      throw appError('UPLOAD_TOO_LARGE');
    }

    if (error instanceof AppError) {
      if (
        error.code === 'UPLOAD_CONTENT_MISMATCH' ||
        error.code === 'UPLOAD_TOO_LARGE' ||
        error.code === 'UPLOAD_TYPE_NOT_ALLOWED'
      ) {
        await rejectAndDelete(media.id, error.message);
        throw error;
      }

      if (error.code === 'UPLOAD_NOT_FOUND' || error.code === 'DEPENDENCY_FAILED') {
        await resetToPending(media.id, error.message);
        throw error;
      }

      throw error;
    }

    const message = error instanceof Error ? error.message : 'Unknown upload verification error';
    await resetToPending(media.id, message);

    logger.error('media_complete_failed', {
      errorType: 'cloudinary',
      operation: 'complete',
      purpose: media.purpose,
    });

    throw appError('DEPENDENCY_FAILED', {
      message: 'Không thể xác minh tệp tải lên.',
    });
  }
};
