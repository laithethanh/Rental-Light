import { DataTypes } from 'sequelize';
import {
  defineModel,
  type CreationOf,
  type Timestamps,
} from './types';

export const MEDIA_RESOURCE_TYPES = ['image', 'raw'] as const;
export type MediaResourceType = (typeof MEDIA_RESOURCE_TYPES)[number];

export const MEDIA_DELIVERY_TYPES = ['upload', 'authenticated'] as const;
export type MediaDeliveryType = (typeof MEDIA_DELIVERY_TYPES)[number];

export const MEDIA_PURPOSES = [
  'avatar',
  'house',
  'room',
  'maintenance',
  'payment_proof',
  'meter_reading',
  'kyc',
  'contract_pdf',
  'handover',
  'chat_attachment',
  'app_logo',
  'bank_qr',
  'listing',
] as const;
export type MediaPurpose = (typeof MEDIA_PURPOSES)[number];

export const MEDIA_STATUSES = [
  'pending',
  'verifying',
  'uploaded',
  'attached',
  'delete_pending',
  'deleted',
  'failed',
] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

export interface MediaAssetAttributes extends Timestamps {
  id: number;
  publicId: string;
  assetId: string | null;
  resourceType: MediaResourceType;
  deliveryType: MediaDeliveryType;
  format: string;
  mimeType: string;
  bytes: number;
  width: number | null;
  height: number | null;
  sha256: string | null;
  purpose: MediaPurpose;
  status: MediaStatus;
  uploadedBy: number | null;
  errorMessage: string | null;
  attachedAt: Date | null;
  deletedAt: Date | null;
}

export type MediaAssetCreationAttributes = CreationOf<
  MediaAssetAttributes,
  | 'id'
  | 'resourceType'
  | 'deliveryType'
  | 'status'
  | 'uploadedBy'
  | 'errorMessage'
  | 'attachedAt'
  | 'deletedAt'
  | 'createdAt'
  | 'updatedAt'
>;

export const MediaAsset = defineModel<MediaAssetAttributes, MediaAssetCreationAttributes>(
  'MediaAsset',
  'media_assets',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    publicId: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    assetId: { type: DataTypes.STRING(255), allowNull: true, unique: true },
    resourceType: {
      type: DataTypes.ENUM(...MEDIA_RESOURCE_TYPES),
      allowNull: false,
      defaultValue: 'image',
    },
    deliveryType: {
      type: DataTypes.ENUM(...MEDIA_DELIVERY_TYPES),
      allowNull: false,
      defaultValue: 'upload',
    },
    format: { type: DataTypes.STRING(20), allowNull: false },
    mimeType: { type: DataTypes.STRING(100), allowNull: false },
    bytes: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    width: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    height: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    sha256: { type: DataTypes.CHAR(64), allowNull: true },
    purpose: { type: DataTypes.ENUM(...MEDIA_PURPOSES), allowNull: false },
    status: {
      type: DataTypes.ENUM(...MEDIA_STATUSES),
      allowNull: false,
      defaultValue: 'pending',
    },
    uploadedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    errorMessage: { type: DataTypes.STRING(500), allowNull: true },
    attachedAt: { type: DataTypes.DATE, allowNull: true },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);
