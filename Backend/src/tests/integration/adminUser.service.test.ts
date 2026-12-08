import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { RefreshToken, Session, User, type UserAttributes } from '../../models';
import {
  getAdminUserDetail,
  listAdminUsers,
  updateUserStatus,
} from '../../services/adminUser.service';
import { createSessionWithTokens } from '../../services/session.service';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  daysFromNow,
  findRoleId,
  insertRow,
  updateRow,
} from '../helpers/factories';

type UserRow = UserAttributes;

const context = { userAgent: 'vitest-agent/1.0', ipAddress: '10.4.4.4' };
const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const findUser = (id: number): Promise<UserRow | null> =>
  raw<UserRow | null>(User.findByPk(id, { raw: true }));

const makeAdmin = async (): Promise<number> => {
  const userId = await createUser(sequelize);
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, 'admin'),
    scopeType: 'platform',
  });
  return userId;
};

const activityActions = async (): Promise<string[]> => {
  const rows = await sequelize.query<{ actionType: string }>(
    "SELECT actionType FROM activity_logs WHERE actionType = 'account.status_change'",
    { type: QueryTypes.SELECT },
  );
  return rows.map((row) => row.actionType);
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('listAdminUsers', () => {
  it('paginates users newest first with their active roles', async () => {
    const first = await createUser(sequelize);
    const second = await createUser(sequelize);
    await updateRow(sequelize, 'users', first, {
      createdAt: new Date(Date.now() - 86_400_000),
      updatedAt: new Date(Date.now() - 86_400_000),
    });
    await createRoleAssignment(sequelize, {
      userId: first,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });

    const page = await listAdminUsers({ page: 1, limit: 1 });

    expect(page.total).toBe(2);
    expect(page.users).toHaveLength(1);
    expect(page.users[0]?.id).toBe(second);

    const secondPage = await listAdminUsers({ page: 2, limit: 1 });
    expect(secondPage.users[0]?.id).toBe(first);
    expect(secondPage.users[0]?.roles.map((role) => role.roleName)).toEqual(['tenant']);
  });

  it('does not duplicate users that hold multiple roles', async () => {
    const userId = await createUser(sequelize);
    const landlord = await createUser(sequelize);
    const houseId = await insertRow(sequelize, 'houses', {
      landlordId: landlord,
      name: 'Role House',
      slug: 'role-house',
      address: '1 Role Street',
      provinceCode: '79',
      provinceName: 'Ho Chi Minh',
      listingStatus: 'published',
    });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'house_caretaker'),
      scopeType: 'house',
      houseId,
    });
    await insertRow(sequelize, 'user_roles', {
      userId,
      roleId: await findRoleId(sequelize, 'house_manager'),
      scopeType: 'house',
      houseId,
      expiresAt: new Date(Date.now() - 1_000),
    });

    const page = await listAdminUsers({ page: 1, limit: 10 });

    expect(page.total).toBe(2);
    const listed = page.users.find((user) => user.id === userId);
    expect(listed?.roles.map((role) => role.roleName).sort()).toEqual([
      'house_caretaker',
      'tenant',
    ]);
  });

  it('filters by status and searches name, phone or email', async () => {
    const active = await createUser(sequelize, {
      fullName: 'Nguyen Searchable',
      phone: '0901110001',
      email: 'searchable@example.com',
    });
    await createUser(sequelize, {
      fullName: 'Other Person',
      phone: '0901110002',
      email: 'other@example.com',
      status: 'locked',
    });

    const byStatus = await listAdminUsers({ page: 1, limit: 10, status: 'locked' });
    expect(byStatus.users.map((user) => user.id)).toHaveLength(1);
    expect(byStatus.users[0]?.status).toBe('locked');

    for (const search of ['Searchable', '0901110001', 'searchable@example.com']) {
      const result = await listAdminUsers({ page: 1, limit: 10, search });
      expect(result.users.map((user) => user.id)).toEqual([active]);
    }

    const blank = await listAdminUsers({ page: 1, limit: 10, search: '   ' });
    expect(blank.total).toBe(2);
  });

  it('never exposes password or lock counters', async () => {
    await createUser(sequelize);
    const page = await listAdminUsers({ page: 1, limit: 10 });

    expect(page.users[0]).not.toHaveProperty('password');
    expect(page.users[0]).not.toHaveProperty('failedLoginCount');
    expect(page.users[0]).not.toHaveProperty('lockedUntil');
  });
});

describe('getAdminUserDetail', () => {
  it('returns the profile and active sessions', async () => {
    const userId = await createUser(sequelize);
    const issued = await createSessionWithTokens(userId, context);
    await createSessionWithTokens(userId, context);

    const detail = await getAdminUserDetail(userId);

    expect(detail.user.id).toBe(userId);
    expect(detail.sessions).toHaveLength(2);
    expect(detail.sessions.map((session) => session.id)).toContain(issued.sessionId);
    expect(detail.sessions.every((session) => session.isCurrent === false)).toBe(true);
  });

  it('reports USER_NOT_FOUND', async () => {
    await expect(getAdminUserDetail(999_999)).rejects.toMatchObject({
      code: 'USER_NOT_FOUND',
    });
  });
});

describe('updateUserStatus', () => {
  it('locks an active user, revokes sessions and audits the change', async () => {
    const actor = await createUser(sequelize);
    const userId = await createUser(sequelize);
    await createSessionWithTokens(userId, context);
    await createSessionWithTokens(userId, context);

    const detail = await updateUserStatus(actor, userId, { status: 'locked' }, context);
    const user = await findUser(userId);

    expect(detail.user.status).toBe('locked');
    expect(user?.status).toBe('locked');
    expect(user?.statusBeforeLock).toBe('active');
    expect(await Session.count({ where: { userId, revokedAt: null } })).toBe(0);
    expect(await RefreshToken.count({ where: { userId, revokedAt: null } })).toBe(0);
    expect(detail.sessions).toEqual([]);
    expect(await activityActions()).toEqual(['account.status_change']);
  });

  it('restores the status that existed before locking', async () => {
    const actor = await createUser(sequelize);
    const userId = await createUser(sequelize, { status: 'pending_landlord_upgrade' });

    await updateUserStatus(actor, userId, { status: 'locked' }, context);
    expect((await findUser(userId))?.statusBeforeLock).toBe('pending_landlord_upgrade');

    const detail = await updateUserStatus(actor, userId, { status: 'active' }, context);
    const user = await findUser(userId);

    expect(detail.user.status).toBe('pending_landlord_upgrade');
    expect(user?.status).toBe('pending_landlord_upgrade');
    expect(user?.statusBeforeLock).toBeNull();
  });

  it('clears the temporary lock counters when unlocking', async () => {
    const actor = await createUser(sequelize);
    const userId = await createUser(sequelize, { status: 'locked' });
    await updateRow(sequelize, 'users', userId, {
      statusBeforeLock: 'active',
      failedLoginCount: 4,
      lockedUntil: daysFromNow(1),
    });

    await updateUserStatus(actor, userId, { status: 'active' }, context);
    const user = await findUser(userId);

    expect(user?.status).toBe('active');
    expect(user?.failedLoginCount).toBe(0);
    expect(user?.lockedUntil).toBeNull();
  });

  it('ignores redundant transitions', async () => {
    const actor = await createUser(sequelize);
    const locked = await createUser(sequelize, { status: 'locked' });
    const active = await createUser(sequelize);

    const lockAgain = await updateUserStatus(actor, locked, { status: 'locked' }, context);
    const unlockActive = await updateUserStatus(actor, active, { status: 'active' }, context);

    expect(lockAgain.user.status).toBe('locked');
    expect(unlockActive.user.status).toBe('active');
    expect(await activityActions()).toEqual([]);
  });

  it('refuses locking your own account', async () => {
    const userId = await createUser(sequelize);

    await expect(
      updateUserStatus(userId, userId, { status: 'locked' }, context),
    ).rejects.toMatchObject({ code: 'CANNOT_MODIFY_SELF' });
  });

  it('protects the last active admin', async () => {
    const admin = await makeAdmin();
    const actor = await createUser(sequelize);

    await expect(
      updateUserStatus(actor, admin, { status: 'locked' }, context),
    ).rejects.toMatchObject({ code: 'LAST_ADMIN_PROTECTED' });

    expect((await findUser(admin))?.status).toBe('active');
  });

  it('locks an admin when another active admin remains', async () => {
    const first = await makeAdmin();
    const second = await makeAdmin();

    const detail = await updateUserStatus(second, first, { status: 'locked' }, context);

    expect(detail.user.status).toBe('locked');
    expect(await activityActions()).toEqual(['account.status_change']);
  });

  it('reports USER_NOT_FOUND', async () => {
    const actor = await createUser(sequelize);

    await expect(
      updateUserStatus(actor, 999_999, { status: 'locked' }, context),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });
});
