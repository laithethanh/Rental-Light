import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { Notification, type NotificationAttributes } from '../../models';
import { hashPassword } from '../../services/password.service';
import {
  CONTACT_VERIFICATION_RELATED_TYPE,
  getUnreadNotificationCount,
  listMyNotifications,
} from '../../services/notification.service';
import { buildNotificationContent } from '../../services/notification.templates';
import { resetDatabase } from '../helpers/database';
import { insertRow, nextSequence } from '../helpers/factories';

let passwordHash: string;

const raw = <T>(query: Promise<unknown>): Promise<T> => query as unknown as Promise<T>;

const createUser = async (overrides: {
  phoneVerified?: boolean;
  emailVerified?: boolean;
} = {}): Promise<number> =>
  insertRow(sequelize, 'users', {
    fullName: 'Notification Tester',
    phone: `090${String(nextSequence()).padStart(8, '0').slice(-8)}`,
    email: `notify${nextSequence()}@example.com`,
    password: passwordHash,
    status: 'active',
    phoneVerifiedAt:
      overrides.phoneVerified === false ? null : new Date(),
    emailVerifiedAt:
      overrides.emailVerified === false ? null : new Date(),
  });

beforeAll(async () => {
  passwordHash = await hashPassword('notification-test-password');
});

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('contact verification notification backfill', () => {
  it('creates the reminder once for an existing unverified account', async () => {
    const userId = await createUser({ emailVerified: false });

    const first = await getUnreadNotificationCount(userId);
    const second = await getUnreadNotificationCount(userId);
    const notifications = await raw<NotificationAttributes[]>(
      Notification.findAll({
        where: { userId },
        raw: true,
      }),
    );

    expect(first.unreadCount).toBe(1);
    expect(second.unreadCount).toBe(1);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      type: 'system',
      title: 'Xác minh thông tin liên hệ',
      relatedType: CONTACT_VERIFICATION_RELATED_TYPE,
      relatedId: userId,
    });
    expect(notifications[0]?.message).toContain('email');
  });

  it('creates the reminder when the notification list is opened first', async () => {
    const userId = await createUser({ phoneVerified: false });

    const result = await listMyNotifications(userId, { limit: 20 });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      title: 'Xác minh thông tin liên hệ',
      relatedType: CONTACT_VERIFICATION_RELATED_TYPE,
      isRead: false,
    });
    expect(result.items[0]?.message).toContain('số điện thoại');
  });

  it('does not create a reminder for verified accounts', async () => {
    const userId = await createUser();

    const result = await getUnreadNotificationCount(userId);

    expect(result.unreadCount).toBe(0);
    expect(await Notification.count({ where: { userId } })).toBe(0);
  });

  it('does not duplicate an existing reminder, even when it was read', async () => {
    const userId = await createUser({ emailVerified: false });
    await insertRow(sequelize, 'notifications', {
      userId,
      title: 'Xác minh thông tin liên hệ',
      message: null,
      type: 'system',
      relatedType: CONTACT_VERIFICATION_RELATED_TYPE,
      relatedId: userId,
      channels: 'in_app',
      isRead: true,
      readAt: new Date(),
    });

    const result = await getUnreadNotificationCount(userId);

    expect(result.unreadCount).toBe(0);
    expect(await Notification.count({ where: { userId } })).toBe(1);
  });
});

describe('notification templates', () => {
  const basePayload = {
    roomNumber: 'A101',
    houseName: 'Nhà Mẫu',
    appointmentDate: new Date('2026-03-10T02:00:00.000Z'),
  };

  it('renders rental request lifecycle events with the expected channels', () => {
    const created = buildNotificationContent(
      'rental_request.created',
      basePayload,
    );
    expect(created.type).toBe('request');
    expect(created.title).toBe('Có lịch xem phòng mới');
    expect(created.message).toContain('phòng A101 tại Nhà Mẫu');
    expect(created.channels).toEqual(['in_app']);

    const confirmed = buildNotificationContent(
      'rental_request.confirmed',
      basePayload,
    );
    expect(confirmed.title).toBe('Lịch xem phòng đã được xác nhận');
    expect(confirmed.channels).toEqual(['in_app', 'sms']);

    const canceled = buildNotificationContent(
      'rental_request.canceled',
      basePayload,
    );
    expect(canceled.title).toBe('Lịch xem phòng đã bị hủy');
    expect(canceled.channels).toEqual(['in_app']);

    const expired = buildNotificationContent(
      'rental_request.expired',
      basePayload,
    );
    expect(expired.title).toBe('Lịch xem phòng đã hết hạn');
    expect(expired.message).toContain('48 giờ');
    expect(expired.channels).toEqual(['in_app']);
  });

  it('includes the rejection reason and sms channel when rejected', () => {
    const rejected = buildNotificationContent('rental_request.rejected', {
      ...basePayload,
      rejectReason: 'Phòng đã được giữ',
    });
    expect(rejected.type).toBe('request');
    expect(rejected.message).toContain('Lý do: Phòng đã được giữ');
    expect(rejected.channels).toEqual(['in_app', 'sms']);
  });
});
