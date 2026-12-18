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
  it('renders deposit and payment events with the expected channels', () => {
    const refunded = buildNotificationContent('deposit.refunded', {
      roomNumber: 'A101',
      houseName: 'Nhà Mẫu',
      amount: '1500000.00',
    });
    expect(refunded).toEqual({
      type: 'deposit',
      title: 'Đã hoàn tiền cọc',
      message: 'Đã hoàn 1500000.00 đ tiền cọc cho phòng A101 tại Nhà Mẫu.',
      channels: ['in_app', 'push'],
    });

    const rejected = buildNotificationContent('payment.rejected', {
      roomNumber: 'A101',
      houseName: 'Nhà Mẫu',
      amount: '500000.00',
      reason: 'Ảnh chứng từ bị mờ',
    });
    expect(rejected.type).toBe('payment');
    expect(rejected.message).toContain('Ảnh chứng từ bị mờ');
    expect(rejected.channels).toEqual(['in_app', 'push', 'sms']);
  });

  it('renders bill and contract reminders with business dates', () => {
    const bill = buildNotificationContent('bill.overdue', {
      roomNumber: 'B202',
      houseName: 'Nhà Mẫu',
      month: 3,
      year: 2026,
      amount: '3200000.00',
      dueDate: '2026-03-10',
    });
    expect(bill.title).toBe('Hóa đơn đã quá hạn');
    expect(bill.message).toContain('tháng 03/2026');

    const terminated = buildNotificationContent('contract.terminated', {
      contractCode: 'HD-2026-001',
      houseName: 'Nhà Mẫu',
      roomNumber: 'B202',
      reason: 'Vi phạm điều khoản',
    });
    expect(terminated.type).toBe('contract');
    expect(terminated.message).toContain('Vi phạm điều khoản');
    expect(terminated.channels).toContain('sms');
  });
});
