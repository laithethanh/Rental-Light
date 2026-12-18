import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { clearAccessCache } from '../../services/rbac.service';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  insertRow,
  toE164Phone,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

const createAdminAccount = async (phone: string): Promise<number> => {
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });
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

describe('admin support and system routes', () => {
  it('requires authentication and the matching permissions', async () => {
    const client = createApiClient();
    await client.get('/api/admin/reports').expect(401);
    await client.get('/api/admin/reviews').expect(401);
    await client.get('/api/admin/activity-logs').expect(401);
    await client.get('/api/admin/system-report').expect(401);

    const phone = '0914500001';
    const userId = await createUser(sequelize, {
      phone: toE164Phone(phone),
      password: passwordHash,
    });
    await createRoleAssignment(sequelize, {
      userId,
      roleId: await findRoleId(sequelize, 'tenant'),
      scopeType: 'self',
    });
    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    for (const path of [
      '/api/admin/reports',
      '/api/admin/reviews',
      '/api/admin/activity-logs',
      '/api/admin/system-report',
    ]) {
      const response = await agent
        .get(path)
        .set('Authorization', bearer(accessToken))
        .expect(403);
      expect(response.body.code).toBe('FORBIDDEN');
    }
  });

  it('exposes paginated admin moderation, audit and report endpoints', async () => {
    const phone = '0914500002';
    const adminId = await createAdminAccount(phone);
    const reporterId = await createUser(sequelize);
    await insertRow(sequelize, 'reports', {
      reporterId,
      targetType: 'room',
      targetId: 1,
      reason: 'spam',
      status: 'open',
    });
    await insertRow(sequelize, 'reviews', {
      houseId: 1,
      userId: reporterId,
      contractId: 1,
      rating: 5,
      status: 'visible',
    }).catch(() => undefined);

    const { agent, accessToken } = await loginAs(phone, PASSWORD);

    const reports = await agent
      .get('/api/admin/reports')
      .query({ status: 'open' })
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(reports.body.pagination).toMatchObject({ total: 1 });
    expect(reports.body.data[0]).toMatchObject({ status: 'open', reporterId });

    const logs = await agent
      .get('/api/admin/activity-logs')
      .query({ userId: adminId })
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(Array.isArray(logs.body.data)).toBe(true);

    const system = await agent
      .get('/api/admin/system-report')
      .set('Authorization', bearer(accessToken))
      .expect(200);
    expect(system.body.data.report.overview.users.total).toBe(2);
    expect(typeof system.body.data.report.overview.bills.outstandingAmount).toBe('string');

    await agent
      .get('/api/admin/reports')
      .query({ page: 0 })
      .set('Authorization', bearer(accessToken))
      .expect(400);
  });
});
