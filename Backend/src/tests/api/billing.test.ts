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
  createRoomService,
  createService,
  createUser,
  findRoleId,
  nextSequence,
  toE164Phone,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';
let passwordHash: string;

interface ApiAccount {
  userId: number;
  phone: string;
  accessToken: string;
  agent: Awaited<ReturnType<typeof loginAs>>['agent'];
}

const makeAccount = async (
  roleName: 'landlord_manager' | 'tenant',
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

interface BillingFixture {
  landlord: ApiAccount;
  tenant: ApiAccount;
  house: number;
  room: number;
  contract: number;
  service: number;
}

const setupFixture = async (): Promise<BillingFixture> => {
  const landlord = await makeAccount('landlord_manager');
  const tenant = await makeAccount('tenant');
  const house = await createHouse(sequelize, landlord.userId, {
    listingStatus: 'published',
  });
  const room = await createRoom(sequelize, house, { status: 'full' });
  const contract = await createContract(
    sequelize,
    { roomId: room, landlordId: landlord.userId, tenantId: tenant.userId },
    { startDate: '2026-01-01', endDate: '2026-12-31', paymentDueDay: 5 },
  );
  const service = await createService(sequelize, house, {
    name: 'Điện',
    calcType: 'meter',
    price: '3500.00',
  });
  await createRoomService(sequelize, {
    roomId: room,
    serviceId: service,
    houseId: house,
  });

  return { landlord, tenant, house, room, contract, service };
};

describe('Billing API', () => {
  it('records meter readings, generates a bill, hides the draft, and shows it to the tenant after issuing', async () => {
    const { landlord, tenant, house, room, service } = await setupFixture();

    await landlord.agent
      .put(`/api/rooms/${room}/meter-readings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({
        month: 1,
        year: 2026,
        readings: [
          {
            serviceId: service,
            oldValue: '100.00',
            newValue: '150.00',
          },
        ],
      })
      .expect(200);

    const readings = await landlord.agent
      .get(`/api/houses/${house}/meter-readings?month=1&year=2026`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(readings.body.data.readings).toHaveLength(1);
    expect(readings.body.data.readings[0].usageValue).toBe('50.00');

    const generated = await landlord.agent
      .post(`/api/houses/${house}/bills/generate`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ month: 1, year: 2026 })
      .expect(201);

    expect(generated.body.data.created).toHaveLength(1);
    expect(generated.body.data.created[0].totalAmount).toBe('3175000.00');

    const billId = generated.body.data.created[0].billId as number;

    const list = await landlord.agent
      .get(`/api/houses/${house}/bills?month=1&year=2026`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(billId);

    const hiddenDetail = await tenant.agent
      .get(`/api/bills/${billId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(404);

    expect(hiddenDetail.body.code).toBe('BILL_NOT_FOUND');

    const hiddenMine = await tenant.agent
      .get('/api/me/bills')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(hiddenMine.body.data).toHaveLength(0);

    await landlord.agent
      .post(`/api/bills/${billId}/issue`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(200);

    const detail = await tenant.agent
      .get(`/api/bills/${billId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(detail.body.data.bill.id).toBe(billId);
    expect(detail.body.data.usage).toHaveLength(1);

    const mine = await tenant.agent
      .get('/api/me/bills')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].id).toBe(billId);
  });

  it('forbids tenants from managing bills and rejects edits after issuing', async () => {
    const { landlord, tenant, house, room, service } = await setupFixture();

    await tenant.agent
      .post(`/api/houses/${house}/bills/generate`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ month: 1, year: 2026 })
      .expect(403);

    await landlord.agent
      .put(`/api/rooms/${room}/meter-readings`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({
        month: 1,
        year: 2026,
        readings: [{ serviceId: service, oldValue: '100.00', newValue: '150.00' }],
      })
      .expect(200);

    const generated = await landlord.agent
      .post(`/api/houses/${house}/bills/generate`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ month: 1, year: 2026 })
      .expect(201);
    const billId = generated.body.data.created[0].billId as number;

    const patched = await landlord.agent
      .patch(`/api/bills/${billId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ otherAmount: '50000.00' })
      .expect(200);

    expect(patched.body.data.bill.otherAmount).toBe('50000.00');
    expect(patched.body.data.bill.totalAmount).toBe('3225000.00');

    await landlord.agent
      .post(`/api/bills/${billId}/issue`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(200);

    const rejected = await landlord.agent
      .patch(`/api/bills/${billId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ otherAmount: '1000.00' })
      .expect(409);

    expect(rejected.body.code).toBe('BILL_NOT_EDITABLE');
  });
});
