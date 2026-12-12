import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { Notification, type NotificationAttributes } from '../../models';
import { hashPassword } from '../../services/password.service';
import {
  CONTACT_VERIFICATION_RELATED_TYPE,
  getUnreadNotificationCount,
  listMyNotifications,
} from '../../services/notification.service';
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
