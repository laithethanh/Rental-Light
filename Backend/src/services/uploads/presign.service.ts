import { env } from '../../config/env';
import {
  MediaAsset,
  type MediaAssetAttributes,
  type MediaDeliveryType,
  type MediaPurpose,
  type MediaResourceType,
} from '../../models/media.models';
import { appError } from '../../utils/AppError';
import { createSignedUploadParams, type SignedUploadParams } from '../media/cloudinary.client';
import { buildObjectKey, splitObjectKey } from './objectKey';
import {
  assertMimeAllowed,
  assertSizeAllowed,
  getFormatForMime,
  getResourceTypeForMime,
  getUploadPolicy,
} from './upload.policy';

export interface PresignInput {
  purpose: string;
  fileName: string;
  mimeType: string;
  size: number;
}

export interface PresignResult {
  mediaId: number;
  objectKey: string;
  publicId: string;
  purpose: MediaPurpose;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  upload: SignedUploadParams;
  expiresAt: string;
  maxBytes: number;
  allowedMimeTypes: readonly string[];
}

export const presignUpload = async (
  userId: number,
  input: PresignInput,
): Promise<PresignResult> => {
  const policy = getUploadPolicy(input.purpose);
  assertSizeAllowed(policy, input.size);

  const mimeType = assertMimeAllowed(policy, input.mimeType);
  const format = getFormatForMime(mimeType);

  if (format === null) {
    throw appError('UPLOAD_TYPE_NOT_ALLOWED');
  }

  const resourceType = getResourceTypeForMime(mimeType);
  const objectKey = buildObjectKey({
    purpose: policy.purpose,
    ownerId: userId,
    format,
    deliveryType: policy.deliveryType,
  });
  const { publicId } = splitObjectKey(objectKey, format);

  const upload = createSignedUploadParams({
    publicId,
    deliveryType: policy.deliveryType,
    resourceType,
    allowedFormats: policy.allowedFormats,
    transformation: format === 'pdf' ? null : policy.transformation,
  });

  const media = (await MediaAsset.create({
    publicId,
    assetId: null,
    resourceType,
    deliveryType: policy.deliveryType,
    format,
    mimeType,
    bytes: input.size,
    width: null,
    height: null,
    sha256: null,
    purpose: policy.purpose,
    status: 'pending',
    uploadedBy: userId,
    errorMessage: null,
    attachedAt: null,
    deletedAt: null,
  })) as unknown as MediaAssetAttributes;

  return {
    mediaId: media.id,
    objectKey,
    publicId,
    purpose: policy.purpose,
    resourceType,
    deliveryType: policy.deliveryType,
    upload,
    expiresAt: new Date(
      Date.now() + env.upload.presignTtlMinutes * 60_000,
    ).toISOString(),
    maxBytes: policy.maxBytes,
    allowedMimeTypes: policy.allowedMimes,
  };
};
