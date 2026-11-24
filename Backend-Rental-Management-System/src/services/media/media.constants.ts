import type { MediaPurpose } from '../../models/media.models';
import type { UploadTarget } from '../../types/upload';

export const IMAGE_UPLOAD_TARGETS: Record<MediaPurpose, UploadTarget> = {
  avatar: {
    purpose: 'avatar',
    deliveryType: 'upload',
    maxWidth: 512,
    maxHeight: 512,
    fit: 'cover',
    forcePng: false,
  },
  house: {
    purpose: 'house',
    deliveryType: 'upload',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  room: {
    purpose: 'room',
    deliveryType: 'upload',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  maintenance: {
    purpose: 'maintenance',
    deliveryType: 'authenticated',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  payment_proof: {
    purpose: 'payment_proof',
    deliveryType: 'authenticated',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  meter_reading: {
    purpose: 'meter_reading',
    deliveryType: 'authenticated',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  kyc: {
    purpose: 'kyc',
    deliveryType: 'authenticated',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  contract_pdf: {
    purpose: 'contract_pdf',
    deliveryType: 'authenticated',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  handover: {
    purpose: 'handover',
    deliveryType: 'authenticated',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  chat_attachment: {
    purpose: 'chat_attachment',
    deliveryType: 'authenticated',
    maxWidth: 1600,
    maxHeight: 1600,
    fit: 'inside',
    forcePng: false,
  },
  app_logo: {
    purpose: 'app_logo',
    deliveryType: 'upload',
    maxWidth: 1024,
    maxHeight: 1024,
    fit: 'inside',
    forcePng: true,
  },
  bank_qr: {
    purpose: 'bank_qr',
    deliveryType: 'upload',
    maxWidth: 1024,
    maxHeight: 1024,
    fit: 'inside',
    forcePng: true,
  },
};

export const IMAGE_QUALITY_LADDER = [82, 76, 70, 64, 58, 52, 46, 40] as const;
export const IMAGE_SCALE_LADDER = [1, 0.85, 0.7, 0.55] as const;
