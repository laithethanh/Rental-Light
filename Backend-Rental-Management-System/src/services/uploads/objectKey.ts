import { randomUUID } from 'node:crypto';
import { env } from '../../config/env';
import type { MediaDeliveryType, MediaPurpose } from '../../models/media.models';

export interface ObjectKeyInput {
  purpose: MediaPurpose;
  ownerId: number;
  format: string;
  deliveryType: MediaDeliveryType;
}

const sanitizeSegment = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'file';

export const buildObjectKey = (input: ObjectKeyInput): string => {
  const visibility = input.deliveryType === 'authenticated' ? 'private' : 'public';
  const year = new Date().getUTCFullYear();
  const extension = sanitizeSegment(input.format);
  const fileName = `${randomUUID()}.${extension}`;

  if (visibility === 'private') {
    return `${env.cloudinary.folderPrefix}/${visibility}/${input.purpose}/${input.ownerId}/${year}/${fileName}`;
  }

  return `${env.cloudinary.folderPrefix}/${visibility}/${input.purpose}/${year}/${fileName}`;
};

export const splitObjectKey = (
  objectKey: string,
  format: string,
): { publicId: string; objectKey: string } => {
  const suffix = `.${format}`;
  const publicId = objectKey.endsWith(suffix)
    ? objectKey.slice(0, -suffix.length)
    : objectKey;

  return { publicId, objectKey: `${publicId}${suffix}` };
};

export const buildObjectKeyFromPublicId = (
  publicId: string,
  format: string,
): string => `${normalizePublicId(publicId, format)}.${format}`;

export const normalizePublicId = (publicId: string, format: string): string => {
  const suffix = `.${format}`;

  return publicId.endsWith(suffix) ? publicId.slice(0, -suffix.length) : publicId;
};
