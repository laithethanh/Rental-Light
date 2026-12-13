import { PERMISSION_CODES, type PermissionCode } from '../../constants/rbac';
import type { MediaPurpose } from '../../models/media.models';
import type { UserAccessSnapshot } from '../../types/rbac';

interface UploadPurposeRule {
  selfOnly?: boolean;
  permissions?: readonly PermissionCode[];
  platformOnly?: boolean;
}

const RULES: Record<MediaPurpose, UploadPurposeRule> = {
  avatar: { selfOnly: true },
  kyc: { selfOnly: true },
  app_logo: {
    permissions: [PERMISSION_CODES.SYSTEM_SETTINGS],
    platformOnly: true,
  },
  bank_qr: { permissions: [PERMISSION_CODES.ACCOUNTS_UPDATE] },
  house: {
    permissions: [PERMISSION_CODES.HOUSE_CREATE, PERMISSION_CODES.HOUSE_UPDATE],
  },
  room: { permissions: [PERMISSION_CODES.ROOM_MANAGE] },
  listing: {
    permissions: [PERMISSION_CODES.LISTING_CREATE, PERMISSION_CODES.LISTING_UPDATE],
  },
  maintenance: {
    permissions: [
      PERMISSION_CODES.MAINTENANCE_CREATE,
      PERMISSION_CODES.MAINTENANCE_MANAGE,
    ],
  },
  payment_proof: {
    permissions: [PERMISSION_CODES.PAYMENT_CREATE, PERMISSION_CODES.PAYMENT_CONFIRM],
  },
  meter_reading: { permissions: [PERMISSION_CODES.METER_RECORD] },
  contract_pdf: { permissions: [PERMISSION_CODES.CONTRACT_MANAGE] },
  handover: {
    permissions: [PERMISSION_CODES.CONTRACT_MANAGE, PERMISSION_CODES.CONTRACT_VIEW],
  },
  chat_attachment: { permissions: [PERMISSION_CODES.CHAT_USE] },
};

export const isUploadPurposeKnown = (purpose: string): purpose is MediaPurpose =>
  Object.prototype.hasOwnProperty.call(RULES, purpose);

export const canUploadPurpose = (
  access: UserAccessSnapshot,
  purpose: MediaPurpose,
): boolean => {
  const rule = RULES[purpose];

  if (rule.selfOnly === true) {
    return true;
  }

  return access.permissions.some(
    (permission) =>
      rule.permissions?.includes(permission.code as PermissionCode) === true &&
      (rule.platformOnly !== true || permission.scopeType === 'platform'),
  );
};
