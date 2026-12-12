import {
  Op,
  UniqueConstraintError,
  type Transaction,
  type WhereOptions,
} from 'sequelize';
import {
  DeviceToken,
  Notification,
  type DevicePlatform,
  type DeviceTokenAttributes,
  type DeviceTokenCreationAttributes,
  type NotificationAttributes,
  type NotificationCreationAttributes,
  type NotificationType,
} from '../models';
import type { ModelInstance } from '../models/types';
import { appError } from '../utils/AppError';

type NotificationInstance = ModelInstance<
  NotificationAttributes,
  NotificationCreationAttributes
>;
type DeviceTokenInstance = ModelInstance<
  DeviceTokenAttributes,
  DeviceTokenCreationAttributes
>;

export interface NotificationCursor {
  createdAt: Date;
  id: number;
}

export interface ListNotificationFilter {
  userId: number;
  isRead?: boolean;
  type?: NotificationType;
  cursor?: NotificationCursor;
  limit: number;
}

export interface DeviceTokenView {
  id: number;
  token: string;
  platform: DevicePlatform;
  lastUsedAt: Date | null;
}

export const listNotifications = async (
  filter: ListNotificationFilter,
): Promise<{ rows: NotificationAttributes[]; hasMore: boolean }> => {
  const conditions: WhereOptions[] = [{ userId: filter.userId }];

  if (filter.isRead !== undefined) {
    conditions.push({ isRead: filter.isRead });
  }
  if (filter.type !== undefined) {
    conditions.push({ type: filter.type });
  }
  if (filter.cursor !== undefined) {
    conditions.push({
      [Op.or]: [
        { createdAt: { [Op.lt]: filter.cursor.createdAt } },
        { createdAt: filter.cursor.createdAt, id: { [Op.lt]: filter.cursor.id } },
      ],
    });
  }

  const rows = await Notification.findAll({
    where: { [Op.and]: conditions },
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: filter.limit + 1,
  });

  const hasMore = rows.length > filter.limit;
  const page = hasMore ? rows.slice(0, filter.limit) : rows;

  return {
    rows: page.map((row) => row.get({ plain: true }) as NotificationAttributes),
    hasMore,
  };
};

export const countUnreadNotifications = (userId: number): Promise<number> =>
  Notification.count({ where: { userId, isRead: false } });

export const findNotificationOwnedBy = async (
  notificationId: number,
  userId: number,
): Promise<NotificationInstance | null> =>
  (await Notification.findOne({
    where: { id: notificationId, userId },
  })) as NotificationInstance | null;

export const countNotificationsBetween = (
  userId: number,
  type: NotificationType,
  relatedId: number,
  from: Date,
  to: Date,
): Promise<number> =>
  Notification.count({
    where: {
      userId,
      type,
      relatedId,
      createdAt: { [Op.gte]: from, [Op.lt]: to },
    },
  });

export const markNotificationsRead = async (
  userId: number,
  readAt: Date,
): Promise<number> => {
  const [affected] = await Notification.update(
    { isRead: true, readAt },
    { where: { userId, isRead: false } },
  );

  return affected;
};

export const markNotificationsReadByRelatedType = async (
  userId: number,
  relatedType: string,
  readAt: Date,
  transaction?: Transaction,
): Promise<number> => {
  const [affected] = await Notification.update(
    { isRead: true, readAt },
    { where: { userId, relatedType, isRead: false }, transaction },
  );

  return affected;
};

export const findDeviceToken = async (
  token: string,
): Promise<DeviceTokenInstance | null> =>
  (await DeviceToken.findOne({ where: { token } })) as DeviceTokenInstance | null;

export const upsertDeviceToken = async (
  userId: number,
  token: string,
  platform: DevicePlatform,
  now: Date,
): Promise<DeviceTokenView> => {
  const existing = await findDeviceToken(token);

  if (existing !== null && existing.userId !== userId) {
    throw appError('DEVICE_TOKEN_DUPLICATE');
  }

  try {
    if (existing !== null) {
      await existing.update({ platform, lastUsedAt: now });
      return {
        id: existing.id,
        token: existing.token,
        platform: existing.platform,
        lastUsedAt: existing.lastUsedAt,
      };
    }

    const created = (await DeviceToken.create({
      userId,
      token,
      platform,
      lastUsedAt: now,
    })) as DeviceTokenInstance;

    return {
      id: created.id,
      token: created.token,
      platform: created.platform,
      lastUsedAt: created.lastUsedAt,
    };
  } catch (error: unknown) {
    if (error instanceof UniqueConstraintError) {
      throw appError('DEVICE_TOKEN_DUPLICATE');
    }

    throw error;
  }
};

export const deleteDeviceToken = async (userId: number, token: string): Promise<void> => {
  const affected = await DeviceToken.destroy({ where: { userId, token } });

  if (affected === 0) {
    throw appError('NOT_FOUND', { message: 'Không tìm thấy token thiết bị.' });
  }
};
