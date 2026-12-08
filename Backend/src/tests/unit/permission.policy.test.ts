import { describe, expect, it } from 'vitest';
import { PERMISSION_CODES } from '../../constants/rbac';
import { canAssignRole } from '../../services/role.policy';
import type { EffectivePermission } from '../../types/user';
import { isPermissionGranted, matchingPermissionGrants } from '../../middleware/permissionPolicy';

const permission = (
  code: string,
  scopeType: EffectivePermission['scopeType'],
  houseId: number | null = null,
): EffectivePermission => ({
  code,
  module: 'test',
  action: 'test',
  scopeType,
  houseId,
});

describe('Permission policy', () => {
  it('platform grant allows any scope without resolving resource', () => {
    const grants = [permission(PERMISSION_CODES.ACCOUNTS_VIEW, 'platform')];

    expect(isPermissionGranted(grants, 1)).toBe(true);
  });

  it('house grant only matches the same house', () => {
    const grants = [permission(PERMISSION_CODES.ROOM_MANAGE, 'house', 10)];

    expect(
      isPermissionGranted(grants, 1, {
        houseId: 10,
        ownerUserIds: [],
        subjectUserIds: [],
      }),
    ).toBe(true);

    expect(
      isPermissionGranted(grants, 1, {
        houseId: 11,
        ownerUserIds: [],
        subjectUserIds: [],
      }),
    ).toBe(false);

    expect(isPermissionGranted(grants, 1)).toBe(false);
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
      permission(PERMISSION_CODES.BILL_VIEW, 'house', 5),
      permission(PERMISSION_CODES.BILL_MANAGE, 'house', 5),
    ];

    const grants = matchingPermissionGrants(permissions, PERMISSION_CODES.BILL_VIEW);

    expect(grants.length).toBe(2);
    expect(grants.map((grant) => grant.scopeType)).toEqual(['self', 'house']);
  });

  it('staff policy allows landlord to assign house staff role to own house', () => {
    const actorPermissions = [permission(PERMISSION_CODES.STAFF_MANAGE, 'self')];

    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions,
        role: { name: 'house_manager', scopeType: 'house' },
        houseId: 4,
        houseOwnerId: 1,
      }),
    ).toBe(true);

    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions,
        role: { name: 'house_manager', scopeType: 'house' },
        houseId: 4,
        houseOwnerId: 2,
      }),
    ).toBe(false);
  });

  it('staff policy rejects non-staff roles and missing house', () => {
    const actorPermissions = [permission(PERMISSION_CODES.STAFF_MANAGE, 'self')];

    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions,
        role: { name: 'landlord_manager', scopeType: 'self' },
        houseId: null,
        houseOwnerId: null,
      }),
    ).toBe(false);

    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions,
        role: { name: 'house_manager', scopeType: 'house' },
        houseId: null,
        houseOwnerId: 1,
      }),
    ).toBe(false);
  });

  it('platform role:assign allows assigning any role', () => {
    expect(
      canAssignRole({
        actorId: 1,
        actorPermissions: [permission(PERMISSION_CODES.ROLE_ASSIGN, 'platform')],
        role: { name: 'admin', scopeType: 'platform' },
        houseId: null,
        houseOwnerId: null,
      }),
    ).toBe(true);
  });
});
