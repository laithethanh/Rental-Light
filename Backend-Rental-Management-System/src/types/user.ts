import type { RoleScopeType, UserAttributes } from '../models';

export interface PublicUser {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  avatar: string | null;
  status: UserAttributes['status'];
  phoneVerifiedAt: Date | null;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RoleSummary {
  name: string;
  displayName: string;
  scopeType: RoleScopeType;
  houseId: number | null;
}

export interface EffectivePermission {
  code: string;
  module: string;
  action: string;
  scopeType: RoleScopeType;
  houseId: number | null;
}

export interface SessionSummary {
  id: number;
  userAgent: string | null;
  ipAddress: string | null;
  absoluteExpiresAt: Date;
  lastUsedAt: Date | null;
  createdAt: Date;
  isCurrent: boolean;
}

export type ContactChangeChannel = 'sms' | 'email';
