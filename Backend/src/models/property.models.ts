import { DataTypes } from 'sequelize';
import {
  defineModel,
  type CreatedAtOnly,
  type CreationOf,
  type SoftDeletable,
  type Timestamps,
} from './types';

export const HOUSE_LISTING_STATUSES = [
  'draft',
  'pending_review',
  'published',
  'hidden',
  'rejected',
] as const;
export type HouseListingStatus = (typeof HOUSE_LISTING_STATUSES)[number];

export const ROOM_STATUSES = [
  'available',
  'reserved',
  'partially_rented',
  'full',
  'maintenance',
] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const ASSET_CONDITION_STATUSES = [
  'good',
  'damaged',
  'needs_repair',
  'missing',
] as const;
export type AssetConditionStatus = (typeof ASSET_CONDITION_STATUSES)[number];

export const SERVICE_CALC_TYPES = [
  'meter',
  'per_person',
  'per_room',
  'per_quantity',
] as const;
export type ServiceCalcType = (typeof SERVICE_CALC_TYPES)[number];

export interface AmenityAttributes {
  id: number;
  name: string;
  icon: string | null;
}

export type AmenityCreationAttributes = CreationOf<AmenityAttributes, 'id'>;

export const Amenity = defineModel<AmenityAttributes, AmenityCreationAttributes>(
  'Amenity',
  'amenities',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    icon: { type: DataTypes.STRING(50), allowNull: true },
  },
  { timestamps: false },
);

export interface HouseAttributes extends Timestamps, SoftDeletable {
  id: number;
  landlordId: number;
  name: string;
  slug: string;
  address: string;
  wardCode: string | null;
  wardName: string | null;
  districtCode: string | null;
  districtName: string | null;
  provinceCode: string;
  provinceName: string;
  latitude: string | null;
  longitude: string | null;
  description: string | null;
  rules: string | null;
  parkingInfo: string | null;
  curfewInfo: string | null;
  listingStatus: HouseListingStatus;
  rejectReason: string | null;
  hiddenByAdmin: boolean;
  hiddenReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  viewCount: number;
  allowDirectPayment: boolean;
  allowPlatformPayment: boolean;
  defaultBankAccountId: number | null;
}

export type HouseCreationAttributes = CreationOf<
  HouseAttributes,
  | 'id'
  | 'listingStatus'
  | 'viewCount'
  | 'hiddenByAdmin'
  | 'hiddenReason'
  | 'allowDirectPayment'
  | 'allowPlatformPayment'
  | 'createdAt'
  | 'updatedAt'
>;

export const House = defineModel<HouseAttributes, HouseCreationAttributes>(
  'House',
  'houses',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    landlordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    name: { type: DataTypes.STRING(255), allowNull: false },
    slug: { type: DataTypes.STRING(255), allowNull: false },
    address: { type: DataTypes.STRING(255), allowNull: false },
    wardCode: { type: DataTypes.STRING(10), allowNull: true },
    wardName: { type: DataTypes.STRING(100), allowNull: true },
    districtCode: { type: DataTypes.STRING(10), allowNull: true },
    districtName: { type: DataTypes.STRING(100), allowNull: true },
    provinceCode: { type: DataTypes.STRING(10), allowNull: false },
    provinceName: { type: DataTypes.STRING(100), allowNull: false },
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    rules: { type: DataTypes.TEXT, allowNull: true },
    parkingInfo: { type: DataTypes.STRING(255), allowNull: true },
    curfewInfo: { type: DataTypes.STRING(255), allowNull: true },
    listingStatus: {
      type: DataTypes.ENUM(...HOUSE_LISTING_STATUSES),
      allowNull: false,
      defaultValue: 'draft',
    },
    rejectReason: { type: DataTypes.STRING(500), allowNull: true },
    hiddenByAdmin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    hiddenReason: { type: DataTypes.STRING(500), allowNull: true },
    reviewedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
    viewCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    allowDirectPayment: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    allowPlatformPayment: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    defaultBankAccountId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { paranoid: true },
);

export interface HouseImageAttributes {
  id: number;
  houseId: number;
  mediaId: number;
  isPrimary: boolean;
  sortOrder: number;
}

export type HouseImageCreationAttributes = CreationOf<
  HouseImageAttributes,
  'id' | 'isPrimary' | 'sortOrder'
>;

export const HouseImage = defineModel<HouseImageAttributes, HouseImageCreationAttributes>(
  'HouseImage',
  'house_images',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    mediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    isPrimary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    sortOrder: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  },
  { timestamps: false },
);

export interface RoomAttributes extends Timestamps, SoftDeletable {
  id: number;
  houseId: number;
  roomNumber: string;
  floor: number | null;
  priceRoom: string;
  depositAmount: string;
  area: string | null;
  maxPeople: number;
  currentPeople: number;
  status: RoomStatus;
  isListed: boolean;
  description: string | null;
  version: number;
}

export type RoomCreationAttributes = CreationOf<
  RoomAttributes,
  | 'id'
  | 'depositAmount'
  | 'maxPeople'
  | 'currentPeople'
  | 'status'
  | 'isListed'
  | 'version'
  | 'createdAt'
  | 'updatedAt'
>;

export const Room = defineModel<RoomAttributes, RoomCreationAttributes>(
  'Room',
  'rooms',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    roomNumber: { type: DataTypes.STRING(50), allowNull: false },
    floor: { type: DataTypes.TINYINT, allowNull: true },
    priceRoom: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    depositAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    area: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
    maxPeople: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 1 },
    currentPeople: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    status: {
      type: DataTypes.ENUM(...ROOM_STATUSES),
      allowNull: false,
      defaultValue: 'available',
    },
    isListed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    version: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { paranoid: true },
);

export interface RoomImageAttributes {
  id: number;
  roomId: number;
  mediaId: number;
  isPrimary: boolean;
  sortOrder: number;
}

export type RoomImageCreationAttributes = CreationOf<
  RoomImageAttributes,
  'id' | 'isPrimary' | 'sortOrder'
>;

export const RoomImage = defineModel<RoomImageAttributes, RoomImageCreationAttributes>(
  'RoomImage',
  'room_images',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    mediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    isPrimary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    sortOrder: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  },
  { timestamps: false },
);

export interface RoomAmenityAttributes {
  roomId: number;
  amenityId: number;
}

export type RoomAmenityCreationAttributes = RoomAmenityAttributes;

export const RoomAmenity = defineModel<RoomAmenityAttributes, RoomAmenityCreationAttributes>(
  'RoomAmenity',
  'room_amenities',
  {
    roomId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    amenityId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  },
  { timestamps: false },
);

export interface RoomAssetAttributes extends Timestamps {
  id: number;
  roomId: number;
  name: string;
  quantity: number;
  conditionStatus: AssetConditionStatus;
  note: string | null;
}

export type RoomAssetCreationAttributes = CreationOf<
  RoomAssetAttributes,
  'id' | 'quantity' | 'conditionStatus' | 'createdAt' | 'updatedAt'
>;

export const RoomAsset = defineModel<RoomAssetAttributes, RoomAssetCreationAttributes>(
  'RoomAsset',
  'room_assets',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    name: { type: DataTypes.STRING(100), allowNull: false },
    quantity: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 1 },
    conditionStatus: {
      type: DataTypes.ENUM(...ASSET_CONDITION_STATUSES),
      allowNull: false,
      defaultValue: 'good',
    },
    note: { type: DataTypes.STRING(255), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface ServiceAttributes extends Timestamps {
  id: number;
  houseId: number;
  name: string;
  unit: string;
  price: string;
  calcType: ServiceCalcType;
  isActive: boolean;
}

export type ServiceCreationAttributes = CreationOf<
  ServiceAttributes,
  'id' | 'calcType' | 'isActive' | 'createdAt' | 'updatedAt'
>;

export const Service = defineModel<ServiceAttributes, ServiceCreationAttributes>(
  'Service',
  'services',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    name: { type: DataTypes.STRING(100), allowNull: false },
    unit: { type: DataTypes.STRING(50), allowNull: false },
    price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    calcType: {
      type: DataTypes.ENUM(...SERVICE_CALC_TYPES),
      allowNull: false,
      defaultValue: 'per_room',
    },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface ServicePriceHistoryAttributes extends CreatedAtOnly {
  id: number;
  serviceId: number;
  price: string;
  effectiveFrom: string;
  changedBy: number | null;
}

export type ServicePriceHistoryCreationAttributes = CreationOf<
  ServicePriceHistoryAttributes,
  'id' | 'createdAt'
>;

export const ServicePriceHistory = defineModel<
  ServicePriceHistoryAttributes,
  ServicePriceHistoryCreationAttributes
>(
  'ServicePriceHistory',
  'service_price_history',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    serviceId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    price: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    effectiveFrom: { type: DataTypes.DATEONLY, allowNull: false },
    changedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface RoomServiceAttributes extends CreatedAtOnly {
  roomId: number;
  serviceId: number;
  houseId: number;
  quantity: string;
  customPrice: string | null;
}

export type RoomServiceCreationAttributes = CreationOf<
  RoomServiceAttributes,
  'quantity' | 'createdAt'
>;

export const RoomService = defineModel<RoomServiceAttributes, RoomServiceCreationAttributes>(
  'RoomService',
  'room_services',
  {
    roomId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    serviceId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    quantity: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 1 },
    customPrice: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface FavoriteAttributes extends CreatedAtOnly {
  userId: number;
  roomId: number;
}

export type FavoriteCreationAttributes = CreationOf<FavoriteAttributes, 'createdAt'>;

export const Favorite = defineModel<FavoriteAttributes, FavoriteCreationAttributes>(
  'Favorite',
  'favorites',
  {
    userId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);
