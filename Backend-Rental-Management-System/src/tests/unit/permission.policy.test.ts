import assert from 'node:assert/strict';
import { test } from 'vitest';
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

test('platform grant allows any scope without resolving resource', () => {
  const grants = [permission(PERMISSION_CODES.ACCOUNTS_VIEW, 'platform')];

  assert.equal(isPermissionGranted(grants, 1), true);
});

test('house grant only matches the same house', () => {
  const grants = [permission(PERMISSION_CODES.ROOM_MANAGE, 'house', 10)];

  assert.equal(
    isPermissionGranted(grants, 1, {
      houseId: 10,
      ownerUserIds: [],
      subjectUserIds: [],
    }),
    true,
  );

  assert.equal(
    isPermissionGranted(grants, 1, {
      houseId: 11,
      ownerUserIds: [],
      subjectUserIds: [],
    }),
    false,
  );

  assert.equal(isPermissionGranted(grants, 1), false);
});

test('self grant matches owner or subject user only', () => {
  const grants = [permission(PERMISSION_CODES.CONTRACT_VIEW, 'self')];

  assert.equal(
    isPermissionGranted(grants, 7, {
      houseId: 3,
      ownerUserIds: [7],
      subjectUserIds: [],
    }),
    true,
  );

  assert.equal(
    isPermissionGranted(grants, 7, {
      houseId: 3,
      ownerUserIds: [],
      subjectUserIds: [7],
    }),
    true,
  );

  assert.equal(
    isPermissionGranted(grants, 7, {
      houseId: 3,
      ownerUserIds: [8],
      subjectUserIds: [9],
    }),
    false,
  );

  assert.equal(isPermissionGranted(grants, 7), false);
});

test('matchingPermissionGrants filters by code and keeps all scopes', () => {
  const permissions = [
    permission(PERMISSION_CODES.BILL_VIEW, 'self'),
    permission(PERMISSION_CODES.BILL_VIEW, 'house', 5),
    permission(PERMISSION_CODES.BILL_MANAGE, 'house', 5),
  ];

  const grants = matchingPermissionGrants(permissions, PERMISSION_CODES.BILL_VIEW);

  assert.equal(grants.length, 2);
  assert.deepEqual(
    grants.map((grant) => grant.scopeType),
    ['self', 'house'],
  );
});

test('staff policy allows landlord to assign house staff role to own house', () => {
  const actorPermissions = [permission(PERMISSION_CODES.STAFF_MANAGE, 'self')];

  assert.equal(
    canAssignRole({
      actorId: 1,
      actorPermissions,
      role: { name: 'house_manager', scopeType: 'house' },
      houseId: 4,
      houseOwnerId: 1,
    }),
    true,
  );

  assert.equal(
    canAssignRole({
      actorId: 1,
      actorPermissions,
      role: { name: 'house_manager', scopeType: 'house' },
      houseId: 4,
      houseOwnerId: 2,
    }),
    false,
  );
});

test('staff policy rejects non-staff roles and missing house', () => {
  const actorPermissions = [permission(PERMISSION_CODES.STAFF_MANAGE, 'self')];

  assert.equal(
    canAssignRole({
      actorId: 1,
      actorPermissions,
      role: { name: 'landlord_manager', scopeType: 'self' },
      houseId: null,
      houseOwnerId: null,
    }),
    false,
  );

  assert.equal(
    canAssignRole({
      actorId: 1,
      actorPermissions,
      role: { name: 'house_manager', scopeType: 'house' },
      houseId: null,
      houseOwnerId: 1,
    }),
    false,
  );
});

test('platform role:assign allows assigning any role', () => {
  assert.equal(
    canAssignRole({
      actorId: 1,
      actorPermissions: [permission(PERMISSION_CODES.ROLE_ASSIGN, 'platform')],
      role: { name: 'admin', scopeType: 'platform' },
      houseId: null,
      houseOwnerId: null,
    }),
    true,
  );
});