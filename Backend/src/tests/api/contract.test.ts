import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createContractSettlement,
  createHouse,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  nextSequence,
  toE164Phone,
  updateRow,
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
  roleName: 'landlord' | 'tenant',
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

const contractBody = (tenantPhone: string, overrides: Record<string, unknown> = {}) => ({
  tenantPhone,
  startDate: '2026-01-01',
  endDate: '2027-01-01',
  ...overrides,
});

describe('Contract API', () => {
  it('lets the landlord create a contract and the tenant read it', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, {
      maxPeople: 3,
      status: 'available',
    });

    const invalid = await landlord.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(landlord.accessToken))
      .send(contractBody(tenant.phone, { roomId: room, paymentDueDay: 29 }))
      .expect(400);

    expect(invalid.body.code).toBe('VALIDATION_ERROR');

    const created = await landlord.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(landlord.accessToken))
      .send(contractBody(tenant.phone, { roomId: room }))
      .expect(201);

    const contractId = created.body.data.contract.id as number;

    expect(created.body.data.contract.status).toBe('draft');
    expect(created.body.data.contract.landlord.id).toBe(landlord.userId);

    const detail = await tenant.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(detail.body.data.contract.id).toBe(contractId);

    const mine = await tenant.agent
      .get('/api/contracts')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].id).toBe(contractId);

    const houseList = await landlord.agent
      .get(`/api/contracts?houseId=${house}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(houseList.body.data).toHaveLength(1);
  });

  it('forbids tenants from creating contracts and hides other tenants contracts', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const otherTenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, {
      maxPeople: 3,
      status: 'available',
    });

    const created = await landlord.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(landlord.accessToken))
      .send(contractBody(tenant.phone, { roomId: room }))
      .expect(201);

    const contractId = created.body.data.contract.id as number;

    await tenant.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(tenant.accessToken))
      .send(contractBody(tenant.phone, { roomId: room }))
      .expect(403);

    await otherTenant.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(otherTenant.accessToken))
      .expect(403);

    const otherList = await otherTenant.agent
      .get('/api/contracts')
      .set('Authorization', bearer(otherTenant.accessToken))
      .expect(200);

    expect(otherList.body.data).toHaveLength(0);
  });

  it('allows a linked occupant, but not an unrelated user, to read the contract', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const occupant = await makeAccount('tenant');
    const stranger = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, {
      maxPeople: 4,
      status: 'available',
    });

    const created = await landlord.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(landlord.accessToken))
      .send(
        contractBody(tenant.phone, {
          roomId: room,
          occupants: [
            {
              userId: occupant.userId,
              fullName: 'Linked Occupant',
            },
          ],
        }),
      )
      .expect(201);

    const contractId = created.body.data.contract.id as number;

    await occupant.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    await stranger.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(stranger.accessToken))
      .expect(403);

    await sequelize.query(
      `UPDATE contract_occupants SET moveOutDate = '2026-06-01'
       WHERE contractId = :contractId AND userId = :userId`,
      { replacements: { contractId, userId: occupant.userId } },
    );

    await occupant.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(403);

    const afterMoveOut = await occupant.agent
      .get('/api/contracts')
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(afterMoveOut.body.data).toHaveLength(0);
  });

  it('masks other occupants sensitive fields for a tenant viewer', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const occupant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, {
      maxPeople: 4,
      status: 'available',
    });

    const created = await landlord.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(landlord.accessToken))
      .send(
        contractBody(tenant.phone, {
          roomId: room,
          occupants: [
            {
              userId: occupant.userId,
              fullName: 'Linked Occupant',
              phone: occupant.phone,
              idCardNumber: '012345678901',
              dateOfBirth: '1995-05-05',
              hometown: 'Hà Nội',
            },
          ],
        }),
      )
      .expect(201);

    const contractId = created.body.data.contract.id as number;

    const tenantDetail = await tenant.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const tenantOccupants = tenantDetail.body.data.contract.occupants as Array<{
      userId: number | null;
      phone: string | null;
      idCardNumber: string | null;
      hometown: string | null;
    }>;
    const masked = tenantOccupants.find(
      (entry) => entry.userId === occupant.userId,
    );
    const self = tenantOccupants.find((entry) => entry.userId === tenant.userId);

    expect(masked?.phone).toBeNull();
    expect(masked?.idCardNumber).toBeNull();
    expect(masked?.hometown).toBeNull();
    expect(self?.phone).toBe(toE164Phone(tenant.phone));

    const occupantList = await tenant.agent
      .get(`/api/contracts/${contractId}/occupants`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const listed = (
      occupantList.body.data.occupants as Array<{
        userId: number | null;
        phone: string | null;
      }>
    ).find((entry) => entry.userId === occupant.userId);

    expect(listed?.phone).toBeNull();

    const ownerDetail = await landlord.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    const ownerView = (
      ownerDetail.body.data.contract.occupants as Array<{
        userId: number | null;
        phone: string | null;
        idCardNumber: string | null;
      }>
    ).find((entry) => entry.userId === occupant.userId);

    expect(ownerView?.phone).toBe(occupant.phone);
    expect(ownerView?.idCardNumber).toBe('012345678901');

    const occupantDetail = await occupant.agent
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', bearer(occupant.accessToken))
      .expect(200);

    expect(occupantDetail.body.data.contract.tenant.phone).toBeNull();

    const occSelf = (
      occupantDetail.body.data.contract.occupants as Array<{
        userId: number | null;
        phone: string | null;
      }>
    ).find((entry) => entry.userId === occupant.userId);

    expect(occSelf?.phone).toBe(occupant.phone);
  });

  it('finishes, terminates and liquidates contracts through the API', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, {
      maxPeople: 3,
      status: 'available',
    });

    const created = await landlord.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(landlord.accessToken))
      .send(contractBody(tenant.phone, { roomId: room }))
      .expect(201);

    const finishId = created.body.data.contract.id as number;

    await sequelize.query(
      "UPDATE contracts SET status = 'active' WHERE id = :contractId",
      { replacements: { contractId: finishId } },
    );

    await tenant.agent
      .post(`/api/contracts/${finishId}/finish`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({})
      .expect(403);

    const missingSettlement = await landlord.agent
      .post(`/api/contracts/${finishId}/finish`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(409);

    expect(missingSettlement.body.code).toBe('CONTRACT_SETTLEMENT_REQUIRED');

    await createContractSettlement(sequelize, finishId, {
      status: 'confirmed',
    });

    const finished = await landlord.agent
      .post(`/api/contracts/${finishId}/finish`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(200);

    expect(finished.body.data.contract.status).toBe('finished');

    await landlord.agent
      .post(`/api/contracts/${finishId}/finish`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({})
      .expect(409);

    const room2 = await createRoom(sequelize, house, {
      maxPeople: 3,
      status: 'available',
    });
    const created2 = await landlord.agent
      .post(`/api/houses/${house}/contracts`)
      .set('Authorization', bearer(landlord.accessToken))
      .send(contractBody(tenant.phone, { roomId: room2 }))
      .expect(201);

    const lifecycleId = created2.body.data.contract.id as number;

    await sequelize.query(
      "UPDATE contracts SET status = 'active' WHERE id = :contractId",
      { replacements: { contractId: lifecycleId } },
    );

    await landlord.agent
      .post(`/api/contracts/${lifecycleId}/terminate`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ terminationReason: 'Người thuê chuyển đi' })
      .expect(409);

    const lifecycleSettlementId = await createContractSettlement(
      sequelize,
      lifecycleId,
      { status: 'confirmed' },
    );

    const terminated = await landlord.agent
      .post(`/api/contracts/${lifecycleId}/terminate`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ terminationReason: 'Người thuê chuyển đi' })
      .expect(200);

    expect(terminated.body.data.contract.status).toBe('terminated');

    await landlord.agent
      .post(`/api/contracts/${lifecycleId}/liquidate`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ note: 'Đã quyết toán' })
      .expect(422);

    await updateRow(sequelize, 'contract_settlements', lifecycleSettlementId, {
      status: 'completed',
    });

    const liquidated = await landlord.agent
      .post(`/api/contracts/${lifecycleId}/liquidate`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ note: 'Đã quyết toán' })
      .expect(200);

    expect(liquidated.body.data.contract.status).toBe('liquidated');
  });
});
