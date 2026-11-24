import { createReadStream } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from 'cloudinary';
import { env } from '../../config/env';
import type { MediaAssetAttributes } from '../../models/media.models';
import { appError } from '../../utils/AppError';

let configured = false;

const ensureConfigured = (): void => {
  if (!env.cloudinary.configured) {
    throw appError('DEPENDENCY_FAILED', {
      message: 'Dịch vụ lưu trữ ảnh chưa được cấu hình.',
    });
  }

  if (!configured) {
    cloudinary.config({
      cloud_name: env.cloudinary.cloudName,
      api_key: env.cloudinary.apiKey,
      api_secret: env.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }
};

export const buildCloudinaryPublicId = (purpose: string): string =>
  `${env.cloudinary.folderPrefix}/${purpose}/${randomUUID()}`;

export interface CloudinaryUploadInput {
  path: string;
  publicId: string;
  purpose: string;
  deliveryType: 'upload' | 'authenticated';
  resourceType: 'image' | 'raw';
}

export const uploadToCloudinary = async (
  input: CloudinaryUploadInput,
): Promise<UploadApiResponse> => {
  ensureConfigured();

  const options: UploadApiOptions = {
    public_id: input.publicId,
    resource_type: input.resourceType,
    type: input.deliveryType,
    overwrite: false,
    unique_filename: false,
    use_filename: false,
    invalidate: true,
  };

  return new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error !== undefined) {
        reject(error);
        return;
      }

      if (result === undefined) {
        reject(new Error('Cloudinary returned an empty response'));
        return;
      }

      resolve(result);
    });

    createReadStream(input.path)
      .on('error', reject)
      .pipe(stream);
  });
};

export const destroyCloudinaryAsset = async (
  media: Pick<MediaAssetAttributes, 'publicId' | 'resourceType' | 'deliveryType'>,
): Promise<void> => {
  ensureConfigured();

  const result = await cloudinary.uploader.destroy(media.publicId, {
    resource_type: media.resourceType,
    type: media.deliveryType,
    invalidate: true,
  });

  const outcome = (result as { result?: string } | null)?.result;

  if (outcome !== 'ok' && outcome !== 'not found') {
    throw new Error(`Cloudinary destroy failed: ${outcome ?? 'unknown'}`);
  }
};

export const buildMediaUrl = (
  media: Pick<
    MediaAssetAttributes,
    'publicId' | 'format' | 'resourceType' | 'deliveryType'
  >,
): string => {
  ensureConfigured();

  if (media.deliveryType === 'upload') {
    return cloudinary.url(`${media.publicId}.${media.format}`, {
      secure: true,
      resource_type: media.resourceType,
      type: 'upload',
    });
  }

  const expiresAt = Math.floor(Date.now() / 1000) + env.upload.signedUrlTtlSeconds;

  if (media.resourceType === 'raw') {
    return cloudinary.utils.private_download_url(
      `${media.publicId}.${media.format}`,
      '',
      {
        resource_type: 'raw',
        type: 'authenticated',
        expires_at: expiresAt,
      },
    );
  }

  return cloudinary.utils.private_download_url(media.publicId, media.format, {
    resource_type: media.resourceType,
    type: 'authenticated',
    expires_at: expiresAt,
  });
};
