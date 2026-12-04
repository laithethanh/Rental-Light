import { describe, expect, it } from 'vitest';
import { PERMISSION_CODES } from '../../constants/rbac';
import type { UserAccessSnapshot } from '../../types/rbac';
import {
  canUploadPurpose,
  isUploadPurposeKnown,
} from '../../services/uploads/uploadPurposeAccess';

const access = (
  permissions: UserAccessSnapshot['permissions'] = [],
): UserAccessSnapshot => ({
  userId: 7,
  status: 'active',
  permissions,
});

describe('upload purpose access', () => {
  it('recognizes only supported purposes', () => {
    expect(isUploadPurposeKnown('avatar')).toBe(true);
    expect(isUploadPurposeKnown('unknown')).toBe(false);
  });

  it('allows self-service purposes for every active user', () => {
    expect(canUploadPurpose(access(), 'avatar')).toBe(true);
    expect(canUploadPurpose(access(), 'kyc')).toBe(true);
  });

  it('requires at least one matching permission for managed purposes', () => {
    expect(canUploadPurpose(access(), 'contract_pdf')).toBe(false);
    expect(
      canUploadPurpose(
        access([
          {
            code: PERMISSION_CODES.CONTRACT_MANAGE,
            module: 'contract',
            action: 'manage',
            scopeType: 'self',
            houseId: null,
          },
        ]),
        'contract_pdf',
      ),
    ).toBe(true);
  });

  it('requires a platform grant for platform-only purposes', () => {
    expect(
      canUploadPurpose(
        access([
          {
            code: PERMISSION_CODES.SYSTEM_SETTINGS,
            module: 'system',
            action: 'settings',
            scopeType: 'self',
            houseId: null,
          },
        ]),
        'app_logo',
      ),
    ).toBe(false);

    expect(
      canUploadPurpose(
        access([
          {
            code: PERMISSION_CODES.SYSTEM_SETTINGS,
            module: 'system',
            action: 'settings',
            scopeType: 'platform',
            houseId: null,
          },
        ]),
        'app_logo',
      ),
    ).toBe(true);
  });
});
