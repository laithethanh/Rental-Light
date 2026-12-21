import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { v2 as cloudinary, type UploadApiOptions, type UploadApiResponse } from 'cloudinary';
import { env } from '../../config/env';
import type { MediaAssetAttributes, MediaDeliveryType, MediaResourceType } from '../../models/media.models';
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
  format?: string;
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
    ...(input.format === undefined ? {} : { format: input.format }),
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

export interface SignedUploadInput {
  publicId: string;
  deliveryType: MediaDeliveryType;
  resourceType: MediaResourceType;
  allowedFormats: readonly string[];
  transformation: string | null;
}

export interface SignedUploadParams {
  url: string;
  params: Record<string, string | number>;
}

export const createSignedUploadParams = (
  input: SignedUploadInput,
): SignedUploadParams => {
  ensureConfigured();

  const timestamp = Math.floor(Date.now() / 1000);
  const params: Record<string, string | number> = {
    public_id: input.publicId,
    type: input.deliveryType,
    overwrite: 'false',
    invalidate: 'true',
    unique_filename: 'false',
    use_filename: 'false',
    timestamp,
  };

  if (input.allowedFormats.length > 0) {
    params.allowed_formats = input.allowedFormats.join(',');
  }

  if (input.transformation !== null) {
    params.transformation = input.transformation;
  }

  const signature = cloudinary.utils.api_sign_request(
    params as Record<string, string | number>,
    env.cloudinary.apiSecret,
  );

  return {
    url: `https://api.cloudinary.com/v1_1/${env.cloudinary.cloudName}/${input.resourceType}/upload`,
    params: {
      ...params,
      api_key: env.cloudinary.apiKey,
      signature,
    },
  };
};

export interface CloudinaryResource {
  public_id: string;
  asset_id?: string | null;
  bytes: number;
  width?: number;
  height?: number;
  format: string;
  resource_type: string;
  type: string;
  secure_url?: string;
}

const isNotFoundError = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as { http_code?: number; error?: { http_code?: number } };

  return candidate.http_code === 404 || candidate.error?.http_code === 404;
};

export const getCloudinaryResource = async (
  publicId: string,
  resourceType: MediaResourceType,
  deliveryType: MediaDeliveryType,
): Promise<CloudinaryResource | null> => {
  ensureConfigured();

  try {
    return (await cloudinary.api.resource(publicId, {
      resource_type: resourceType,
      type: deliveryType,
    })) as CloudinaryResource;
  } catch (error: unknown) {
    if (isNotFoundError(error)) {
      return null;
    }

    throw error;
  }
};

export const destroyCloudinaryAsset = async (
  media: Pick<
    MediaAssetAttributes,
    'publicId' | 'format' | 'resourceType' | 'deliveryType'
  >,
): Promise<void> => {
  if (media.publicId.startsWith('seed-')) {
    return;
  }

  ensureConfigured();

  const candidates =
    media.resourceType === 'raw'
      ? [...new Set([deliveryName(media), media.publicId])]
      : [media.publicId];

  for (const [index, publicId] of candidates.entries()) {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: media.resourceType,
      type: media.deliveryType,
      invalidate: true,
    });

    const outcome = (result as { result?: string } | null)?.result;

    if (outcome === 'ok') {
      return;
    }

    if (outcome === 'not found' && index === candidates.length - 1) {
      return;
    }

    if (outcome !== 'not found') {
      throw new Error(`Cloudinary destroy failed: ${outcome ?? 'unknown'}`);
    }
  }
};

type MediaUrlAsset = Pick<
  MediaAssetAttributes,
  'publicId' | 'format' | 'resourceType' | 'deliveryType'
> & { purpose?: string | null };

export interface MediaUrlResult {
  url: string;
  expiresAt: string | null;
}

const deliveryName = (media: MediaUrlAsset): string =>
  media.publicId.endsWith(`.${media.format}`)
    ? media.publicId
    : `${media.publicId}.${media.format}`;

const isSeedPlaceholder = (publicId: string): boolean => publicId.startsWith('seed-');

const seedPlaceholderUrl = (media: MediaUrlAsset): string => {
  const seed = encodeURIComponent(media.publicId);
  return media.purpose === 'avatar'
    ? `https://picsum.photos/seed/${seed}/256/256`
    : `https://picsum.photos/seed/${seed}/960/720`;
};

export const buildMediaUrlWithExpiry = (
  media: MediaUrlAsset,
  ttlSeconds = env.upload.signedUrlTtlSeconds,
): MediaUrlResult => {
  if (isSeedPlaceholder(media.publicId) && media.resourceType !== 'raw') {
    return { url: seedPlaceholderUrl(media), expiresAt: null };
  }

  ensureConfigured();

  if (media.deliveryType === 'upload') {
    return {
      url: cloudinary.url(deliveryName(media), {
        secure: true,
        resource_type: media.resourceType,
        type: 'upload',
      }),
      expiresAt: null,
    };
  }

  const expiresAtSeconds = Math.floor(Date.now() / 1000) + ttlSeconds;

  const url =
    media.resourceType === 'raw'
      ? cloudinary.utils.private_download_url(deliveryName(media), '', {
          resource_type: 'raw',
          type: 'authenticated',
          expires_at: expiresAtSeconds,
        })
      : cloudinary.utils.private_download_url(media.publicId, media.format, {
          resource_type: media.resourceType,
          type: 'authenticated',
          expires_at: expiresAtSeconds,
        });

  return {
    url,
    expiresAt: new Date(expiresAtSeconds * 1000).toISOString(),
  };
};

export const buildMediaUrl = (media: MediaUrlAsset): string =>
  buildMediaUrlWithExpiry(media).url;

const CLOUDINARY_FETCH_TIMEOUT_MS = 30_000;

export const fetchRemoteHead = async (
  media: MediaUrlAsset,
  length = 12,
): Promise<Buffer | null> => {
  const { url } = buildMediaUrlWithExpiry(media, 60);
  const response = await fetch(url, {
    headers: { Range: `bytes=0-${Math.max(0, length - 1)}` },
    signal: AbortSignal.timeout(CLOUDINARY_FETCH_TIMEOUT_MS),
  });

  if (response.status === 416) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Cloudinary download failed with status ${response.status}`);
  }

  if (response.status === 206) {
    return Buffer.from(await response.arrayBuffer()).subarray(0, length);
  }

  if (response.body === null) {
    return null;
  }

  const reader = response.body.getReader();
  const first = await reader.read();
  await reader.cancel().catch(() => undefined);

  if (first.done || first.value === undefined) {
    return null;
  }

  return Buffer.from(first.value).subarray(0, length);
};

export interface DownloadedAsset {
  path: string;
  bytes: number;
  sha256: string;
}

export const downloadCloudinaryAssetToTemp = async (
  media: MediaUrlAsset,
  maxBytes: number,
): Promise<DownloadedAsset> => {
  const { url } = buildMediaUrlWithExpiry(media, 60);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(CLOUDINARY_FETCH_TIMEOUT_MS),
  });

  if (!response.ok || response.body === null) {
    throw new Error(`Cloudinary download failed with status ${response.status}`);
  }

  const tempPath = join(env.upload.tmpDir, `scan-${randomUUID()}.bin`);
  await mkdir(dirname(tempPath), { recursive: true });

  const hash = createHash('sha256');
  let bytes = 0;

  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length;

      if (bytes > maxBytes) {
        callback(new Error('FILE_TOO_LARGE'));
        return;
      }

      hash.update(chunk);
      callback(null, chunk);
    },
  });

  try {
    await pipeline(
      Readable.fromWeb(response.body as never),
      limiter,
      createWriteStream(tempPath),
    );
  } catch (error: unknown) {
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }

  return {
    path: tempPath,
    bytes,
    sha256: hash.digest('hex'),
  };
};
