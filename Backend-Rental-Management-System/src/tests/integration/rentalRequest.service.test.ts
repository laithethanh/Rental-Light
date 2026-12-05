import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import {
  cancelRentalRequest,
  completeRentalRequestFromBooking,
  confirmRentalRequest,
  createRentalRequest,
  expireStaleRentalRequests,
  rejectRentalRequest,
} from '../../services/rentalRequest.service';
import { notify } from '../../services/notification.service';
import { withTransactionRetry } from '../../utils/transaction';
import { resetDatabase } from '../helpers/database';
import {
  createHouse,
  createRentalRequest as createRentalRequestRow,
  createRoleAssignment,
  createRoom,
  createUser,
  findRoleId,
  updateRow,
} from '../helpers/factories';

interface NotificationRow {
  userId: number;
  type: string;
  title: string;
  relatedType: string | null;
  relatedId: number | null;
}

const notificationsFor = async (
  userId: number,
  relatedId: number,
): Promise<NotificationRow[]> =>
  sequelize.query<NotificationRow>(
    `SELECT userId, type, title, relatedType, relatedId
       FROM notifications
      WHERE userId = :userId AND relatedId = :relatedId
      ORDER BY id ASC`,
    { replacements: { userId, relatedId }, type: QueryTypes.SELECT },
  );

const futureAppointment = (): Date => new Date(Date.now() + 3 * 60 * 60 * 1000);

const setup = async () => {
  const landlord = await createUser(sequelize);
  const tenant = await createUser(sequelize);
  const house = await createHouse(sequelize, landlord, { listingStatus: 'published' });
  const room = await createRoom(sequelize, house, {
    maxPeople: 3,
    currentPeople: 0,
    status: 'available',
  });

  return { landlord, tenant, house, room };
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('rentalRequest.service', () => {
  it('creates a pending request and notifies the landlord', async () => {
    const { landlord, tenant, room } = await setup();

    const result = await createRentalRequest(tenant, {
      roomId: room,
      appointmentDate: futureAppointment(),
      quantityPeople: 2,
      note: 'Muốn xem buổi chiều',
    });

    expect(result.status).toBe('pending');
    expect(result.quantityPeople).toBe(2);

    const notifications = await notificationsFor(landlord, result.id);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.type).toBe('request');
    expect(notifications[0]?.relatedType).toBe('rental_request');
  });

  it('notifies active house staff as well as the owner', async () => {
    const { landlord, tenant, house, room } = await setup();
    const staff = await createUser(sequelize);
    await createRoleAssignment(sequelize, {
      userId: staff,
      roleId: await findRoleId(sequelize, 'house_manager'),
      scopeType: 'house',
      houseId: house,
    });

    const result = await createRentalRequest(tenant, {
      roomId: room,
      appointmentDate: futureAppointment(),
      quantityPeople: 1,
    });

    expect(await notificationsFor(landlord, result.id)).toHaveLength(1);
    expect(await notificationsFor(staff, result.id)).toHaveLength(1);
  });

  it('rejects a room that is not bookable', async () => {
    const { tenant, room } = await setup();
    await updateRow(sequelize, 'rooms', room, { status: 'full' });

    await expect(
      createRentalRequest(tenant, {
        roomId: room,
        appointmentDate: futureAppointment(),
        quantityPeople: 1,
      }),
    ).rejects.toMatchObject({ code: 'ROOM_NOT_AVAILABLE' });
  });

  it('rejects an appointment that is too close to now', async () => {
    const { tenant, room } = await setup();

    await expect(
      createRentalRequest(tenant, {
        roomId: room,
        appointmentDate: new Date(Date.now() + 30 * 60 * 1000),
        quantityPeople: 1,
      }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_TIME_INVALID' });
  });

  it('rejects a duplicate pending request for the same room', async () => {
    const { tenant, room } = await setup();

    await createRentalRequestRow(sequelize, { userId: tenant, roomId: room });

    await expect(
      createRentalRequest(tenant, {
        roomId: room,
        appointmentDate: futureAppointment(),
        quantityPeople: 1,
      }),
    ).rejects.toMatchObject({ code: 'RENTAL_REQUEST_DUPLICATE' });
  });

  it('confirms a pending request and notifies the tenant', async () => {
    const { landlord, tenant, room } = await setup();
    const requestId = await createRentalRequestRow(sequelize, {
      userId: tenant,
      roomId: room,
    });

    const result = await confirmRentalRequest(landlord, requestId);

    expect(result.status).toBe('confirmed');
    expect(result.handledBy).toBe(landlord);

    const notifications = await notificationsFor(tenant, requestId);
    expect(notifications.map((row) => row.title)).toContain(
      'Lịch xem phòng đã được xác nhận',
    );
  });

  it('rejects with a reason and only allows the pending state', async () => {
    const { landlord, tenant, room } = await setup();
    const requestId = await createRentalRequestRow(sequelize, {
      userId: tenant,
      roomId: room,
    });

    const rejected = await rejectRentalRequest(
      landlord,
      requestId,
      'Phòng đã được giữ',
    );

    expect(rejected.status).toBe('rejected');
    expect(rejected.rejectReason).toBe('Phòng đã được giữ');

    await expect(
      rejectRentalRequest(landlord, requestId, 'Lần hai'),
    ).rejects.toMatchObject({ code: 'RENTAL_REQUEST_INVALID_STATE' });
  });

  it('does not let a tenant cancel another tenant request', async () => {
    const { tenant, room, house, landlord } = await setup();
    const otherTenant = await createUser(sequelize);
    const requestId = await createRentalRequestRow(sequelize, {
      userId: tenant,
      roomId: room,
    });

    await expect(
      cancelRentalRequest(otherTenant, requestId),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    void house;
    void landlord;
  });

  it('expires stale pending requests and notifies the tenant', async () => {
    const { tenant, room } = await setup();
    const requestId = await createRentalRequestRow(sequelize, {
      userId: tenant,
      roomId: room,
    });
    await sequelize.query(
      'UPDATE rental_requests SET createdAt = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 3 DAY) WHERE id = ?',
      { replacements: [requestId] },
    );

    const expired = await expireStaleRentalRequests();

    expect(expired).toBe(1);

    const rows = await sequelize.query<{
      status: string;
      handledBy: number | null;
    }>('SELECT status, handledBy FROM rental_requests WHERE id = ?', {
      replacements: [requestId],
      type: QueryTypes.SELECT,
    });

    expect(rows[0]?.status).toBe('canceled');
    expect(rows[0]?.handledBy).toBeNull();

    const notifications = await notificationsFor(tenant, requestId);
    expect(notifications.map((row) => row.title)).toContain(
      'Lịch xem phòng đã hết hạn',
    );
  });

  it('expires a stale request only once across repeated job runs', async () => {
    const { tenant, room } = await setup();
    const requestId = await createRentalRequestRow(sequelize, {
      userId: tenant,
      roomId: room,
    });
    await sequelize.query(
      'UPDATE rental_requests SET createdAt = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 3 DAY) WHERE id = ?',
      { replacements: [requestId] },
    );

    expect(await expireStaleRentalRequests()).toBe(1);
    expect(await expireStaleRentalRequests()).toBe(0);

    const notifications = await notificationsFor(tenant, requestId);
    expect(
      notifications.filter((row) => row.title === 'Lịch xem phòng đã hết hạn'),
    ).toHaveLength(1);
  });

  it('completes a booked request idempotently', async () => {
    const { landlord, tenant, room } = await setup();
    const requestId = await createRentalRequestRow(sequelize, {
      userId: tenant,
      roomId: room,
    });
    await confirmRentalRequest(landlord, requestId);

    const first = await withTransactionRetry((transaction) =>
      completeRentalRequestFromBooking(requestId, transaction),
    );
    const second = await withTransactionRetry((transaction) =>
      completeRentalRequestFromBooking(requestId, transaction),
    );

    expect(first).toBe(true);
    expect(second).toBe(false);

    const rows = await sequelize.query<{ status: string }>(
      'SELECT status FROM rental_requests WHERE id = ?',
      { replacements: [requestId], type: QueryTypes.SELECT },
    );

    expect(rows[0]?.status).toBe('completed');
  });

  it('does not complete a rejected request', async () => {
    const { landlord, tenant, room } = await setup();
    const requestId = await createRentalRequestRow(sequelize, {
      userId: tenant,
      roomId: room,
    });
    await rejectRentalRequest(landlord, requestId, 'Phòng đã được giữ');

    const completed = await withTransactionRetry((transaction) =>
      completeRentalRequestFromBooking(requestId, transaction),
    );

    expect(completed).toBe(false);
  });

  it('rolls back the notification when the business transaction fails', async () => {
    const user = await createUser(sequelize);

    await expect(
      withTransactionRetry(async (transaction) => {
        await notify(
          user,
          'system',
          'Sẽ bị rollback',
          'Không được lưu',
          'test',
          999,
          ['in_app'],
          { transaction },
        );
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    const rows = await sequelize.query(
      'SELECT id FROM notifications WHERE userId = ?',
      { replacements: [user], type: QueryTypes.SELECT },
    );

    expect(rows).toHaveLength(0);
  });
});
