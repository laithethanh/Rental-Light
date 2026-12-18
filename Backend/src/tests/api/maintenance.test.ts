import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createContract,
  createHouse,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  insertRow,
  nextSequence,
  toE164Phone,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

type RoleName = 'landlord' | 'tenant';

interface ApiAccount {
  userId: number;
  phone: string;
  accessToken: string;
  agent: Awaited<ReturnType<typeof loginAs>>['agent'];
}

const makeAccount = async (
  roleName: RoleName,
): Promise<ApiAccount> => {
  const phone = `090${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
  });

  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: 'self',
  });

  const { agent, accessToken } = await loginAs(phone, PASSWORD);

  return { userId, phone, accessToken, agent };
};

const createTenantRequest = async (
  account: ApiAccount,
  contractId: number,
  overrides: { title?: string; priority?: 'low' | 'medium' | 'high' | 'urgent' } = {},
): Promise<number> => {
  const response = await account.agent
    .post('/api/maintenance-requests')
    .set('Authorization', bearer(account.accessToken))
    .send({
      contractId,
      title: overrides.title ?? 'Vòi nước nhà tắm bị rò rỉ',
      priority: overrides.priority ?? 'medium',
    })
    .expect(201);

  return response.body.data.maintenanceRequest.id as number;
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

describe('Maintenance request API', () => {
  it('forbids a user who is not the contract tenant from creating a request', async () => {
    const landlord = await makeAccount('landlord');
    const tenantA = await makeAccount('tenant');
    const tenantB = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house);
    const contractId = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenantA.userId,
    });

    const response = await tenantB.agent
      .post('/api/maintenance-requests')
      .set('Authorization', bearer(tenantB.accessToken))
      .send({ contractId, title: 'Cố tình gửi hộ người khác' })
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('rejects assigning the request to a user with no permission in the house', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const outsider = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house);
    const contractId = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });
    const requestId = await createTenantRequest(tenant, contractId);

    const response = await landlord.agent
      .post(`/api/maintenance-requests/${requestId}/assign`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ assignedTo: outsider.userId })
      .expect(422);

    expect(response.body.code).toBe('MAINTENANCE_ASSIGNEE_INVALID');
  });

  it('charges the tenant once and never duplicates the adhoc bill on retry', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house);
    const contractId = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });
    const caretaker = landlord;
    const requestId = await createTenantRequest(tenant, contractId);

    await landlord.agent
      .post(`/api/maintenance-requests/${requestId}/assign`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ assignedTo: caretaker.userId })
      .expect(200);

    await landlord.agent
      .post(`/api/maintenance-requests/${requestId}/status`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ status: 'processing' })
      .expect(200);

    const tooEarly = await landlord.agent
      .post(`/api/maintenance-requests/${requestId}/charge-tenant`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ amount: '500000.00' })
      .expect(409);

    expect(tooEarly.body.code).toBe('MAINTENANCE_INVALID_STATE');

    const fixed = await landlord.agent
      .post(`/api/maintenance-requests/${requestId}/status`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({
        status: 'fixed',
        actualCost: '500000.00',
        costBearer: 'tenant',
      })
      .expect(200);

    expect(fixed.body.data.maintenanceRequest.status).toBe('fixed');

    const charged = await landlord.agent
      .post(`/api/maintenance-requests/${requestId}/charge-tenant`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ amount: '500000.00' })
      .expect(201);

    expect(charged.body.data.created).toBe(true);
    expect(charged.body.data.bill.totalAmount).toBe('500000.00');

    const retried = await landlord.agent
      .post(`/api/maintenance-requests/${requestId}/charge-tenant`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ amount: '500000.00' })
      .expect(200);

    expect(retried.body.data.created).toBe(false);
    expect(retried.body.data.bill.id).toBe(charged.body.data.bill.id);

    const bills = await sequelize.query<{ total: number }>(
      `SELECT COUNT(*) AS total
         FROM bills
        WHERE contractId = ? AND billType = 'adhoc'`,
      { replacements: [contractId], type: QueryTypes.SELECT },
    );

    expect(Number(bills[0]?.total)).toBe(1);
  });

  it('lets an active occupant create and cancel a maintenance request', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const occupant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house);
    const contractId = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });

    await insertRow(sequelize, 'contract_occupants', {
      contractId,
      userId: occupant.userId,
      fullName: 'Nguoi o cung',
      isRepresentative: false,
      moveOutDate: null,
    });

    const requestId = await createTenantRequest(occupant, contractId);

    const cancelled = await occupant.agent
      .post(`/api/maintenance-requests/${requestId}/cancel`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(cancelled.body.data.maintenanceRequest.status).toBe('canceled');
  });

  it('lets an active occupant create, list and cancel their own request', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const occupant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house);
    const contractId = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });

    await insertRow(sequelize, 'contract_occupants', {
      contractId,
      userId: occupant.userId,
      fullName: 'Nguoi o cung',
      isRepresentative: false,
      moveOutDate: null,
    });

    const requestId = await createTenantRequest(occupant, contractId);
    const mine = await occupant.agent
      .get('/api/me/maintenance-requests')
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(mine.body.data.map((item: { id: number }) => item.id)).toContain(requestId);

    await occupant.agent
      .post(`/api/maintenance-requests/${requestId}/cancel`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);
  });

  it('hides another tenant’s maintenance request', async () => {
    const landlord = await makeAccount('landlord');
    const tenantA = await makeAccount('tenant');
    const tenantB = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house);
    const contractId = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenantA.userId,
    });
    const requestId = await createTenantRequest(tenantA, contractId);

    const own = await tenantA.agent
      .get(`/api/maintenance-requests/${requestId}`)
      .set('Authorization', bearer(tenantA.accessToken))
      .expect(200);

    expect(own.body.data.maintenanceRequest.id).toBe(requestId);

    const forbidden = await tenantB.agent
      .get(`/api/maintenance-requests/${requestId}`)
      .set('Authorization', bearer(tenantB.accessToken))
      .expect(403);

    expect(forbidden.body.code).toBe('FORBIDDEN');
  });

  it('lets contract occupants see and cancel a request created by the tenant', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const occupant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house);
    const contractId = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });

    await insertRow(sequelize, 'contract_occupants', {
      contractId,
      userId: occupant.userId,
      fullName: 'Nguoi o cung',
      isRepresentative: false,
      moveOutDate: null,
    });

    const requestId = await createTenantRequest(tenant, contractId);

    const mine = await occupant.agent
      .get('/api/me/maintenance-requests')
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(mine.body.data.map((item: { id: number }) => item.id)).toContain(requestId);

    const detail = await occupant.agent
      .get(`/api/maintenance-requests/${requestId}`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(detail.body.data.maintenanceRequest.id).toBe(requestId);

    const cancelled = await occupant.agent
      .post(`/api/maintenance-requests/${requestId}/cancel`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(cancelled.body.data.maintenanceRequest.status).toBe('canceled');
  });
});
