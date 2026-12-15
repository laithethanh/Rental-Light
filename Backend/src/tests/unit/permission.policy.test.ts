import { describe, expect, it } from 'vitest';
import { PERMISSION_CODES } from '../../constants/rbac';
import { canAssignRole } from '../../services/role.policy';
import type { EffectivePermission } from '../../types/user';
import { isPermissionGranted, matchingPermissionGrants } from '../../middleware/permissionPolicy';

const permission = (
  code: string,
  scopeType: EffectivePermission['scopeType'],
): EffectivePermission => ({
  code,
  module: 'test',
  action: 'test',
  scopeType,
});

describe('Permission policy', () => {
  it('platform grant allows any scope without resolving resource', () => {
    const grants = [permission(PERMISSION_CODES.ACCOUNTS_VIEW, 'platform')];

    expect(isPermissionGranted(grants, 1)).toBe(true);
  });

  it('self grant matches owner or subject user only', () => {
    const grants = [permission(PERMISSION_CODES.CONTRACT_VIEW, 'self')];

    expect(
      isPermissionGranted(grants, 7, {
        houseId: 3,
        ownerUserIds: [7],
        subjectUserIds: [],
      }),
    ).toBe(true);

    expect(
      isPermissionGranted(grants, 7, {
        houseId: 3,
        ownerUserIds: [],
        subjectUserIds: [7],
      }),
    ).toBe(true);

    expect(
      isPermissionGranted(grants, 7, {
        houseId: 3,
        ownerUserIds: [8],
        subjectUserIds: [9],
      }),
    ).toBe(false);

    expect(isPermissionGranted(grants, 7)).toBe(false);
  });

  it('matchingPermissionGrants filters by code and keeps all scopes', () => {
    const permissions = [
      permission(PERMISSION_CODES.BILL_VIEW, 'self'),
      permission(PERMISSION_CODES.BILL_VIEW, 'platform'),
      permission(PERMISSION_CODES.BILL_MANAGE, 'self'),
    ];

    const grants = matchingPermissionGrants(permissions, PERMISSION_CODES.BILL_VIEW);

    expect(grants.length).toBe(2);
    expect(grants.map((grant) => grant.scopeType)).toEqual(['self', 'platform']);
  });

  it('rejects role assignment without a platform role:assign grant', () => {
    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions: [permission(PERMISSION_CODES.ROLE_ASSIGN, 'self')],
        role: { name: 'landlord', scopeType: 'self' },
      }),
    ).toBe(false);

    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions: [permission(PERMISSION_CODES.ACCOUNTS_VIEW, 'platform')],
        role: { name: 'tenant', scopeType: 'self' },
      }),
    ).toBe(false);
  });

  it('platform role:assign allows assigning any role', () => {
    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions: [permission(PERMISSION_CODES.ROLE_ASSIGN, 'platform')],
        role: { name: 'admin', scopeType: 'platform' },
      }),
    ).toBe(true);
  });
});
