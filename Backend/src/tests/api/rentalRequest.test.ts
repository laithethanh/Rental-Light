import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { hashPassword } from '../../services/password.service';
import { clearAccessCache } from '../../services/rbac.service';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  nextSequence,
  toE164Phone,
} from '../helpers/factories';
import { bearer, createApiClient, loginAs } from '../helpers/http';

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
  options: { houseId?: number } = {},
): Promise<ApiAccount> => {
  const phone = `090${String(nextSequence()).padStart(7, '0').slice(-7)}`;
  const userId = await createUser(sequelize, {
    phone: toE164Phone(phone),
    password: passwordHash,
    emailVerifiedAt: new Date(),
  });

  await createRoleAssignment(sequelize, {
    userId,
    roleId: await findRoleId(sequelize, roleName),
    scopeType: 'self',
    ...(options.houseId === undefined ? {} : { houseId: options.houseId }),
  });

  const { agent, accessToken } = await loginAs(phone, PASSWORD);

  return { userId, phone, accessToken, agent };
};

const futureAppointment = (): string =>
  new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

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

describe('Rental request API', () => {
  it('creates, lists and confirms a viewing schedule with correct permissions', async () => {
    const landlord = await makeAccount('landlord');
    const otherLandlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, {
      maxPeople: 3,
      currentPeople: 0,
      status: 'available',
    });

    const created = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({
        appointmentDate: futureAppointment(),
        quantityPeople: 2,
        note: 'Xem buổi chiều',
      })
      .expect(201);

    const requestId = created.body.data.rentalRequest.id as number;
    expect(created.body.data.rentalRequest.status).toBe('pending');
    expect(created.body.data.rentalRequest.allowDirectPayment).toBe(true);

    const duplicate = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
      .expect(409);

    expect(duplicate.body.code).toBe('RENTAL_REQUEST_DUPLICATE');

    const mine = await tenant.agent
      .get('/api/me/rental-requests')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(mine.body.data.items).toHaveLength(1);

    const forbidden = await otherLandlord.agent
      .post(`/api/rental-requests/${requestId}/confirm`)
      .set('Authorization', bearer(otherLandlord.accessToken))
      .expect(403);

    expect(forbidden.body.code).toBe('FORBIDDEN');

    const confirmed = await landlord.agent
      .post(`/api/rental-requests/${requestId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(confirmed.body.data.rentalRequest.status).toBe('confirmed');
    expect(confirmed.body.data.rentalRequest.allowDirectPayment).toBe(true);

    const houseList = await landlord.agent
      .get(`/api/houses/${house}/rental-requests`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(houseList.body.data.items).toHaveLength(1);
    expect(houseList.body.data.items[0].allowDirectPayment).toBe(true);
    expect(houseList.body.data.items[0].tenant.phone).toBe(toE164Phone(tenant.phone));

    const notifications = await tenant.agent
      .get('/api/me/notifications')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(
      notifications.body.data.items.map((item: { title: string }) => item.title),
    ).toContain('Lịch xem phòng đã được xác nhận');
  });

  it('exposes disabled direct payment on tenant rental request views', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
      allowDirectPayment: false,
    });
    const room = await createRoom(sequelize, house);

    const created = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
      .expect(201);

    expect(created.body.data.rentalRequest.allowDirectPayment).toBe(false);

    const mine = await tenant.agent
      .get('/api/me/rental-requests')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(mine.body.data.items).toHaveLength(1);
    expect(mine.body.data.items[0].allowDirectPayment).toBe(false);
  });

  it('lets the tenant cancel a request after the landlord marked it viewed', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house);
    const created = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
      .expect(201);
    const requestId = created.body.data.rentalRequest.id as number;

    await landlord.agent
      .post(`/api/rental-requests/${requestId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    await landlord.agent
      .post(`/api/rental-requests/${requestId}/mark-viewed`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);
    const cancelled = await tenant.agent
      .post(`/api/rental-requests/${requestId}/cancel`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(cancelled.body.data.rentalRequest.status).toBe('canceled');
  });

  it('rejects a viewing request that exceeds the room remaining capacity', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, {
      maxPeople: 3,
      currentPeople: 2,
      status: 'available',
    });

    const response = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 2 })
      .expect(422);

    expect(response.body.code).toBe('PEOPLE_COUNT_INVALID');
  });

  it('hides the tenant phone until the schedule is confirmed', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house);

    await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
      .expect(201);

    const houseList = await landlord.agent
      .get(`/api/houses/${house}/rental-requests`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    expect(houseList.body.data.items[0].tenant.phone).toBeNull();
  });

  it('rejects a viewing request for a room without an active paid listing', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house, { paidListing: false });

    const response = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
      .expect(409);

    expect(response.body.code).toBe('ROOM_NOT_AVAILABLE');
  });

  it('rejects a schedule with a required reason and blocks re-handling', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house);

    const created = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
      .expect(201);

    const requestId = created.body.data.rentalRequest.id as number;

    await landlord.agent
      .post(`/api/rental-requests/${requestId}/reject`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ rejectReason: '' })
      .expect(400);

    const rejected = await landlord.agent
      .post(`/api/rental-requests/${requestId}/reject`)
      .set('Authorization', bearer(landlord.accessToken))
      .send({ rejectReason: 'Phòng đã được giữ' })
      .expect(200);

    expect(rejected.body.data.rentalRequest.status).toBe('rejected');

    const again = await landlord.agent
      .post(`/api/rental-requests/${requestId}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(409);

    expect(again.body.code).toBe('RENTAL_REQUEST_INVALID_STATE');
  });

  it('registers device tokens and marks notifications as read', async () => {
    const tenant = await makeAccount('tenant');
    const token = `device-token-${nextSequence()}`;

    const registered = await tenant.agent
      .post('/api/me/device-tokens')
      .set('Authorization', bearer(tenant.accessToken))
      .send({ token, platform: 'android' })
      .expect(201);

    expect(registered.body.data.deviceToken.token).toBe(token);

    await tenant.agent
      .post('/api/me/device-tokens')
      .set('Authorization', bearer(tenant.accessToken))
      .send({ token, platform: 'ios' })
      .expect(201);

    const other = await makeAccount('tenant');
    const duplicate = await other.agent
      .post('/api/me/device-tokens')
      .set('Authorization', bearer(other.accessToken))
      .send({ token, platform: 'web' })
      .expect(409);

    expect(duplicate.body.code).toBe('DEVICE_TOKEN_DUPLICATE');

    const unread = await tenant.agent
      .get('/api/me/notifications/unread-count')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(unread.body.data.unreadCount).toBe(0);

    await tenant.agent
      .delete(`/api/me/device-tokens/${encodeURIComponent(token)}`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(204);
  });

  it('marks notifications read one by one and in bulk, with list filters', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const firstRoom = await createRoom(sequelize, house);
    const secondRoom = await createRoom(sequelize, house);

    const createAndConfirm = async (roomId: number): Promise<void> => {
      const created = await tenant.agent
        .post(`/api/rooms/${roomId}/rental-requests`)
        .set('Authorization', bearer(tenant.accessToken))
        .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
        .expect(201);

      await landlord.agent
        .post(`/api/rental-requests/${created.body.data.rentalRequest.id}/confirm`)
        .set('Authorization', bearer(landlord.accessToken))
        .expect(200);
    };

    await createAndConfirm(firstRoom);
    await createAndConfirm(secondRoom);

    const unreadList = await tenant.agent
      .get('/api/me/notifications?isRead=false')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(unreadList.body.data.items).toHaveLength(2);

    const firstId = unreadList.body.data.items[0].id as number;

    const marked = await tenant.agent
      .post(`/api/me/notifications/${firstId}/read`)
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(marked.body.data.isRead).toBe(true);

    const afterOne = await tenant.agent
      .get('/api/me/notifications/unread-count')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(afterOne.body.data.unreadCount).toBe(1);

    const readList = await tenant.agent
      .get('/api/me/notifications?isRead=true')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(readList.body.data.items).toHaveLength(1);

    const markedAll = await tenant.agent
      .post('/api/me/notifications/read-all')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(markedAll.body.data.updated).toBe(1);

    const afterAll = await tenant.agent
      .get('/api/me/notifications/unread-count')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    expect(afterAll.body.data.unreadCount).toBe(0);
  });

  it('returns 404 when marking a notification the user does not own', async () => {
    const landlord = await makeAccount('landlord');
    const tenant = await makeAccount('tenant');
    const other = await makeAccount('tenant');
    const house = await createHouse(sequelize, landlord.userId, {
      listingStatus: 'published',
    });
    const room = await createRoom(sequelize, house);

    const created = await tenant.agent
      .post(`/api/rooms/${room}/rental-requests`)
      .set('Authorization', bearer(tenant.accessToken))
      .send({ appointmentDate: futureAppointment(), quantityPeople: 1 })
      .expect(201);

    await landlord.agent
      .post(`/api/rental-requests/${created.body.data.rentalRequest.id}/confirm`)
      .set('Authorization', bearer(landlord.accessToken))
      .expect(200);

    const notifications = await tenant.agent
      .get('/api/me/notifications')
      .set('Authorization', bearer(tenant.accessToken))
      .expect(200);

    const notificationId = notifications.body.data.items[0].id as number;

    const denied = await other.agent
      .post(`/api/me/notifications/${notificationId}/read`)
      .set('Authorization', bearer(other.accessToken))
      .expect(404);

    expect(denied.body.code).toBe('NOTIFICATION_NOT_FOUND');
  });

  it('requires authentication', async () => {
    await createApiClient().get('/api/me/notifications').expect(401);
    await createApiClient().get('/api/me/rental-requests').expect(401);
  });
});
