import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { UserRole, type UserRoleAttributes } from '../../models';
import {
  assignRole,
  countActiveAdmins,
  getActiveAssignmentSummary,
  hasActiveAdminAssignment,
  listRolesWithPermissions,
  lockAdminRoleRow,
  revokeRoleAssignment,
} from '../../services/role.service';
import {
  clearAccessCache,
  getAccessSnapshot,
} from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoleAssignment,
  createUser,
  daysFromNow,
  findRoleId,
  insertRow,
  updateRow,
} from '../helpers/factories';

const context = { userAgent: 'vitest-agent/1.0', ipAddress: '10.2.2.2' };

type AssignmentRow = UserRoleAttributes;

const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const findAssignment = (id: number): Promise<AssignmentRow | null> =>
  raw<AssignmentRow | null>(UserRole.findByPk(id, { raw: true }));

const snapshotOf = async (userId: number) => {
  await clearAccessCache();
  return getAccessSnapshot(userId);
};

const makeAdmin = async (): Promise<number> => {
  const userId = await createUser(sequelize);
  const roleId = await findRoleId(sequelize, 'admin');
  await createRoleAssignment(sequelize, {
    userId,
    roleId,
    scopeType: 'platform',
  });
  return userId;
};

const makeLandlord = async (): Promise<{ userId: number; houseId: number }> => {
  const userId = await createUser(sequelize);
  const roleId = await findRoleId(sequelize, 'landlord_manager');
  await createRoleAssignment(sequelize, { userId, roleId, scopeType: 'self' });
  const houseId = await createHouse(sequelize, userId);
  return { userId, houseId };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
  await clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('assignRole', () => {
  it('lets a platform admin grant a self role and logs the change', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const tenantRoleId = await findRoleId(sequelize, 'tenant');
    const before = await snapshotOf(target);

    const summary = await assignRole(
      await snapshotOf(admin),
      { userId: target, roleId: tenantRoleId },
      context,
    );

    expect(before.permissions).toEqual([]);
    expect(summary).toMatchObject({
      roleId: tenantRoleId,
      roleName: 'tenant',
      scopeType: 'self',
      houseId: null,
      grantedBy: admin,
      expiresAt: null,
    });
    expect(summary.grantedAt).toBeInstanceOf(Date);

    const after = await snapshotOf(target);
    expect(after.permissions.map((permission) => permission.code)).toContain('bill:view');

    const stored = await findAssignment(summary.id);
    expect(stored).toMatchObject({ userId: target, grantedBy: admin, revokedAt: null });

    const logs = await sequelize.query<{ actionType: string; userId: number }>(
      'SELECT actionType, userId FROM activity_logs',
      { type: QueryTypes.SELECT },
    );
    expect(logs).toContainEqual({ actionType: 'role.assign', userId: admin });
  });

  it('lets a platform admin grant a house role with its house', async () => {
    const admin = await makeAdmin();
    const landlord = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlord);
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_manager');

    const summary = await assignRole(
      await snapshotOf(admin),
      { userId: target, roleId, houseId },
      context,
    );

    expect(summary).toMatchObject({ scopeType: 'house', houseId, roleName: 'house_manager' });
    expect((await snapshotOf(target)).permissions).toContainEqual(
      expect.objectContaining({ code: 'bill:manage', scopeType: 'house', houseId }),
    );
  });

  it('requires a house for a house-scoped role', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_manager');

    await expect(
      assignRole(await snapshotOf(admin), { userId: target, roleId }, context),
    ).rejects.toMatchObject({ code: 'ROLE_HOUSE_REQUIRED' });
  });

  it('rejects a house for a non-house role', async () => {
    const admin = await makeAdmin();
    const landlord = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlord);
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');

    await expect(
      assignRole(await snapshotOf(admin), { userId: target, roleId, houseId }, context),
    ).rejects.toMatchObject({ code: 'ROLE_HOUSE_NOT_ALLOWED' });
  });

  it('rejects a missing house and a missing role', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const snapshot = await snapshotOf(admin);
    const houseRoleId = await findRoleId(sequelize, 'house_caretaker');

    await expect(
      assignRole(snapshot, { userId: target, roleId: houseRoleId, houseId: 999_999 }, context),
    ).rejects.toMatchObject({ code: 'HOUSE_NOT_FOUND' });

    await expect(
      assignRole(snapshot, { userId: target, roleId: 999_999 }, context),
    ).rejects.toMatchObject({ code: 'ROLE_NOT_FOUND' });
  });

  it('lets a landlord assign staff roles inside their own house', async () => {
    const { userId: landlord, houseId } = await makeLandlord();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_caretaker');

    const summary = await assignRole(
      await snapshotOf(landlord),
      { userId: target, roleId, houseId },
      context,
    );

    expect(summary).toMatchObject({ roleName: 'house_caretaker', houseId, grantedBy: landlord });
  });

  it('blocks a landlord from assigning into another house or a self role', async () => {
    const { userId: landlord } = await makeLandlord();
    const otherLandlord = await createUser(sequelize);
    const otherHouseId = await createHouse(sequelize, otherLandlord);
    const target = await createUser(sequelize);
    const caretakerRoleId = await findRoleId(sequelize, 'house_caretaker');
    const tenantRoleId = await findRoleId(sequelize, 'tenant');
    const snapshot = await snapshotOf(landlord);

    await expect(
      assignRole(
        snapshot,
        { userId: target, roleId: caretakerRoleId, houseId: otherHouseId },
        context,
      ),
    ).rejects.toMatchObject({ code: 'ROLE_NOT_ASSIGNABLE' });

    await expect(
      assignRole(snapshot, { userId: target, roleId: tenantRoleId }, context),
    ).rejects.toMatchObject({ code: 'ROLE_NOT_ASSIGNABLE' });
  });

  it('blocks a tenant from assigning any role', async () => {
    const tenant = await createUser(sequelize);
    await createRoleAssignment(sequelize, {
      userId: tenant,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });
    const target = await createUser(sequelize);

    await expect(
      assignRole(
        await snapshotOf(tenant),
        { userId: target, roleId: await findRoleId(sequelize, 'tenant') },
        context,
      ),
    ).rejects.toMatchObject({ code: 'ROLE_NOT_ASSIGNABLE' });
  });

  it('rejects missing and inactive target users', async () => {
    const admin = await makeAdmin();
    const snapshot = await snapshotOf(admin);
    const roleId = await findRoleId(sequelize, 'tenant');

    await expect(
      assignRole(snapshot, { userId: 999_999, roleId }, context),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });

    const locked = await createUser(sequelize, { status: 'locked' });
    await expect(
      assignRole(snapshot, { userId: locked, roleId }, context),
    ).rejects.toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
  });

  it('rejects a duplicate active assignment', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');

    await assignRole(await snapshotOf(admin), { userId: target, roleId }, context);

    await expect(
      assignRole(await snapshotOf(admin), { userId: target, roleId }, context),
    ).rejects.toMatchObject({ code: 'ROLE_ALREADY_ASSIGNED' });

    expect(await UserRole.count({ where: { userId: target, revokedAt: null } })).toBe(1);
  });

  it('replaces an expired assignment instead of stacking it', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    const oldId = await insertRow(sequelize, 'user_roles', {
      userId: target,
      roleId,
      scopeType: 'self',
      expiresAt: new Date(Date.now() - 60_000),
    });

    const summary = await assignRole(
      await snapshotOf(admin),
      { userId: target, roleId },
      context,
    );

    expect(summary.id).not.toBe(oldId);
    expect((await findAssignment(oldId))?.revokedAt).toBeInstanceOf(Date);
    expect(await UserRole.count({ where: { userId: target, revokedAt: null } })).toBe(1);
  });

  it('rejects an expiry in the past', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');

    await expect(
      assignRole(
        await snapshotOf(admin),
        { userId: target, roleId, expiresAt: new Date(Date.now() - 1_000) },
        context,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('keeps a valid future expiry', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    const expiresAt = daysFromNow(5);

    const summary = await assignRole(
      await snapshotOf(admin),
      { userId: target, roleId, expiresAt },
      context,
    );

    expect(summary.expiresAt?.getTime()).toBeGreaterThan(Date.now());
  });
});

describe('revokeRoleAssignment', () => {
  it('revokes an assignment and invalidates the cached access snapshot', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    const summary = await assignRole(
      await snapshotOf(admin),
      { userId: target, roleId },
      context,
    );
    expect((await snapshotOf(target)).permissions.length).toBeGreaterThan(0);

    const revoked = await revokeRoleAssignment(admin, target, summary.id, context);

    expect(revoked.id).toBe(summary.id);
    expect((await findAssignment(summary.id))?.revokedAt).toBeInstanceOf(Date);
    expect((await snapshotOf(target)).permissions).toEqual([]);

    const logs = await sequelize.query<{ actionType: string }>(
      "SELECT actionType FROM activity_logs WHERE actionType = 'role.revoke'",
      { type: QueryTypes.SELECT },
    );
    expect(logs).toHaveLength(1);
  });

  it('refuses to revoke an assignment of the actor', async () => {
    const admin = await makeAdmin();
    const roleId = await findRoleId(sequelize, 'tenant');
    const assignmentId = await createRoleAssignment(sequelize, {
      userId: admin,
      roleId,
      scopeType: 'self',
    });

    await expect(
      revokeRoleAssignment(admin, admin, assignmentId, context),
    ).rejects.toMatchObject({ code: 'CANNOT_MODIFY_SELF' });
  });

  it('reports missing or already revoked assignments', async () => {
    const admin = await makeAdmin();
    const target = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'tenant');
    const assignmentId = await createRoleAssignment(sequelize, {
      userId: target,
      roleId,
      scopeType: 'self',
    });

    await expect(
      revokeRoleAssignment(admin, target, 999_999, context),
    ).rejects.toMatchObject({ code: 'ROLE_ASSIGNMENT_NOT_FOUND' });

    await updateRow(sequelize, 'user_roles', assignmentId, { revokedAt: new Date() });

    await expect(
      revokeRoleAssignment(admin, target, assignmentId, context),
    ).rejects.toMatchObject({ code: 'ROLE_ASSIGNMENT_NOT_FOUND' });
  });

  it('protects the last active admin', async () => {
    const admin = await makeAdmin();
    const actor = await createUser(sequelize);
    const assignment = await raw<AssignmentRow | null>(
      UserRole.findOne({ where: { userId: admin }, raw: true }),
    );
    const adminRoleId = await findRoleId(sequelize, 'admin');
    const active = await UserRole.count({ where: { roleId: adminRoleId, revokedAt: null } });

    expect(active).toBe(1);
    await expect(
      revokeRoleAssignment(actor, admin, Number(assignment?.id), context),
    ).rejects.toMatchObject({ code: 'LAST_ADMIN_PROTECTED' });
  });

  it('allows revoking an admin when another active admin remains', async () => {
    const first = await makeAdmin();
    const second = await makeAdmin();
    const assignment = await raw<AssignmentRow | null>(
      UserRole.findOne({ where: { userId: first }, raw: true }),
    );

    await expect(
      revokeRoleAssignment(second, first, Number(assignment?.id), context),
    ).resolves.toMatchObject({ id: Number(assignment?.id) });

    expect((await findAssignment(Number(assignment?.id)))?.revokedAt).toBeInstanceOf(Date);
  });
});

describe('admin role helpers', () => {
  it('counts only active administrators of active accounts', async () => {
    const active = await makeAdmin();
    const locked = await makeAdmin();
    await updateRow(sequelize, 'users', locked, { status: 'locked' });
    const adminRoleId = await findRoleId(sequelize, 'admin');

    expect(await countActiveAdmins()).toBe(1);
    expect(await countActiveAdmins(active)).toBe(0);

    const transaction = await sequelize.transaction();
    expect(await lockAdminRoleRow(transaction)).toBe(adminRoleId);
    expect(await hasActiveAdminAssignment(active, adminRoleId, transaction)).toBe(true);
    expect(await hasActiveAdminAssignment(locked, adminRoleId, transaction)).toBe(true);
    await transaction.commit();
  });

  it('ignores expired admin assignments', async () => {
    const userId = await createUser(sequelize);
    const adminRoleId = await findRoleId(sequelize, 'admin');
    await insertRow(sequelize, 'user_roles', {
      userId,
      roleId: adminRoleId,
      scopeType: 'platform',
      expiresAt: new Date(Date.now() - 1_000),
    });
    const transaction = await sequelize.transaction();

    expect(await hasActiveAdminAssignment(userId, adminRoleId, transaction)).toBe(false);
    expect(await countActiveAdmins()).toBe(0);
    await transaction.commit();
  });
});

describe('role listings', () => {
  it('lists seeded roles sorted by name with sorted permissions', async () => {
    const roles = await listRolesWithPermissions();

    expect(roles.map((role) => role.name)).toEqual([
      'admin',
      'house_accountant',
      'house_caretaker',
      'house_manager',
      'landlord_manager',
      'tenant',
    ]);

    const tenant = roles.find((role) => role.name === 'tenant');
    expect(tenant?.scopeType).toBe('self');
    expect(tenant?.permissions.map((permission) => permission.code)).toContain('bill:view');

    const admin = roles.find((role) => role.name === 'admin');
    expect(admin?.scopeType).toBe('platform');

    for (const role of roles) {
      const keys = role.permissions.map(
        (permission) => `${permission.module}\u0000${permission.action}`,
      );
      expect(keys).toEqual([...keys].sort());
    }
  });

  it('returns active assignments in grant order', async () => {
    const userId = await createUser(sequelize);
    const tenantId = await findRoleId(sequelize, 'tenant');
    const caretakerId = await findRoleId(sequelize, 'house_caretaker');
    const landlord = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlord);
    const first = await insertRow(sequelize, 'user_roles', {
      userId,
      roleId: tenantId,
      scopeType: 'self',
      grantedAt: new Date(Date.now() - 60_000),
    });
    const second = await insertRow(sequelize, 'user_roles', {
      userId,
      roleId: caretakerId,
      scopeType: 'house',
      houseId,
      grantedAt: new Date(Date.now() - 30_000),
    });
    await insertRow(sequelize, 'user_roles', {
      userId,
      roleId: tenantId,
      scopeType: 'self',
      revokedAt: new Date(),
    });

    const assignments = await getActiveAssignmentSummary(userId);

    expect(assignments.map((assignment) => assignment.id)).toEqual([first, second]);
    expect(assignments.map((assignment) => assignment.roleName)).toEqual([
      'tenant',
      'house_caretaker',
    ]);
    expect(assignments[1]?.houseId).toBe(houseId);
  });
});
