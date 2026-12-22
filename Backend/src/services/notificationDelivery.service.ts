import { createHash } from 'node:crypto';
import { redis, redisKey } from '../config/redis';
import type { NotificationChannel } from '../models';
import { logger } from '../utils/logger';

export interface NotificationDeliveryJob {
  notificationId: number;
  userId: number;
  title: string;
  message: string | null;
  channels: NotificationChannel[];
  attempts: number;
}

export const notificationDeliveryQueueKey = (): string =>
  redisKey('notifications:delivery');

export const notificationDeliveryProcessingKey = (): string =>
  redisKey('notifications:delivery:processing');

/**
 * Per-job lease key. A worker that popped a job owns its lease for a short TTL;
 * a stale job (no live lease) can be safely requeued by the reaper.
 */
export const notificationDeliveryLeaseKey = (raw: string): string =>
  redisKey(`notifications:delivery:lease:${createHash('sha1').update(raw).digest('hex')}`);

export const enqueueNotificationDelivery = async (notification: {
  id: number;
  userId: number;
  title: string;
  message: string | null;
  channels: NotificationChannel[];
}): Promise<void> => {
  const channels = notification.channels.filter(
    (channel) => channel !== 'in_app' && channel !== 'push',
  );

  if (channels.length === 0) {
    return;
  }

  const job: NotificationDeliveryJob = {
    notificationId: notification.id,
    userId: notification.userId,
    title: notification.title,
    message: notification.message,
    channels,
    attempts: 0,
  };

  try {
    await redis.lpush(notificationDeliveryQueueKey(), JSON.stringify(job));
  } catch {
    // The notification row is already committed. A background retry job can
    // pick it up again, so a queue outage must not surface to the caller.
    logger.error('notification_delivery_enqueue_failed', {
      operation: 'enqueue_notification',
      reason: 'redis_unavailable',
    });
  }
};
