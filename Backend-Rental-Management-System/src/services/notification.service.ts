import type { Transaction } from 'sequelize';
import { Notification, type NotificationType } from '../models';

export interface CreateNotificationInput {
  userId: number;
  title: string;
  message?: string | null;
  type?: NotificationType;
  relatedType?: string | null;
  relatedId?: number | null;
}

/**
 * Creates an in-app notification inside the caller's transaction. External
 * channels are intentionally left to a background worker; this only persists
 * the row so the event is never lost if the process crashes after commit.
 */
export const createNotification = async (
  input: CreateNotificationInput,
  transaction: Transaction,
): Promise<void> => {
  await Notification.create(
    {
      userId: input.userId,
      title: input.title,
      message: input.message ?? null,
      type: input.type ?? 'system',
      relatedType: input.relatedType ?? null,
      relatedId: input.relatedId ?? null,
      channels: ['in_app'],
      isRead: false,
    },
    { transaction },
  );
};
