import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rename, stat, unlink } from 'node:fs/promises';
import {
  MediaAsset,
  type MediaAssetAttributes,
  type MediaPurpose,
  type MediaResourceType,
} from '../../models/media.models';
import { appError } from '../../utils/AppError';
import { buildMediaUrlWithExpiry } from '../media/cloudinary.client';
import { processImage } from '../media/image.processor';
import { IMAGE_UPLOAD_TARGETS } from '../media/media.constants';
import { uploadPendingMedia } from '../media/media.service';
import { isPdfHead, readHead } from './mediaSignatures';
import {
  MalwareDetectedError,
  MalwareScannerUnavailableError,
  scanFile,
} from './malwareScanner';
import { buildObjectKey, buildObjectKeyFromPublicId, splitObjectKey } from './objectKey';
import {
  assertMimeAllowed,
  assertSizeAllowed,
  getFormatForMime,
  getResourceTypeForMime,
  getUploadPolicy,
} from './upload.policy';

export interface ProxyUploadResult {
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

const sha256File = async (path: string): Promise<string> => {
  const hash = createHash('sha256');

  for await (const chunk of createReadStream(path)) {
    hash.update(chunk as Buffer);
  }

  return hash.digest('hex');
};

const toResult = (media: MediaAssetAttributes): ProxyUploadResult => {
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

export const uploadMediaThroughServer = async (
  userId: number,
  purpose: MediaPurpose,
  file: Express.Multer.File,
): Promise<ProxyUploadResult> => {
  const policy = getUploadPolicy(purpose);
  const mimeType = assertMimeAllowed(policy, file.mimetype);
  const format = getFormatForMime(mimeType);

  if (format === null) {
    throw appError('UPLOAD_TYPE_NOT_ALLOWED');
  }

  let inputPath = file.path;
  let processedPath: string | null = null;

  try {
    let bytes: number;
    let finalFormat: string;
    let finalMimeType: string;
    let width: number | null;
    let height: number | null;
    let sha256: string;

    if (format === 'pdf') {
      const pdfHead = await readHead(inputPath);

      if (!isPdfHead(pdfHead)) {
        throw appError('UPLOAD_TYPE_NOT_ALLOWED');
      }

      const fileStat = await stat(inputPath);
      assertSizeAllowed(policy, fileStat.size);

      if (policy.scan) {
        try {
          await scanFile(inputPath);
        } catch (error: unknown) {
          if (error instanceof MalwareDetectedError) {
            throw appError('UPLOAD_REJECTED_MALWARE');
          }

          if (error instanceof MalwareScannerUnavailableError) {
            throw appError('DEPENDENCY_FAILED', {
              message: 'Không thể kiểm tra an toàn tệp.',
            });
          }

          throw error;
        }
      }

      const pdfPath = `${inputPath}.pdf`;
      await rename(inputPath, pdfPath);
      inputPath = pdfPath;

      bytes = fileStat.size;
      finalFormat = 'pdf';
      finalMimeType = 'application/pdf';
      width = null;
      height = null;
      sha256 = await sha256File(pdfPath);
    } else {
      const processed = await processImage(inputPath, IMAGE_UPLOAD_TARGETS[purpose]);
      processedPath = processed.path;

      bytes = processed.bytes;
      finalFormat = processed.format;
      finalMimeType = processed.mimeType;
      width = processed.width;
      height = processed.height;
      sha256 = processed.sha256;
    }

    assertSizeAllowed(policy, bytes);

    const objectKey = buildObjectKey({
      purpose,
      ownerId: userId,
      format: finalFormat,
      deliveryType: policy.deliveryType,
    });
    const { publicId } = splitObjectKey(objectKey, finalFormat);

    const media = (await MediaAsset.create({
      publicId,
      assetId: null,
      resourceType: getResourceTypeForMime(finalMimeType),
      deliveryType: policy.deliveryType,
      format: finalFormat,
      mimeType: finalMimeType,
      bytes,
      width,
      height,
      sha256,
      purpose,
      status: 'pending',
      uploadedBy: userId,
      errorMessage: null,
      attachedAt: null,
      deletedAt: null,
    })) as unknown as MediaAssetAttributes;

    let uploaded: MediaAssetAttributes;

    try {
      uploaded = await uploadPendingMedia(media, processedPath ?? inputPath);
    } catch {
      throw appError('DEPENDENCY_FAILED', {
        message: 'Không thể tải tệp lên dịch vụ lưu trữ.',
      });
    }

    return toResult(uploaded);
  } finally {
    await unlink(inputPath).catch(() => undefined);

    if (processedPath !== null) {
      await unlink(processedPath).catch(() => undefined);
    }
  }
};
