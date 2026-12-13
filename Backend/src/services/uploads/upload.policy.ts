import { env } from '../../config/env';
import type {
  MediaDeliveryType,
  MediaPurpose,
  MediaResourceType,
} from '../../models/media.models';
import { appError } from '../../utils/AppError';

export interface UploadPolicy {
  purpose: MediaPurpose;
  deliveryType: MediaDeliveryType;
  maxBytes: number;
  allowedMimes: readonly string[];
  allowedFormats: readonly string[];
  transformation: string | null;
  scan: boolean;
}

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const DOCUMENT_MIMES = [...IMAGE_MIMES, 'application/pdf'] as const;
const PNG_MIMES = ['image/png'] as const;

const imageFormats = ['jpg', 'png', 'webp'] as const;
const documentFormats = [...imageFormats, 'pdf'] as const;

const imageTransformation = 'c_limit,w_1600,h_1600,q_auto:good';
const documentTransformation = 'c_limit,w_1600,h_1600,q_auto:good';
const avatarTransformation = 'c_fill,w_512,h_512,g_auto,q_auto:good';
const settingTransformation = 'c_limit,w_1024,h_1024,q_auto:good';

const imagePolicy = (
  purpose: MediaPurpose,
  deliveryType: MediaDeliveryType,
  transformation = imageTransformation,
): UploadPolicy => ({
  purpose,
  deliveryType,
  maxBytes: env.upload.maxImageBytes,
  allowedMimes: IMAGE_MIMES,
  allowedFormats: imageFormats,
  transformation,
  scan: false,
});

const documentPolicy = (
  purpose: MediaPurpose,
  transformation = documentTransformation,
): UploadPolicy => ({
  purpose,
  deliveryType: 'authenticated',
  maxBytes: env.upload.maxDocumentBytes,
  allowedMimes: DOCUMENT_MIMES,
  allowedFormats: documentFormats,
  transformation,
  scan: true,
});

export const UPLOAD_POLICIES: Record<MediaPurpose, UploadPolicy> = {
  avatar: imagePolicy('avatar', 'upload', avatarTransformation),
  house: imagePolicy('house', 'upload'),
  room: imagePolicy('room', 'upload'),
  maintenance: imagePolicy('maintenance', 'authenticated'),
  payment_proof: documentPolicy('payment_proof'),
  meter_reading: imagePolicy('meter_reading', 'authenticated'),
  kyc: imagePolicy('kyc', 'authenticated'),
  contract_pdf: documentPolicy('contract_pdf'),
  handover: documentPolicy('handover'),
  chat_attachment: imagePolicy('chat_attachment', 'authenticated'),
  app_logo: {
    purpose: 'app_logo',
    deliveryType: 'upload',
    maxBytes: env.upload.maxImageBytes,
    allowedMimes: PNG_MIMES,
    allowedFormats: ['png'],
    transformation: settingTransformation,
    scan: false,
  },
  bank_qr: {
    purpose: 'bank_qr',
    deliveryType: 'upload',
    maxBytes: env.upload.maxImageBytes,
    allowedMimes: PNG_MIMES,
    allowedFormats: ['png'],
    transformation: settingTransformation,
    scan: false,
  },
  listing: imagePolicy('listing', 'upload'),
};

export const normalizeMimeType = (mimeType: string): string => {
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';

  return normalized === 'image/jpg' ? 'image/jpeg' : normalized;
};

export const getFormatForMime = (mimeType: string): string | null => {
  switch (normalizeMimeType(mimeType)) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'application/pdf':
      return 'pdf';
    default:
      return null;
  }
};

export const getResourceTypeForMime = (_mimeType: string): MediaResourceType => 'image';

export const getUploadPolicy = (purpose: string): UploadPolicy => {
  const policy = UPLOAD_POLICIES[purpose as MediaPurpose];

  if (policy === undefined) {
    throw appError('UPLOAD_PURPOSE_INVALID');
  }

  return policy;
};

export const assertMimeAllowed = (policy: UploadPolicy, mimeType: string): string => {
  const normalized = normalizeMimeType(mimeType);

  if (!policy.allowedMimes.includes(normalized)) {
    throw appError('UPLOAD_TYPE_NOT_ALLOWED');
  }

  return normalized;
};

export const assertSizeAllowed = (policy: UploadPolicy, bytes: number): void => {
  if (!Number.isInteger(bytes) || bytes <= 0 || bytes > policy.maxBytes) {
    throw appError('UPLOAD_TOO_LARGE', {
      details: [{ field: 'size', maxBytes: policy.maxBytes }],
    });
  }
};
