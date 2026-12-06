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
  nextSequence,
  toE164Phone,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

const vnDate = (offsetDays: number): string => {
  const ms = Date.now() + offsetDays * 86_400_000 + 7 * 3_600_000;
  return new Date(ms).toISOString().slice(0, 10);
};

const makeAccount = async (roleName: 'landlord_manager' | 'tenant') => {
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

  return { userId, phone, agent, accessToken };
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

describe('Move-out & settlement API', () => {
  it('runs the move-out request lifecycle and enforces permissions', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house, {
      maxPeople: 3,
      currentPeople: 1,
      status: 'full',
    });
    const contract = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });

    const created = await tenant.agent
      .post(`/api/contracts/${contract}/move-out-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ expectedMoveOutDate: vnDate(10), reason: 'Chuyển công tác' })
      .expect(201);

    const requestId = created.body.data.request.id as number;
    expect(created.body.data.request.status).toBe('pending');

    await landlord.agent
      .post(`/api/move-out-requests/${requestId}/approve`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(200);

    await landlord.agent
      .post(`/api/move-out-requests/${requestId}/approve`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(409);

    await tenant.agent
      .post(`/api/contracts/${contract}/settlement`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({})
      .expect(403);
  });

  it('lets the landlord create one settlement and both parties read it', async () => {
    const landlord = await makeAccount('landlord_manager');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId);
    const room = await createRoom(sequelize, house, {
      maxPeople: 3,
      currentPeople: 1,
      status: 'full',
    });
    const contract = await createContract(sequelize, {
      roomId: room,
      landlordId: landlord.userId,
      tenantId: tenant.userId,
    });

    const empty = await tenant.agent
      .get(`/api/contracts/${contract}/settlement`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(empty.body.data.settlement).toBeNull();

    const created = await landlord.agent
      .post(`/api/contracts/${contract}/settlement`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ damageDeduction: '0.00' })
      .expect(201);

    const settlementId = created.body.data.settlement.id as number;
    expect(created.body.data.settlement.status).toBe('draft');

    const read = await tenant.agent
      .get(`/api/contracts/${contract}/settlement`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);
    expect(read.body.data.settlement.id).toBe(settlementId);

    await landlord.agent
      .post(`/api/contracts/${contract}/settlement`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(409);

    const patched = await landlord.agent
      .patch(`/api/settlements/${settlementId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ otherDeduction: '100000.00' })
      .expect(200);
    expect(patched.body.data.settlement.otherDeduction).toBe('100000.00');

    await tenant.agent
      .patch(`/api/settlements/${settlementId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ otherDeduction: '0.00' })
      .expect(403);
  });
});
