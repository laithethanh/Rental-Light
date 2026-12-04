import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { clearAccessCache } from '../../services/rbac.service';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import { createRoleAssignment, createUser, findRoleId, toE164Phone } from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';

let passwordHash: string;

const createAdminAccount = async (phone: string): Promise<number> => {
  const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, 'admin'),
    scopeType: 'platform',
  });

  return userId;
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

describe('admin authorization', () => {
  it('requires authentication', async () => {
    const response = await createApiClient().get('/api/admin/users').expect(401);

    expect(response.body.code).toBe('UNAUTHENTICATED');
  });

  it('forbids users without the accounts permission', async () => {
    const phone = '0914000001';
    const userId = await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .get('/api/admin/users')
      .set('Authorization', bearer(accessToken))
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });
});

describe('GET /api/admin/users', () => {
  it('returns a paginated list with role summaries', async () => {
    const adminPhone = '0914000002';
    const adminId = await createAdminAccount(adminPhone);
    const target = await createUser(sequelize, { fullName: 'Searchable Person' });
    await createRoleAssignment(sequelize, {
      userId: target,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });
    const { agent, accessToken } = await loginAs(adminPhone, PASSWORD);

    const response = await agent
      .get('/api/admin/users')
      .query({ page: 1, limit: 10 })
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(response.body.pagination).toMatchObject({ page: 1, limit: 10, total: 2 });
    expect(response.body.data).toHaveLength(2);
    const row = response.body.data.find((user: { id: number }) => user.id === target);
    expect(row).toMatchObject({ fullName: 'Searchable Person' });
    expect(row.roles).toEqual([
      expect.objectContaining({ roleName: 'tenant', scopeType: 'self' }),
    ]);
    const adminRow = response.body.data.find((user: { id: number }) => user.id === adminId);
    expect(adminRow.roles[0]).toMatchObject({ roleName: 'admin' });
  });

  it('validates pagination parameters', async () => {
    const phone = '0914000003';
    await createAdminAccount(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .get('/api/admin/users')
      .query({ page: 0 })
      .set('Authorization', bearer(accessToken))
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/admin/users/:userId', () => {
  it('returns the user detail with sessions', async () => {
    const phone = '0914000004';
    await createAdminAccount(phone);
    const target = await createUser(sequelize);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .get(`/api/admin/users/${target}`)
      .set('Authorization', bearer(accessToken))
      .expect(200);

    expect(response.body.data.user).toMatchObject({ id: target });
    expect(Array.isArray(response.body.data.sessions)).toBe(true);
  });

  it('reports an unknown user', async () => {
    const phone = '0914000005';
    await createAdminAccount(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .get('/api/admin/users/999999')
      .set('Authorization', bearer(accessToken))
      .expect(404);

    expect(response.body.code).toBe('USER_NOT_FOUND');
  });
});

describe('PATCH /api/admin/users/:userId/status', () => {
  it('locks another account', async () => {
    const phone = '0914000006';
    await createAdminAccount(phone);
    const target = await createUser(sequelize);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch(`/api/admin/users/${target}/status`)
      .set('Authorization', bearer(accessToken))
      .send({ status: 'locked' })
      .expect(200);

    expect(response.body.data.user).toMatchObject({ id: target, status: 'locked' });
  });

  it('unlocks a locked account', async () => {
    const phone = '0914000014';
    await createAdminAccount(phone);
    const target = await createUser(sequelize, { status: 'locked' });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch(`/api/admin/users/${target}/status`)
      .set('Authorization', bearer(accessToken))
      .send({ status: 'active' })
      .expect(200);

    expect(response.body.data.user).toMatchObject({ id: target, status: 'active' });
  });

  it('refuses to lock the calling admin', async () => {
    const phone = '0914000007';
    const adminId = await createAdminAccount(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch(`/api/admin/users/${adminId}/status`)
      .set('Authorization', bearer(accessToken))
      .send({ status: 'locked' })
      .expect(422);

    expect(response.body.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('validates the requested status', async () => {
    const phone = '0914000008';
    await createAdminAccount(phone);
    const target = await createUser(sequelize);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .patch(`/api/admin/users/${target}/status`)
      .set('Authorization', bearer(accessToken))
      .send({ status: 'deleted' })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});

describe('role assignment endpoints', () => {
  it('assigns, lists and revokes a role', async () => {
    const phone = '0914000009';
    await createAdminAccount(phone);
    const target = await createUser(sequelize);
    const tenantRoleId = await findRoleId(sequelize, 'tenant');
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const assigned = await agent
      .post(`/api/admin/users/${target}/roles`)
      .set('Authorization', bearer(accessToken))
      .send({ roleId: tenantRoleId })
      .expect(201);

    expect(assigned.body.data.assignment).toMatchObject({
      roleId: tenantRoleId,
      roleName: 'tenant',
      scopeType: 'self',
    });

    const detail = await agent
      .get(`/api/admin/users/${target}`)
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(detail.body.data.user.roles).toHaveLength(1);

    const revoked = await agent
      .delete(`/api/admin/users/${target}/roles/${assigned.body.data.assignment.id as number}`)
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(revoked.body.data.assignment).toMatchObject({ roleName: 'tenant' });
  });

  it('rejects a duplicate active assignment', async () => {
    const phone = '0914000010';
    await createAdminAccount(phone);
    const target = await createUser(sequelize);
    const tenantRoleId = await findRoleId(sequelize, 'tenant');
    const { agent, accessToken } = await loginAs(phone, PASSWORD);
    const body = { roleId: tenantRoleId };

    await agent
      .post(`/api/admin/users/${target}/roles`)
      .set('Authorization', bearer(accessToken))
      .send(body)
      .expect(201);

    const response = await agent
      .post(`/api/admin/users/${target}/roles`)
      .set('Authorization', bearer(accessToken))
      .send(body)
      .expect(409);

    expect(response.body.code).toBe('ROLE_ALREADY_ASSIGNED');
  });

  it('requires a house for house-scoped roles', async () => {
    const phone = '0914000011';
    await createAdminAccount(phone);
    const target = await createUser(sequelize);
    const caretakerRoleId = await findRoleId(sequelize, 'house_caretaker');
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .post(`/api/admin/users/${target}/roles`)
      .set('Authorization', bearer(accessToken))
      .send({ roleId: caretakerRoleId })
      .expect(422);

    expect(response.body.code).toBe('ROLE_HOUSE_REQUIRED');
  });

  it('reports an unknown role and an unknown assignment', async () => {
    const phone = '0914000012';
    await createAdminAccount(phone);
    const target = await createUser(sequelize);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const unknownRole = await agent
      .post(`/api/admin/users/${target}/roles`)
      .set('Authorization', bearer(accessToken))
      .send({ roleId: 999999 })
      .expect(404);
    expect(unknownRole.body.code).toBe('ROLE_NOT_FOUND');

    const unknownAssignment = await agent
      .delete(`/api/admin/users/${target}/roles/999999`)
      .set('Authorization', bearer(accessToken))
      .expect(404);
    expect(unknownAssignment.body.code).toBe('ROLE_ASSIGNMENT_NOT_FOUND');
  });
});

describe('GET /api/admin/roles', () => {
  it('lists system roles with their permissions', async () => {
    const phone = '0914000013';
    await createAdminAccount(phone);
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const response = await agent
      .get('/api/admin/roles')
      .set('Authorization', bearer(accessToken))
      .expect(200);

    const admin = response.body.data.roles.find(
      (role: { name: string }) => role.name === 'admin',
    );
    expect(admin).toMatchObject({ scopeType: 'platform', isSystem: true });
    expect(admin.permissions.length).toBeGreaterThan(0);
  });
});
