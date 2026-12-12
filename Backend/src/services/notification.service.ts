import { QueryTypes, type Transaction } from 'sequelize';
import {
  House,
  Notification,
  User,
  sequelize,
  type NotificationAttributes,
  type NotificationChannel,
  type NotificationType,
  type UserAttributes,
} from '../models';
import * as repository from '../repositories/notification.repository';
import { appError } from '../utils/AppError';
import { getVietnamTimeParts, vietnamTimeToUtc } from '../utils/dateTime';
import { withTransactionRetry } from '../utils/transaction';
import { enqueueNotificationDelivery } from './notificationDelivery.service';
import {
  buildNotificationContent,
  type NotificationEventKey,
  type RentalRequestNotificationPayload,
} from './notification.templates';

export interface CreateNotificationInput {
  userId: number;
  title: string;
  message?: string | null;
  type?: NotificationType;
  relatedType?: string | null;
  relatedId?: number | null;
}

export interface NotifyOptions {
  /** Notification must be written in the caller's transaction. */
  transaction: Transaction;
  /** Skip when the same (user, type, relatedId) already exists today (VN time). */
  dedupePerDay?: boolean;
}

export interface NotificationListFilter {
  isRead?: boolean;
  type?: NotificationType;
  cursor?: string;
  limit: number;
}

export const CONTACT_VERIFICATION_RELATED_TYPE = 'contact_verification';

const pad = (value: number): string => String(value).padStart(2, '0');

const vietnamDayBounds = (reference: Date): { start: Date; end: Date } => {
  const { year, month, day } = getVietnamTimeParts(reference);
  const start = vietnamTimeToUtc(
    `${year}-${pad(month)}-${pad(day)}T00:00:00`,
  );

  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
};

const cursorOf = (notification: NotificationAttributes): string =>
  Buffer.from(`${notification.createdAt.toISOString()}|${notification.id}`).toString(
    'base64url',
  );

const parseCursor = (
  cursor: string,
): { createdAt: Date; id: number } => {
  const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
  const separator = decoded.lastIndexOf('|');
  const rawDate = decoded.slice(0, separator);
  const id = Number(decoded.slice(separator + 1));

  if (
    separator <= 0 ||
    !Number.isInteger(id) ||
    id <= 0 ||
    Number.isNaN(Date.parse(rawDate))
  ) {
    throw appError('VALIDATION_ERROR', {
      message: 'Cursor không hợp lệ.',
      details: [{ path: 'cursor', message: 'Cursor không hợp lệ.' }],
    });
  }

  return { createdAt: new Date(rawDate), id };
};

/**
 * Persist a notification inside the caller's transaction. The row is the
 * durable outbox: external channels are enqueued after commit so a rolled-back
 * business action never leaves a notification behind.
 */
export const notify = async (
  userId: number,
  type: NotificationType,
  title: string,
  message: string | null,
  relatedType: string | null,
  relatedId: number | null,
  channels: NotificationChannel[] = ['in_app'],
  options: NotifyOptions,
): Promise<NotificationAttributes | null> => {
  const { transaction } = options;

  if (options.dedupePerDay === true && relatedId !== null) {
    const { start, end } = vietnamDayBounds(new Date());
    const existing = await repository.countNotificationsBetween(
      userId,
      type,
      relatedId,
      start,
      end,
    );

    if (existing > 0) {
      return null;
    }
  }

  const created = await Notification.create(
    {
      userId,
      title,
      message,
      type,
      relatedType,
      relatedId,
      channels,
      isRead: false,
      readAt: null,
    },
    { transaction },
  );

  const plain = created.get({ plain: true }) as NotificationAttributes;

  transaction.afterCommit(() => {
    void enqueueNotificationDelivery(plain);
  });

  return plain;
};

/** Backward-compatible wrapper used by existing modules (in-app only). */
export const createNotification = async (
  input: CreateNotificationInput,
  transaction: Transaction,
): Promise<void> => {
  await notify(
    input.userId,
    input.type ?? 'system',
    input.title,
    input.message ?? null,
    input.relatedType ?? null,
    input.relatedId ?? null,
    ['in_app'],
    { transaction },
  );
};

type ContactVerificationUser = Pick<
  UserAttributes,
  'phone' | 'email' | 'phoneVerifiedAt' | 'emailVerifiedAt'
>;

const CONTACT_VERIFICATION_ATTRIBUTES = [
  'id',
  'phone',
  'email',
  'phoneVerifiedAt',
  'emailVerifiedAt',
] as const;

const hasUnverifiedContact = (user: ContactVerificationUser): boolean =>
  user.phoneVerifiedAt === null ||
  (user.email !== null && user.email !== '' && user.emailVerifiedAt === null);

const contactVerificationMessage = (user: ContactVerificationUser): string => {
  const labels = [
    user.phoneVerifiedAt === null ? 'số điện thoại' : null,
    user.email !== null && user.email !== '' && user.emailVerifiedAt === null
      ? 'email'
      : null,
  ].filter((label): label is string => label !== null);

  return `Bạn còn ${labels.join(' và ')} chưa xác minh. Xác minh ngay để bảo vệ tài khoản và có thể thay đổi thông tin liên hệ khi cần.`;
};

/**
 * Existing accounts created before contact verification shipped never received
 * the one-time reminder. Backfill it lazily and idempotently the first time the
 * user opens the notification area (badge, page).
 */
export const ensureContactVerificationNotification = async (
  userId: number,
): Promise<void> => {
  const user = (await User.findByPk(userId, {
    attributes: [...CONTACT_VERIFICATION_ATTRIBUTES],
  })) as ContactVerificationUser | null;

  if (user === null || !hasUnverifiedContact(user)) {
    return;
  }

  const existing = await Notification.findOne({
    where: { userId, relatedType: CONTACT_VERIFICATION_RELATED_TYPE },
    attributes: ['id'],
  });

  if (existing !== null) {
    return;
  }

  await withTransactionRetry(async (transaction) => {
    const lockedUser = (await User.findByPk(userId, {
      attributes: [...CONTACT_VERIFICATION_ATTRIBUTES],
      transaction,
      lock: transaction.LOCK.UPDATE,
    })) as ContactVerificationUser | null;

    if (lockedUser === null || !hasUnverifiedContact(lockedUser)) {
      return;
    }

    const existingLocked = await Notification.findOne({
      where: { userId, relatedType: CONTACT_VERIFICATION_RELATED_TYPE },
      attributes: ['id'],
      transaction,
    });

    if (existingLocked !== null) {
      return;
    }

    await createNotification(
      {
        userId,
        type: 'system',
        title: 'Xác minh thông tin liên hệ',
        message: contactVerificationMessage(lockedUser),
        relatedType: CONTACT_VERIFICATION_RELATED_TYPE,
        relatedId: userId,
      },
      transaction,
    );
  });
};

export const notifyEvent = async (
  eventKey: NotificationEventKey,
  userId: number,
  payload: RentalRequestNotificationPayload,
  related: { type: string | null; id: number | null },
  options: NotifyOptions,
): Promise<NotificationAttributes | null> => {
  const content = buildNotificationContent(eventKey, payload);

  return notify(
    userId,
    content.type,
    content.title,
    content.message,
    related.type,
    related.id,
    content.channels,
    options,
  );
};

interface HouseStaffRow {
  userId: number;
}

const resolveHouseRecipients = async (
  houseId: number,
  transaction: Transaction,
): Promise<number[]> => {
  const house = (await House.findByPk(houseId, {
    attributes: ['id', 'landlordId'],
    transaction,
  })) as { id: number; landlordId: number } | null;

  if (house === null) {
    return [];
  }

  const staff = await sequelize.query<HouseStaffRow>(
    `SELECT DISTINCT ur.userId AS userId
       FROM user_roles ur
       JOIN roles r ON r.id = ur.roleId
      WHERE ur.houseId = :houseId
        AND ur.scopeType = 'house'
        AND ur.revokedAt IS NULL
        AND (ur.expiresAt IS NULL OR ur.expiresAt > NOW())
        AND r.scopeType = 'house'
        AND ur.userId <> :landlordId`,
    {
      replacements: { houseId, landlordId: house.landlordId },
      type: QueryTypes.SELECT,
      transaction,
    },
  );

  return [
    house.landlordId,
    ...staff.map((row) => Number(row.userId)).filter((id) => id !== house.landlordId),
  ];
};

export interface HouseMemberNotificationInput {
  houseId: number;
  type: NotificationType;
  title: string;
  message: string | null;
  relatedType: string | null;
  relatedId: number | null;
  channels?: NotificationChannel[];
}

/** Notify the house owner and every active house-scoped staff member. */
export const notifyHouseMembers = async (
  input: HouseMemberNotificationInput,
  options: NotifyOptions,
): Promise<number> => {
  const recipients = await resolveHouseRecipients(input.houseId, options.transaction);
  let created = 0;

  for (const userId of recipients) {
    const result = await notify(
      userId,
      input.type,
      input.title,
      input.message,
      input.relatedType,
      input.relatedId,
      input.channels ?? ['in_app', 'push'],
      options,
    );

    if (result !== null) {
      created += 1;
    }
  }

  return created;
};

/**
 * Notify the house owner plus every active staff member assigned to that house.
 */
export const notifyHouseAudience = async (
  houseId: number,
  eventKey: NotificationEventKey,
  payload: RentalRequestNotificationPayload,
  related: { type: string | null; id: number | null },
  options: NotifyOptions,
): Promise<number> => {
  const recipients = await resolveHouseRecipients(houseId, options.transaction);
  let created = 0;

  for (const userId of recipients) {
    const result = await notifyEvent(eventKey, userId, payload, related, options);
    if (result !== null) {
      created += 1;
    }
  }

  return created;
};

export const listMyNotifications = async (
  userId: number,
  filter: NotificationListFilter,
): Promise<{ items: NotificationAttributes[]; nextCursor: string | null }> => {
  await ensureContactVerificationNotification(userId);

  const cursor = filter.cursor === undefined ? undefined : parseCursor(filter.cursor);
  const { rows, hasMore } = await repository.listNotifications({
    userId,
    isRead: filter.isRead,
    type: filter.type,
    cursor,
    limit: filter.limit,
  });

  return {
    items: rows,
    nextCursor: hasMore && rows.length > 0 ? cursorOf(rows[rows.length - 1]) : null,
  };
};

export const getUnreadNotificationCount = async (
  userId: number,
): Promise<{ unreadCount: number }> => {
  await ensureContactVerificationNotification(userId);

  return {
    unreadCount: await repository.countUnreadNotifications(userId),
  };
};

export const markNotificationRead = async (
  userId: number,
  notificationId: number,
): Promise<NotificationAttributes> => {
  const notification = await repository.findNotificationOwnedBy(notificationId, userId);

  if (notification === null) {
    throw appError('NOTIFICATION_NOT_FOUND');
  }

  if (!notification.isRead) {
    await notification.update({ isRead: true, readAt: new Date() });
  }

  return notification.get({ plain: true }) as NotificationAttributes;
};

export const markAllNotificationsRead = async (
  userId: number,
): Promise<{ updated: number }> => ({
  updated: await repository.markNotificationsRead(userId, new Date()),
});

export const markContactVerificationNotificationsRead = async (
  userId: number,
  transaction: Transaction,
): Promise<number> =>
  repository.markNotificationsReadByRelatedType(
    userId,
    CONTACT_VERIFICATION_RELATED_TYPE,
    new Date(),
    transaction,
  );

export const registerDeviceToken = repository.upsertDeviceToken;

export const unregisterDeviceToken = repository.deleteDeviceToken;
