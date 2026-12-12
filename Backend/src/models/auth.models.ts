import { DataTypes } from 'sequelize';
import {
  defineModel,
  type CreatedAtOnly,
  type CreationOf,
  type SoftDeletable,
  type Timestamps,
  type UpdatedAtOnly,
} from './types';

export const USER_STATUSES = ['active', 'locked', 'pending_landlord_upgrade'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const USER_PRE_LOCK_STATUSES = ['active', 'pending_landlord_upgrade'] as const;
export type UserPreLockStatus = (typeof USER_PRE_LOCK_STATUSES)[number];

export const LANDLORD_KYC_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export type LandlordKycStatus = (typeof LANDLORD_KYC_STATUSES)[number];

export const OTP_CHANNELS = ['sms', 'email'] as const;
export type OtpChannel = (typeof OTP_CHANNELS)[number];

export const OTP_PURPOSES = [
  'register',
  'login',
  'reset_password',
  'change_phone',
  'change_email',
  'verify_phone',
  'verify_email',
  'bank_account_change',
] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export const SESSION_REVOKE_REASONS = [
  'logout',
  'logout_all',
  'reuse_detected',
  'admin',
  'password_change',
  'expired',
] as const;
export type SessionRevokeReason = (typeof SESSION_REVOKE_REASONS)[number];

export const REFRESH_TOKEN_REVOKE_REASONS = [
  ...SESSION_REVOKE_REASONS,
  'rotated',
] as const;
export type RefreshTokenRevokeReason = (typeof REFRESH_TOKEN_REVOKE_REASONS)[number];

export const SECURITY_EVENT_TYPES = [
  'login',
  'login_failed',
  'refresh',
  'refresh_rejected',
  'reuse_detected',
  'logout',
  'logout_all',
  'session_revoked',
] as const;
export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];

export const DEVICE_PLATFORMS = ['ios', 'android', 'web'] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

export const ROLE_SCOPE_TYPES = ['platform', 'self', 'house'] as const;
export type RoleScopeType = (typeof ROLE_SCOPE_TYPES)[number];

export const GENDERS = ['male', 'female', 'other'] as const;
export type Gender = (typeof GENDERS)[number];

export interface UserAttributes extends Timestamps, SoftDeletable {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  password: string;
  avatarMediaId: number | null;
  status: UserStatus;
  statusBeforeLock: UserPreLockStatus | null;
  phoneVerifiedAt: Date | null;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
}

export type UserCreationAttributes = CreationOf<
  UserAttributes,
  'id' | 'status' | 'statusBeforeLock' | 'failedLoginCount' | 'createdAt' | 'updatedAt'
>;

export const User = defineModel<UserAttributes, UserCreationAttributes>(
  'User',
  'users',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    fullName: { type: DataTypes.STRING(255), allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(100), allowNull: true, unique: true },
    password: { type: DataTypes.STRING(255), allowNull: false },
    avatarMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    status: {
      type: DataTypes.ENUM(...USER_STATUSES),
      allowNull: false,
      defaultValue: 'active',
    },
    statusBeforeLock: {
      type: DataTypes.ENUM(...USER_PRE_LOCK_STATUSES),
      allowNull: true,
    },
    phoneVerifiedAt: { type: DataTypes.DATE, allowNull: true },
    emailVerifiedAt: { type: DataTypes.DATE, allowNull: true },
    lastLoginAt: { type: DataTypes.DATE, allowNull: true },
    failedLoginCount: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    lockedUntil: { type: DataTypes.DATE, allowNull: true },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { paranoid: true },
);

export interface UserIdentityAttributes extends UpdatedAtOnly {
  userId: number;
  idCardNumber: string | null;
  idCardHash: string | null;
  idCardIssuedDate: string | null;
  idCardIssuedPlace: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  hometown: string | null;
  permanentAddress: string | null;
  idCardFrontMediaId: number | null;
  idCardBackMediaId: number | null;
}

export type UserIdentityCreationAttributes = CreationOf<UserIdentityAttributes, 'updatedAt'>;

export const UserIdentity = defineModel<UserIdentityAttributes, UserIdentityCreationAttributes>(
  'UserIdentity',
  'user_identities',
  {
    userId: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
    },
    idCardNumber: { type: DataTypes.STRING(255), allowNull: true },
    idCardHash: { type: DataTypes.CHAR(64), allowNull: true, unique: true },
    idCardIssuedDate: { type: DataTypes.DATEONLY, allowNull: true },
    idCardIssuedPlace: { type: DataTypes.STRING(255), allowNull: true },
    dateOfBirth: { type: DataTypes.DATEONLY, allowNull: true },
    gender: { type: DataTypes.ENUM(...GENDERS), allowNull: true },
    hometown: { type: DataTypes.STRING(255), allowNull: true },
    permanentAddress: { type: DataTypes.STRING(500), allowNull: true },
    idCardFrontMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    idCardBackMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { createdAt: false },
);

export interface LandlordProfileAttributes extends Timestamps {
  userId: number;
  displayName: string | null;
  taxCode: string | null;
  kycStatus: LandlordKycStatus;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewedAt: Date | null;
  commissionPercent: string | null;
}

export type LandlordProfileCreationAttributes = CreationOf<
  LandlordProfileAttributes,
  'kycStatus' | 'createdAt' | 'updatedAt'
>;

export const LandlordProfile = defineModel<
  LandlordProfileAttributes,
  LandlordProfileCreationAttributes
>(
  'LandlordProfile',
  'landlord_profiles',
  {
    userId: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: false,
    },
    displayName: { type: DataTypes.STRING(255), allowNull: true },
    taxCode: { type: DataTypes.STRING(20), allowNull: true },
    kycStatus: {
      type: DataTypes.ENUM(...LANDLORD_KYC_STATUSES),
      allowNull: false,
      defaultValue: 'pending',
    },
    rejectReason: { type: DataTypes.STRING(500), allowNull: true },
    reviewedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
    commissionPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface OtpCodeAttributes extends CreatedAtOnly {
  id: number;
  userId: number | null;
  target: string;
  channel: OtpChannel;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
}

export type OtpCodeCreationAttributes = CreationOf<
  OtpCodeAttributes,
  'id' | 'attempts' | 'createdAt'
>;

export const OtpCode = defineModel<OtpCodeAttributes, OtpCodeCreationAttributes>(
  'OtpCode',
  'otp_codes',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    target: { type: DataTypes.STRING(100), allowNull: false },
    channel: { type: DataTypes.ENUM(...OTP_CHANNELS), allowNull: false },
    purpose: { type: DataTypes.ENUM(...OTP_PURPOSES), allowNull: false },
    codeHash: { type: DataTypes.CHAR(64), allowNull: false },
    attempts: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    consumedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface SessionAttributes extends CreatedAtOnly {
  id: number;
  userId: number;
  userAgent: string | null;
  ipAddress: string | null;
  absoluteExpiresAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  revokeReason: SessionRevokeReason | null;
}

export type SessionCreationAttributes = CreationOf<SessionAttributes, 'id' | 'createdAt'>;

export const Session = defineModel<SessionAttributes, SessionCreationAttributes>(
  'Session',
  'sessions',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    userAgent: { type: DataTypes.STRING(255), allowNull: true },
    ipAddress: { type: DataTypes.STRING(45), allowNull: true },
    absoluteExpiresAt: { type: DataTypes.DATE, allowNull: false },
    lastUsedAt: { type: DataTypes.DATE, allowNull: true },
    revokedAt: { type: DataTypes.DATE, allowNull: true },
    revokeReason: {
      type: DataTypes.ENUM(...SESSION_REVOKE_REASONS),
      allowNull: true,
    },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface RefreshTokenAttributes extends CreatedAtOnly {
  id: number;
  userId: number;
  sessionId: number;
  tokenHash: string;
  parentTokenId: number | null;
  replacedByTokenId: number | null;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  revokeReason: RefreshTokenRevokeReason | null;
  reuseDetectedAt: Date | null;
  graceAttemptHash: string | null;
}

export type RefreshTokenCreationAttributes = CreationOf<
  RefreshTokenAttributes,
  'id' | 'createdAt'
>;

export const RefreshToken = defineModel<RefreshTokenAttributes, RefreshTokenCreationAttributes>(
  'RefreshToken',
  'refresh_tokens',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    sessionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tokenHash: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    parentTokenId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    replacedByTokenId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    userAgent: { type: DataTypes.STRING(255), allowNull: true },
    ipAddress: { type: DataTypes.STRING(45), allowNull: true },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    usedAt: { type: DataTypes.DATE, allowNull: true },
    revokedAt: { type: DataTypes.DATE, allowNull: true },
    revokeReason: {
      type: DataTypes.ENUM(...REFRESH_TOKEN_REVOKE_REASONS),
      allowNull: true,
    },
    reuseDetectedAt: { type: DataTypes.DATE, allowNull: true },
    graceAttemptHash: { type: DataTypes.CHAR(64), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface SecurityEventAttributes extends CreatedAtOnly {
  id: number;
  userId: number | null;
  sessionId: number | null;
  type: SecurityEventType;
  ipAddress: string | null;
  userAgent: string | null;
  detail: unknown | null;
}

export type SecurityEventCreationAttributes = CreationOf<
  SecurityEventAttributes,
  'id' | 'createdAt'
>;

export const SecurityEvent = defineModel<
  SecurityEventAttributes,
  SecurityEventCreationAttributes
>(
  'SecurityEvent',
  'security_events',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    sessionId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    type: { type: DataTypes.ENUM(...SECURITY_EVENT_TYPES), allowNull: false },
    ipAddress: { type: DataTypes.STRING(45), allowNull: true },
    userAgent: { type: DataTypes.STRING(255), allowNull: true },
    detail: { type: DataTypes.JSON, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface DeviceTokenAttributes extends CreatedAtOnly {
  id: number;
  userId: number;
  token: string;
  platform: DevicePlatform;
  lastUsedAt: Date | null;
}

export type DeviceTokenCreationAttributes = CreationOf<
  DeviceTokenAttributes,
  'id' | 'createdAt'
>;

export const DeviceToken = defineModel<DeviceTokenAttributes, DeviceTokenCreationAttributes>(
  'DeviceToken',
  'device_tokens',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    token: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    platform: { type: DataTypes.ENUM(...DEVICE_PLATFORMS), allowNull: false },
    lastUsedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface RoleAttributes extends Timestamps {
  id: number;
  name: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  scopeType: RoleScopeType;
}

export type RoleCreationAttributes = CreationOf<
  RoleAttributes,
  'id' | 'isSystem' | 'createdAt' | 'updatedAt'
>;

export const Role = defineModel<RoleAttributes, RoleCreationAttributes>(
  'Role',
  'roles',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    displayName: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.STRING(255), allowNull: true },
    isSystem: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    scopeType: { type: DataTypes.ENUM(...ROLE_SCOPE_TYPES), allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface PermissionAttributes extends CreatedAtOnly {
  id: number;
  code: string;
  module: string;
  action: string;
  description: string | null;
  isActive: boolean;
}

export type PermissionCreationAttributes = CreationOf<
  PermissionAttributes,
  'id' | 'isActive' | 'createdAt'
>;

export const Permission = defineModel<PermissionAttributes, PermissionCreationAttributes>(
  'Permission',
  'permissions',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    module: { type: DataTypes.STRING(50), allowNull: false },
    action: { type: DataTypes.STRING(50), allowNull: false },
    description: { type: DataTypes.STRING(255), allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface RolePermissionAttributes {
  roleId: number;
  permissionId: number;
}

export type RolePermissionCreationAttributes = RolePermissionAttributes;

export const RolePermission = defineModel<
  RolePermissionAttributes,
  RolePermissionCreationAttributes
>(
  'RolePermission',
  'role_permissions',
  {
    roleId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    permissionId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
  },
  { timestamps: false },
);
