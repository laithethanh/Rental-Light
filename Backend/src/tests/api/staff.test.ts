import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { QueryTypes } from 'sequelize';

import { sequelize } from '../../config/database';
import { clearAccessCache } from '../../services/rbac.service';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoleAssignment,
  createUser,
  ensureLandlordProfile,
  findRoleId,
  insertRow,
  nextSequence,
  toE164Phone,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

type AccountRole = 'landlord_manager' | 'admin' | 'tenant' | 'house_manager' | 'house_caretaker' | 'house_accountant';

interface ApiAccount {
  userId: number;
  phone: string;
  agent: Awaited<ReturnType<typeof loginAs>>['agent'];
  accessToken: string;
}

const makeAccount = async (
  roleName: AccountRole,
  options: { houseId?: number; status?: 'active' | 'locked' | 'pending_landlord_upgrade' } = {},
): Promise<ApiAccount> => {
  const phone = `091${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
    status: options.status ?? 'active',
  });
  if (roleName === 'landlord_manager') {
    await ensureLandlordProfile(sequelize, userId);
  }
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: roleName === 'admin' ? 'platform' : roleName === 'landlord_manager' || roleName === 'tenant' ? 'self' : 'house',
    ...(roleName === 'house_manager' || roleName === 'house_caretaker' || roleName === 'house_accountant'
      ? { houseId: options.houseId }
      : {}),
  });
  const { agent, accessToken } = await loginAs(phone, PASSWORD);
  return { userId, phone, agent, accessToken };
};

const expectError = (response: { body: { code?: string } }, code: string) => {
  expect(response.body.code).toBe(code);
};

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase(sequelize);
  await clearAccessCache();
});

afterAll(async () => {
  await sequelize.close();
});

describe('House staff API', () => {
  it('returns only the three assignable house roles and lists an empty house staff roster', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);

    const roles = await landlord.agent
      .get('/api/landlord/staff/roles')
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(roles.body.data.roles.map((role: { name: string }) => role.name)).toEqual([
      'house_manager',
      'house_caretaker',
      'house_accountant',
    ]);

    const list = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .query({ page: 1, limit: 10 })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(list.body.data).toEqual([]);
    expect(list.body.pagination).toMatchObject({ total: 0, page: 1, limit: 10, totalPages: 0 });
  });

  it('blocks staff assignment writes while the house owner is suspended', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const staffUser = await createUser(sequelize);
    await sequelize.query('UPDATE landlord_profiles SET kycStatus = ? WHERE userId = ?', {
      replacements: ['suspended', landlord.userId],
    });

    const blocked = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: staffUser, roleId: await findRoleId(sequelize, 'house_manager') })
      .expect(403);
    expectError(blocked, 'LANDLORD_SUSPENDED');

    const list = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(list.body.data).toEqual([]);
  });

  it('assigns manager, caretaker and accountant roles and returns the assigned staff in filtered/paginated lists', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const staffUsers = [await createUser(sequelize), await createUser(sequelize), await createUser(sequelize)];
    const roles = ['house_manager', 'house_caretaker', 'house_accountant'] as const;
    const assignmentIds: number[] = [];

    for (let index = 0; index < roles.length; index += 1) {
      const response = await landlord.agent
        .post(`/api/landlord/houses/${houseId}/staff`)
        .set('Authorization', bearer(landlord.accessToken))
        .send({ userId: staffUsers[index], roleId: await findRoleId(sequelize, roles[index]) })
        .expect(201);
      expect(response.body.data.assignment).toMatchObject({
        houseId,
        scopeType: 'house',
        roleName: roles[index],
      });
      assignmentIds.push(Number(response.body.data.assignment.id));
    }

    const all = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .query({ page: 1, limit: 2 })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.pagination).toMatchObject({ total: 3, totalPages: 2 });

    const filtered = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .query({ roleName: 'house_caretaker', search: 'Test User' })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].assignment).toMatchObject({ id: expect.any(Number), roleName: 'house_caretaker', houseId });
    expect(filtered.body.data[0].user).toMatchObject({ id: staffUsers[1], status: 'active' });
    expect(assignmentIds).toHaveLength(3);
  });

  it('updates an assignment expiration to a future date and to no expiration, rejects past/missing dates', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const staffUser = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_manager');
    const assigned = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: staffUser, roleId, expiresAt: new Date(Date.now() + 86_400_000).toISOString() })
      .expect(201);
    const assignmentId = Number(assigned.body.data.assignment.id);
    const basePath = `/api/landlord/houses/${houseId}/staff/${staffUser}/assignments/${assignmentId}`;

    const past = await landlord.agent
      .patch(basePath)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ expiresAt: new Date(Date.now() - 86_400_000).toISOString() })
      .expect(400);
    expectError(past, 'VALIDATION_ERROR');

    const missing = await landlord.agent
      .patch(basePath)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(400);
    expectError(missing, 'VALIDATION_ERROR');

    const future = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const extended = await landlord.agent
      .patch(basePath)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ expiresAt: future })
      .expect(200);
    expect(new Date(extended.body.data.assignment.expiresAt).getTime()).toBeCloseTo(new Date(future).getTime(), -2);

    const permanent = await landlord.agent
      .patch(basePath)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ expiresAt: null })
      .expect(200);
    expect(permanent.body.data.assignment.expiresAt).toBeNull();
  });

  it('revokes a staff assignment, removes it from the active roster and rejects repeated or mismatched revocations', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const staffUser = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_caretaker');
    const created = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: staffUser, roleId })
      .expect(201);
    const assignmentId = Number(created.body.data.assignment.id);
    const path = `/api/landlord/houses/${houseId}/staff/${staffUser}/assignments/${assignmentId}`;

    const revoked = await landlord.agent
      .delete(path)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(revoked.body.data.assignment.id).toBe(assignmentId);
    const persisted = await sequelize.query<{ revokedAt: Date | null }>(
      'SELECT revokedAt FROM user_roles WHERE id = ?',
      { replacements: [assignmentId], type: QueryTypes.SELECT },
    );
    expect(persisted[0]?.revokedAt).toBeTruthy();

    const roster = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(roster.body.data).toEqual([]);

    const repeated = await landlord.agent
      .delete(path)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(repeated, 'ROLE_ASSIGNMENT_NOT_FOUND');

    const wrongUser = await landlord.agent
      .patch(`/api/landlord/houses/${houseId}/staff/987654321/assignments/${assignmentId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ expiresAt: null })
      .expect(404);
    expectError(wrongUser, 'ROLE_ASSIGNMENT_NOT_FOUND');
  });

  it('filters inactive and expired staff assignments and filters staff by account status', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const activeStaff = await createUser(sequelize, { fullName: 'Nguyen Van Active' });
    const lockedStaff = await createUser(sequelize, { fullName: 'Nguyen Van Locked', status: 'locked' });
    const expiredStaff = await createUser(sequelize, { fullName: 'Nguyen Van Expired' });
    const roleId = await findRoleId(sequelize, 'house_accountant');

    await createRoleAssignment(sequelize, { userId: activeStaff, roleId, scopeType: 'house', houseId });
    await createRoleAssignment(sequelize, { userId: lockedStaff, roleId, scopeType: 'house', houseId });
    await insertRow(sequelize, 'user_roles', {
      userId: expiredStaff,
      roleId,
      scopeType: 'house',
      houseId,
      expiresAt: new Date(Date.now() - 60_000),
      revokedAt: null,
    });
    const locked = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .query({ status: 'locked' })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(locked.body.data).toHaveLength(1);
    expect(locked.body.data[0].user).toMatchObject({ id: lockedStaff, status: 'locked' });

    const active = await landlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .query({ status: 'active', search: 'Nguyen Van' })
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(active.body.data).toHaveLength(1);
    expect(active.body.data[0].user.id).toBe(activeStaff);
  });

  it('rejects non-staff roles, unknown roles/users, locked users, the landlord as staff and duplicate assignment', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const normalUser = await createUser(sequelize);
    const lockedUser = await createUser(sequelize, { status: 'locked' });
    const managerRoleId = await findRoleId(sequelize, 'house_manager');

    const invalidRole = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: normalUser, roleId: await findRoleId(sequelize, 'tenant') })
      .expect(422);
    expectError(invalidRole, 'STAFF_USER_NOT_ELIGIBLE');

    const missingRole = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: normalUser, roleId: 987654321 })
      .expect(422);
    expectError(missingRole, 'STAFF_USER_NOT_ELIGIBLE');

    const missingUser = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: 987654321, roleId: managerRoleId })
      .expect(404);
    expectError(missingUser, 'USER_NOT_FOUND');

    const locked = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: lockedUser, roleId: managerRoleId })
      .expect(422);
    expectError(locked, 'STAFF_USER_NOT_ELIGIBLE');

    const self = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: landlord.userId, roleId: managerRoleId })
      .expect(422);
    expectError(self, 'STAFF_USER_NOT_ELIGIBLE');

    await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: normalUser, roleId: managerRoleId })
      .expect(201);
    const duplicate = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: normalUser, roleId: managerRoleId })
      .expect(409);
    expectError(duplicate, 'ROLE_ALREADY_ASSIGNED');
  });

  it('assigns staff by phone and role name and revokes by assignment id', async () => {
    const landlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const localPhone = `098${String(nextSequence()).padStart(7, '0').slice(-7)}`;
    const staffUser = await createUser(sequelize, { phone: toE164Phone(localPhone) });

    const created = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ phone: localPhone, roleName: 'house_manager' })
      .expect(201);
    expect(created.body.data.assignment).toMatchObject({
      roleName: 'house_manager',
      houseId,
      scopeType: 'house',
    });
    const assignmentId = Number(created.body.data.assignment.id);
    const assignedRows = await sequelize.query<{ userId: number }>(
      'SELECT userId FROM user_roles WHERE id = ?',
      { replacements: [assignmentId], type: QueryTypes.SELECT },
    );
    expect(assignedRows[0]?.userId).toBe(staffUser);

    const revoked = await landlord.agent
      .delete(`/api/landlord/houses/${houseId}/staff/assignments/${assignmentId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    expect(revoked.body.data.assignment.id).toBe(assignmentId);

    const repeated = await landlord.agent
      .delete(`/api/landlord/houses/${houseId}/staff/assignments/${assignmentId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(404);
    expectError(repeated, 'ROLE_ASSIGNMENT_NOT_FOUND');
  });

  it('validates ids and assignment payloads and enforces house ownership and staff-manage permissions', async () => {
    const landlord = await makeAccount('landlord_manager');
    const otherLandlord = await makeAccount('landlord_manager');
    const houseId = await createHouse(sequelize, landlord.userId);
    const staff = await createUser(sequelize);
    const roleId = await findRoleId(sequelize, 'house_manager');

    const invalidId = await landlord.agent
      .get('/api/landlord/houses/0/staff')
      .set('Authorization', bearer(landlord.accessToken))
      .expect(400);
    expectError(invalidId, 'VALIDATION_ERROR');

    const invalidPayload = await landlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ userId: -1, roleId })
      .expect(400);
    expectError(invalidPayload, 'VALIDATION_ERROR');

    const notOwnerList = await otherLandlord.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(otherLandlord.accessToken))
      .expect(403);
    expectError(notOwnerList, 'FORBIDDEN');

    const notOwnerAssign = await otherLandlord.agent
      .post(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(otherLandlord.accessToken))
      .send({ userId: staff, roleId })
      .expect(403);
    expectError(notOwnerAssign, 'FORBIDDEN');

    const manager = await makeAccount('house_manager', { houseId });
    const managerCannotManageStaff = await manager.agent
      .get(`/api/landlord/houses/${houseId}/staff`)
      .set('Authorization', bearer(manager.accessToken))
      .expect(403);
    expectError(managerCannotManageStaff, 'FORBIDDEN');
  });
});
