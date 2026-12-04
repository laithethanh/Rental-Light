import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  clearAccessCache,
  getAccessSnapshot,
  getActiveRoleAssignments,
  getActiveRoleNames,
  getEffectivePermissions,
  invalidateUserAccessCache,
} from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  updateRow,
} from '../helpers/factories';

const assignSelfRole = async (
  userId: number,
  name: 'tenant' | 'landlord_manager',
): Promise<number> => {
  const roleId = await findRoleId(sequelize, name);
  return createRoleAssignment(sequelize, { userId, roleId, scopeType: 'self' });
};

const assignHouseRole = async (
  userId: number,
  houseId: number,
  name: 'house_manager' | 'house_caretaker' | 'house_accountant',
): Promise<number> => {
  const roleId = await findRoleId(sequelize, name);
  return createRoleAssignment(sequelize, { userId, roleId, scopeType: 'house', houseId });
};

beforeEach(async () => {
  await resetDatabase(sequelize);
  await clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('getAccessSnapshot', () => {
  it('returns self-scoped permissions for a tenant', async () => {
    const user = await createUser(sequelize);
    await assignSelfRole(user, 'tenant');

    const snapshot = await getAccessSnapshot(user);

    expect(snapshot).toMatchObject({ userId: user, status: 'active' });
    expect(snapshot.permissions).toContainEqual(
      expect.objectContaining({
        code: 'bill:view',
        module: 'bill',
        action: 'view',
        scopeType: 'self',
        houseId: null,
      }),
    );
    expect(snapshot.permissions.some((p) => p.code === 'accounts:manage_others')).toBe(false);
  });

  it('returns platform-scoped permissions for an admin', async () => {
    const admin = await createUser(sequelize);
    await assignSelfRole(admin, 'tenant');
    const adminRoleId = await findRoleId(sequelize, 'admin');
    await createRoleAssignment(sequelize, {
      userId: admin,
      roleId: adminRoleId,
      scopeType: 'platform',
    });

    const permissions = await getEffectivePermissions(admin);

    expect(permissions).toContainEqual(
      expect.objectContaining({ code: 'role:assign', scopeType: 'platform', houseId: null }),
    );
    expect(permissions.some((p) => p.code === 'system:settings')).toBe(true);
  });

  it('returns house-scoped permissions bound to the assigned house', async () => {
    const landlord = await createUser(sequelize);
    const manager = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    await assignHouseRole(manager, house, 'house_manager');

    const snapshot = await getAccessSnapshot(manager);

    expect(snapshot.permissions).toContainEqual(
      expect.objectContaining({ code: 'bill:manage', scopeType: 'house', houseId: house }),
    );
    expect(snapshot.permissions.every((p) => p.houseId === house)).toBe(true);
  });

  it('unions permissions from every active role of the user', async () => {
    const landlord = await createUser(sequelize);
    const user = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    await assignSelfRole(user, 'tenant');
    await assignSelfRole(user, 'landlord_manager');
    await assignHouseRole(user, house, 'house_accountant');

    const snapshot = await getAccessSnapshot(user);

    expect(snapshot.permissions).toContainEqual(
      expect.objectContaining({ code: 'bill:view', scopeType: 'self' }),
    );
    expect(snapshot.permissions).toContainEqual(
      expect.objectContaining({ code: 'house:create', scopeType: 'self' }),
    );
    expect(snapshot.permissions).toContainEqual(
      expect.objectContaining({ code: 'bill:manage', scopeType: 'house', houseId: house }),
    );
  });

  it('keeps one grant per house when the same role is assigned to two houses', async () => {
    const landlord = await createUser(sequelize);
    const manager = await createUser(sequelize);
    const firstHouse = await createHouse(sequelize, landlord);
    const secondHouse = await createHouse(sequelize, landlord);
    await assignHouseRole(manager, firstHouse, 'house_manager');
    await assignHouseRole(manager, secondHouse, 'house_manager');

    const snapshot = await getAccessSnapshot(manager);
    const billManageGrants = snapshot.permissions.filter((p) => p.code === 'bill:manage');

    expect(billManageGrants.map((p) => p.houseId).sort((a, b) => Number(a) - Number(b))).toEqual([
      firstHouse,
      secondHouse,
    ]);
    expect(await getActiveRoleNames(manager)).toEqual(['house_manager']);
  });

  it('excludes a revoked role assignment', async () => {
    const user = await createUser(sequelize);
    const assignment = await assignSelfRole(user, 'tenant');
    await updateRow(sequelize, 'user_roles', assignment, { revokedAt: new Date() });

    const snapshot = await getAccessSnapshot(user);

    expect(snapshot.permissions).toEqual([]);
    expect(await getActiveRoleAssignments(user)).toEqual([]);
  });

  it('excludes an expired role assignment', async () => {
    const user = await createUser(sequelize);
    const assignment = await assignSelfRole(user, 'tenant');
    await updateRow(sequelize, 'user_roles', assignment, {
      expiresAt: new Date(Date.now() - 60_000),
    });

    const snapshot = await getAccessSnapshot(user);

    expect(snapshot.permissions).toEqual([]);
  });

  it('includes an assignment that expires in the future', async () => {
    const user = await createUser(sequelize);
    const assignment = await assignSelfRole(user, 'tenant');
    await updateRow(sequelize, 'user_roles', assignment, {
      expiresAt: new Date(Date.now() + 60_000),
    });

    const snapshot = await getAccessSnapshot(user);

    expect(snapshot.permissions.length).toBeGreaterThan(0);
  });

  it('excludes permissions that were deactivated', async () => {
    const user = await createUser(sequelize);
    await assignSelfRole(user, 'tenant');

    await sequelize.query("UPDATE permissions SET isActive = 0 WHERE code = 'bill:view'");

    try {
      const snapshot = await getAccessSnapshot(user);
      expect(snapshot.permissions.some((p) => p.code === 'bill:view')).toBe(false);
      expect(snapshot.permissions.some((p) => p.code === 'bill:manage')).toBe(false);
    } finally {
      await sequelize.query("UPDATE permissions SET isActive = 1 WHERE code = 'bill:view'");
    }
  });

  it('returns the account status alongside permissions', async () => {
    const user = await createUser(sequelize, { status: 'locked' });
    await assignSelfRole(user, 'tenant');

    const snapshot = await getAccessSnapshot(user);

    expect(snapshot.status).toBe('locked');
    expect(snapshot.permissions.length).toBeGreaterThan(0);
  });

  it('rejects unknown users with UNAUTHENTICATED', async () => {
    await expect(getAccessSnapshot(987_654)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
  });

  it('does not cache a failed permission load', async () => {
    const missingId = 987_654;
    await expect(getAccessSnapshot(missingId)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });

    await insertRow(sequelize, 'users', {
      id: missingId,
      fullName: 'Late User',
      phone: '0900009876',
      password: 'hash',
      status: 'active',
    });
    const tenantRoleId = await findRoleId(sequelize, 'tenant');
    await createRoleAssignment(sequelize, {
      userId: missingId,
      roleId: tenantRoleId,
      scopeType: 'self',
    });

    const snapshot = await getAccessSnapshot(missingId);
    expect(snapshot.userId).toBe(missingId);
    expect(snapshot.permissions.length).toBeGreaterThan(0);
  });

  it('serves a cached snapshot until it is invalidated', async () => {
    const user = await createUser(sequelize);
    const assignment = await assignSelfRole(user, 'tenant');

    const cached = await getAccessSnapshot(user);
    expect(cached.permissions.length).toBeGreaterThan(0);

    await updateRow(sequelize, 'user_roles', assignment, { revokedAt: new Date() });

    const stillCached = await getAccessSnapshot(user);
    expect(stillCached.permissions.length).toBe(cached.permissions.length);

    await invalidateUserAccessCache(user);

    const refreshed = await getAccessSnapshot(user);
    expect(refreshed.permissions).toEqual([]);
  });

  it('clearAccessCache refreshes every user', async () => {
    const first = await createUser(sequelize);
    const second = await createUser(sequelize);
    const firstAssignment = await assignSelfRole(first, 'tenant');
    const secondAssignment = await assignSelfRole(second, 'tenant');
    await getAccessSnapshot(first);
    await getAccessSnapshot(second);

    await updateRow(sequelize, 'user_roles', firstAssignment, { revokedAt: new Date() });
    await updateRow(sequelize, 'user_roles', secondAssignment, { revokedAt: new Date() });
    await clearAccessCache();

    expect((await getAccessSnapshot(first)).permissions).toEqual([]);
    expect((await getAccessSnapshot(second)).permissions).toEqual([]);
  });
});

describe('getActiveRoleAssignments', () => {
  it('returns role summaries ordered by role name, scope and house', async () => {
    const landlord = await createUser(sequelize);
    const user = await createUser(sequelize);
    const house = await createHouse(sequelize, landlord);
    await assignSelfRole(user, 'tenant');
    await assignHouseRole(user, house, 'house_accountant');

    const roles = await getActiveRoleAssignments(user);

    expect(roles).toEqual([
      expect.objectContaining({
        name: 'house_accountant',
        scopeType: 'house',
        houseId: house,
      }),
      expect.objectContaining({ name: 'tenant', scopeType: 'self', houseId: null }),
    ]);
  });

  it('returns an empty list for a user without roles', async () => {
    const user = await createUser(sequelize);

    expect(await getActiveRoleAssignments(user)).toEqual([]);
    expect(await getActiveRoleNames(user)).toEqual([]);
  });

  it('counts only currently active assignments', async () => {
    const user = await createUser(sequelize);
    const assignment = await assignSelfRole(user, 'tenant');
    await updateRow(sequelize, 'user_roles', assignment, {
      expiresAt: new Date(Date.now() - 1_000),
    });

    const rows = await sequelize.query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM user_roles WHERE userId = ?',
      { replacements: [user], type: QueryTypes.SELECT },
    );

    expect(Number(rows[0]?.total)).toBe(1);
    expect(await getActiveRoleNames(user)).toEqual([]);
  });
});
