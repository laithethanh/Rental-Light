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
  createRentalRequest,
  createUser,
  findRoleId,
  insertRow,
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
  roleName: 'landlord' | 'tenant',
): Promise<ApiAccount> => {
  const phone = `092${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
    emailVerifiedAt: new Date(),
  });

  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: 'self',
  });

  const { agent, accessToken } = await loginAs(phone, PASSWORD);

  return { userId, phone, accessToken, agent };
};

interface OccupantFixture {
  landlord: ApiAccount;
  primaryTenant: ApiAccount;
  applicant: ApiAccount;
  houseId: number;
  roomId: number;
  contractId: number;
}

const makeFixture = async (
  options: {
    maxPeople?: number;
    currentPeople?: number;
    roomStatus?: 'available' | 'reserved' | 'partially_rented' | 'full' | 'maintenance';
    withActiveContract?: boolean;
  } = {},
): Promise<OccupantFixture> => {
  const landlord = await makeAccount('landlord');
  const primaryTenant = await makeAccount('tenant');
  const applicant = await makeAccount('tenant');
  const houseId = await createHouse(sequelize, landlord.userId, {
    listingStatus: 'published',
  });
  const roomId = await createRoom(sequelize, houseId, {
    maxPeople: options.maxPeople ?? 2,
    currentPeople: options.currentPeople ?? 1,
    status: options.roomStatus ?? 'partially_rented',
  });

  const contractId = await createContract(
    sequelize,
    {
      roomId,
      landlordId: landlord.userId,
      tenantId: primaryTenant.userId,
    },
    { status: options.withActiveContract === false ? 'draft' : 'active' },
  );

  await insertRow(sequelize, 'contract_occupants', {
    contractId,
    userId: primaryTenant.userId,
    fullName: 'Primary Tenant',
    phone: primaryTenant.phone,
    isRepresentative: true,
    moveInDate: '2026-01-01',
    moveOutDate: null,
  });

  return {
    landlord,
    primaryTenant,
    applicant,
    houseId,
    roomId,
    contractId,
  };
};

const createViewedRequestThroughApi = async (
  fixture: OccupantFixture,
): Promise<number> => {
  const created = await fixture.applicant.agent
    .post(`/api/rooms/${fixture.roomId}/rental-requests`)
    .set('Authorization', bearer(fixture.applicant.accessToken))
    .send({
      appointmentDate: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
      quantityPeople: 1,
    })
    .expect(201);

  const requestId = created.body.data.rentalRequest.id as number;

  await fixture.landlord.agent
    .post(`/api/rental-requests/${requestId}/confirm`)
    .set('Authorization', bearer(fixture.landlord.accessToken))
    .expect(200);

  await fixture.landlord.agent
    .post(`/api/rental-requests/${requestId}/mark-viewed`)
    .set('Authorization', bearer(fixture.landlord.accessToken))
    .expect(200);

  return requestId;
};

const occupantRows = async (contractId: number) =>
  sequelize.query<{
    id: number;
    userId: number;
    fullName: string;
    phone: string | null;
    moveInDate: string | null;
    moveOutDate: string | null;
  }>(
    `SELECT id, userId, fullName, phone, moveInDate, moveOutDate
       FROM contract_occupants
      WHERE contractId = ?
      ORDER BY id ASC`,
    { replacements: [contractId], type: QueryTypes.SELECT },
  );

const roomRow = async (roomId: number) => {
  const rows = await sequelize.query<{ currentPeople: number; status: string }>(
    'SELECT currentPeople, status FROM rooms WHERE id = ?',
    { replacements: [roomId], type: QueryTypes.SELECT },
  );

  return rows[0] as { currentPeople: number; status: string };
};

const rentalRequestRow = async (requestId: number) => {
  const rows = await sequelize.query<{ status: string; handledBy: number | null }>(
    'SELECT status, handledBy FROM rental_requests WHERE id = ?',
    { replacements: [requestId], type: QueryTypes.SELECT },
  );

  return rows[0] as { status: string; handledBy: number | null };
};

const notificationCount = async (
  userId: number,
  requestId: number,
): Promise<number> => {
  const rows = await sequelize.query<{ total: number | string }>(
    `SELECT COUNT(*) AS total
       FROM notifications
      WHERE userId = ?
        AND relatedType = 'rental_request'
        AND relatedId = ?
        AND title = ?`,
    {
      replacements: [userId, requestId, 'Yêu cầu xem phòng đã được chấp nhận'],
      type: QueryTypes.SELECT,
    },
  );

  return Number((rows[0] as { total: number | string }).total);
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

describe('Rental request accept occupant API', () => {
  it('adds the requester as an occupant, completes the request and is idempotent on replay', async () => {
    const fixture = await makeFixture();
    const requestId = await createViewedRequestThroughApi(fixture);

    const accepted = await fixture.landlord.agent
      .post(`/api/rental-requests/${requestId}/accept-occupant`)
      .set('Authorization', bearer(fixture.landlord.accessToken))
      .expect(200);

    expect(accepted.body.data.contractId).toBe(fixture.contractId);
    expect(accepted.body.data.rentalRequest).toEqual({
      id: requestId,
      status: 'completed',
    });
    expect(accepted.body.data.occupant).toMatchObject({
      userId: fixture.applicant.userId,
      phone: toE164Phone(fixture.applicant.phone),
      moveOutDate: null,
    });
    expect(accepted.body.data.occupant.fullName).toMatch(/^Test User \d+$/);

    const requestAfter = await rentalRequestRow(requestId);
    expect(requestAfter.status).toBe('completed');
    expect(requestAfter.handledBy).toBe(fixture.landlord.userId);

    const occupantsAfter = await occupantRows(fixture.contractId);
    expect(occupantsAfter).toHaveLength(2);
    const added = occupantsAfter.find(
      (occupant) => occupant.userId === fixture.applicant.userId,
    );
    expect(added).toBeDefined();
    expect(added?.moveOutDate).toBeNull();
    expect(String(added?.moveInDate)).toContain('2026-01-01');

    expect(await roomRow(fixture.roomId)).toEqual({
      currentPeople: 2,
      status: 'full',
    });
    expect(await notificationCount(fixture.applicant.userId, requestId)).toBe(1);

    const replay = await fixture.landlord.agent
      .post(`/api/rental-requests/${requestId}/accept-occupant`)
      .set('Authorization', bearer(fixture.landlord.accessToken))
      .expect(200);

    expect(replay.body.data.occupant.id).toBe(accepted.body.data.occupant.id);
    expect(await occupantRows(fixture.contractId)).toHaveLength(2);
    expect(await notificationCount(fixture.applicant.userId, requestId)).toBe(1);
  });

  it('rejects a landlord who does not own the house', async () => {
    const fixture = await makeFixture();
    const otherLandlord = await makeAccount('landlord');
    const requestId = await createRentalRequest(
      sequelize,
      { userId: fixture.applicant.userId, roomId: fixture.roomId },
      { status: 'viewed' },
    );

    const response = await otherLandlord.agent
      .post(`/api/rental-requests/${requestId}/accept-occupant`)
      .set('Authorization', bearer(otherLandlord.accessToken))
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
    expect(await occupantRows(fixture.contractId)).toHaveLength(1);
    expect((await rentalRequestRow(requestId)).status).toBe('viewed');
  });

  it('requires the request to be viewed', async () => {
    const fixture = await makeFixture();
    const requestId = await createRentalRequest(
      sequelize,
      { userId: fixture.applicant.userId, roomId: fixture.roomId },
      { status: 'confirmed' },
    );

    const response = await fixture.landlord.agent
      .post(`/api/rental-requests/${requestId}/accept-occupant`)
      .set('Authorization', bearer(fixture.landlord.accessToken))
      .expect(409);

    expect(response.body.code).toBe('RENTAL_REQUEST_INVALID_STATE');
    expect(await occupantRows(fixture.contractId)).toHaveLength(1);
    expect((await rentalRequestRow(requestId)).status).toBe('confirmed');
  });

  it('rejects when the room has no active contract', async () => {
    const fixture = await makeFixture({ withActiveContract: false });
    const requestId = await createRentalRequest(
      sequelize,
      { userId: fixture.applicant.userId, roomId: fixture.roomId },
      { status: 'viewed' },
    );

    const response = await fixture.landlord.agent
      .post(`/api/rental-requests/${requestId}/accept-occupant`)
      .set('Authorization', bearer(fixture.landlord.accessToken))
      .expect(404);

    expect(response.body.code).toBe('CONTRACT_NOT_FOUND');
    expect((await rentalRequestRow(requestId)).status).toBe('viewed');
    expect(await occupantRows(fixture.contractId)).toHaveLength(1);
  });

  it('rejects and rolls back when the room is already at maxPeople', async () => {
    const fixture = await makeFixture({
      maxPeople: 1,
      currentPeople: 1,
      roomStatus: 'full',
    });
    const requestId = await createRentalRequest(
      sequelize,
      { userId: fixture.applicant.userId, roomId: fixture.roomId },
      { status: 'viewed' },
    );

    const response = await fixture.landlord.agent
      .post(`/api/rental-requests/${requestId}/accept-occupant`)
      .set('Authorization', bearer(fixture.landlord.accessToken))
      .expect(422);

    expect(response.body.code).toBe('OCCUPANT_LIMIT_EXCEEDED');
    expect((await rentalRequestRow(requestId)).status).toBe('viewed');
    expect(await occupantRows(fixture.contractId)).toHaveLength(1);
    expect(await roomRow(fixture.roomId)).toEqual({
      currentPeople: 1,
      status: 'full',
    });
  });
});
