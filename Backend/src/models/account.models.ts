import { DataTypes } from 'sequelize';
import { ROLE_SCOPE_TYPES, type RoleScopeType } from './auth.models';
import {
  PLATFORM_PAYMENT_PROVIDERS,
  type PlatformPaymentProvider,
} from './listing.models';
import {
  defineModel,
  type CreationOf,
  type Timestamps,
  type UpdatedAtOnly,
} from './types';

export const BANK_OWNER_TYPES = ['platform', 'landlord'] as const;
export type BankOwnerType = (typeof BANK_OWNER_TYPES)[number];

export interface AppSettingAttributes extends UpdatedAtOnly {
  id: number;
  appName: string;
  logoMediaId: number | null;
  supportPhone: string | null;
  supportEmail: string | null;
  currency: string;
  timeZone: string;
  defaultCommissionPercent: string;
  depositHoldHours: number;
  lateFeePercent: string;
  lateFeeGraceDays: number;
  vatPercent: string;
  subscriptionPricePerRoom: string;
  subscriptionGraceDays: number;
  subscriptionWarnDaysBefore: number;
  paymentProvider: PlatformPaymentProvider;
}

export type AppSettingCreationAttributes = CreationOf<
  AppSettingAttributes,
  | 'id'
  | 'currency'
  | 'timeZone'
  | 'defaultCommissionPercent'
  | 'depositHoldHours'
  | 'lateFeePercent'
  | 'lateFeeGraceDays'
  | 'vatPercent'
  | 'subscriptionPricePerRoom'
  | 'subscriptionGraceDays'
  | 'subscriptionWarnDaysBefore'
  | 'paymentProvider'
  | 'updatedAt'
>;

export const AppSetting = defineModel<AppSettingAttributes, AppSettingCreationAttributes>(
  'AppSetting',
  'app_settings',
  {
    id: {
      type: DataTypes.TINYINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
      defaultValue: 1,
    },
    appName: { type: DataTypes.STRING(100), allowNull: false },
    logoMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    supportPhone: { type: DataTypes.STRING(20), allowNull: true },
    supportEmail: { type: DataTypes.STRING(100), allowNull: true },
    currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'VND' },
    timeZone: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'Asia/Ho_Chi_Minh',
    },
    defaultCommissionPercent: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    },
    depositHoldHours: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 24,
    },
    lateFeePercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
    lateFeeGraceDays: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    },
    vatPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 8 },
    subscriptionPricePerRoom: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 10000,
    },
    subscriptionGraceDays: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 3,
    },
    subscriptionWarnDaysBefore: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 3,
    },
    paymentProvider: {
      type: DataTypes.ENUM(...PLATFORM_PAYMENT_PROVIDERS),
      allowNull: false,
      defaultValue: 'vnpay',
    },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { createdAt: false },
);

export interface BankAccountAttributes extends Timestamps {
  id: number;
  ownerType: BankOwnerType;
  userId: number | null;
  bankName: string;
  bankBin: string | null;
  accountNumber: string;
  accountNumberHash: string | null;
  accountHolder: string;
  qrCodeMediaId: number | null;
  isDefault: boolean;
  isActive: boolean;
}

export type BankAccountCreationAttributes = CreationOf<
  BankAccountAttributes,
  'id' | 'isDefault' | 'isActive' | 'createdAt' | 'updatedAt'
>;

export const BankAccount = defineModel<BankAccountAttributes, BankAccountCreationAttributes>(
  'BankAccount',
  'bank_accounts',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    ownerType: { type: DataTypes.ENUM(...BANK_OWNER_TYPES), allowNull: false },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    bankName: { type: DataTypes.STRING(100), allowNull: false },
    bankBin: { type: DataTypes.STRING(10), allowNull: true },
    accountNumber: { type: DataTypes.STRING(255), allowNull: false },
    accountNumberHash: { type: DataTypes.CHAR(64), allowNull: true },
    accountHolder: { type: DataTypes.STRING(100), allowNull: false },
    qrCodeMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface UserRoleAttributes {
  id: number;
  userId: number;
  roleId: number;
  scopeType: RoleScopeType;
  houseId: number | null;
  grantedBy: number | null;
  grantedAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export type UserRoleCreationAttributes = CreationOf<UserRoleAttributes, 'id' | 'grantedAt'>;

export const UserRole = defineModel<UserRoleAttributes, UserRoleCreationAttributes>(
  'UserRole',
  'user_roles',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    roleId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    scopeType: { type: DataTypes.ENUM(...ROLE_SCOPE_TYPES), allowNull: false },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    grantedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    grantedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    expiresAt: { type: DataTypes.DATE, allowNull: true },
    revokedAt: { type: DataTypes.DATE, allowNull: true },
  },
  { timestamps: false },
);
