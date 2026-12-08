import type Redis from 'ioredis';
import { redis } from '../config/redis';
import { User } from '../models';
import { sendNotificationEmail } from '../services/email/email.service';
import {
  notificationDeliveryLeaseKey,
  notificationDeliveryProcessingKey,
  notificationDeliveryQueueKey,
  type NotificationDeliveryJob,
} from '../services/notificationDelivery.service';
import { sendNotificationSms } from '../services/sms/sms.service';
import { logger } from '../utils/logger';

const MAX_ATTEMPTS = 3;
const BLOCK_SECONDS = 5;
const IDLE_DELAY_MS = 1_000;
const LEASE_TTL_SECONDS = 120;
const REAPER_INTERVAL_MS = 30_000;
const MAX_SMS_LENGTH = 500;

let running = false;
let workerRedis: Redis | undefined;
let lastReapAt = 0;

const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

const deliver = async (job: NotificationDeliveryJob): Promise<void> => {
  const user = (await User.findByPk(job.userId, {
    attributes: ['id', 'email', 'phone'],
  })) as unknown as { email: string | null; phone: string } | null;

  for (const channel of job.channels) {
    if (channel === 'email') {
      if (user === null || user.email === null || user.email === '') continue;
      await sendNotificationEmail(user.email, job.title, job.message ?? job.title);
      continue;
    }

    if (channel === 'sms') {
      if (user === null || user.phone === '') continue;
      const content = `${job.title}: ${job.message ?? ''}`.trim().slice(0, MAX_SMS_LENGTH);
      await sendNotificationSms(user.phone, content);
      continue;
    }

    if (channel === 'push') {
      logger.info('notification_push_skipped', {
        channel: 'push',
        reason: 'provider_unavailable',
      });
    }
  }
};

const removeFromProcessing = async (client: Redis, raw: string): Promise<boolean> => {
  try {
    await client.lrem(notificationDeliveryProcessingKey(), 1, raw);
    return true;
  } catch {
    logger.error('notification_delivery_cleanup_failed', {
      operation: 'cleanup_notification_job',
      reason: 'redis_unavailable',
    });
    return false;
  }
};

const releaseLease = async (client: Redis, raw: string): Promise<void> => {
  try {
    await client.del(notificationDeliveryLeaseKey(raw));
  } catch {
    // The lease expires on its own; a failed cleanup must not stop the loop.
  }
};

const requeueJob = async (
  client: Redis,
  job: NotificationDeliveryJob,
  attempts: number,
): Promise<boolean> => {
  try {
    await client.rpush(
      notificationDeliveryQueueKey(),
      JSON.stringify({ ...job, attempts }),
    );
    return true;
  } catch {
    logger.error('notification_delivery_requeue_failed', {
      operation: 'requeue_notification_job',
      reason: 'redis_unavailable',
    });
    return false;
  }
};

const requeueRaw = async (client: Redis, raw: string): Promise<boolean> => {
  try {
    await client.rpush(notificationDeliveryQueueKey(), raw);
    return true;
  } catch {
    logger.error('notification_delivery_requeue_failed', {
      operation: 'requeue_notification_job',
      reason: 'redis_unavailable',
    });
    return false;
  }
};

/**
 * Requeues jobs left in the processing list whose lease expired because the
 * worker crashed mid-delivery. Jobs that still hold a live lease are skipped.
 */
const reapStaleJobs = async (client: Redis): Promise<void> => {
  let items: string[];

  try {
    items = await client.lrange(notificationDeliveryProcessingKey(), 0, -1);
  } catch {
    logger.error('notification_delivery_reaper_failed', {
      operation: 'reap_notification_jobs',
      reason: 'redis_unavailable',
    });
    return;
  }

  for (const raw of items) {
    try {
      if ((await client.exists(notificationDeliveryLeaseKey(raw))) === 1) {
        continue;
      }
    } catch {
      return;
    }

    let job: NotificationDeliveryJob;

    try {
      job = JSON.parse(raw) as NotificationDeliveryJob;
    } catch {
      await removeFromProcessing(client, raw);
      logger.error('notification_delivery_invalid_job', {
        operation: 'parse_notification_job',
        reason: 'invalid_json',
      });
      continue;
    }

    const attempts = job.attempts + 1;

    if (attempts >= MAX_ATTEMPTS) {
      await removeFromProcessing(client, raw);
      logger.error('notification_delivery_failed', {
        operation: 'deliver_notification',
        reason: 'max_attempts',
      });
      continue;
    }

    if (!(await requeueJob(client, job, attempts))) {
      continue;
    }

    await removeFromProcessing(client, raw);
  }
};

const loop = async (): Promise<void> => {
  while (running && workerRedis !== undefined) {
    const client = workerRedis;
    let raw: string | null;

    try {
      raw = await client.brpoplpush(
        notificationDeliveryQueueKey(),
        notificationDeliveryProcessingKey(),
        BLOCK_SECONDS,
      );
    } catch {
      if (!running) return;
      logger.error('notification_delivery_queue_error', {
        operation: 'read_notification_queue',
        reason: 'redis_unavailable',
      });
      await sleep(IDLE_DELAY_MS);
      continue;
    }

    if (raw === null) {
      if (Date.now() - lastReapAt >= REAPER_INTERVAL_MS) {
        lastReapAt = Date.now();
        await reapStaleJobs(client);
      }
      continue;
    }

    const leaseKey = notificationDeliveryLeaseKey(raw);

    try {
      await client.set(leaseKey, '1', 'EX', LEASE_TTL_SECONDS);
    } catch {
      // Without a lease the reaper could requeue a job we are still handling.
      // Put it back and let the next attempt acquire a lease instead.
      if (await requeueRaw(client, raw)) {
        await removeFromProcessing(client, raw);
      }
      continue;
    }

    let job: NotificationDeliveryJob;

    try {
      job = JSON.parse(raw) as NotificationDeliveryJob;
    } catch {
      await removeFromProcessing(client, raw);
      await releaseLease(client, raw);
      logger.error('notification_delivery_invalid_job', {
        operation: 'parse_notification_job',
        reason: 'invalid_json',
      });
      continue;
    }

    try {
      await deliver(job);
      if (await removeFromProcessing(client, raw)) {
        await releaseLease(client, raw);
      }
    } catch {
      const attempts = job.attempts + 1;

      if (attempts >= MAX_ATTEMPTS) {
        if (await removeFromProcessing(client, raw)) {
          await releaseLease(client, raw);
        }
        logger.error('notification_delivery_failed', {
          operation: 'deliver_notification',
          reason: 'max_attempts',
        });
        continue;
      }

      if (await requeueJob(client, job, attempts)) {
        if (await removeFromProcessing(client, raw)) {
          await releaseLease(client, raw);
        }
      } else {
        // Requeue failed: drop the lease so the reaper retries after its TTL.
        await releaseLease(client, raw);
      }
    }
  }
};

export const startNotificationDeliveryWorker = (): void => {
  if (running) return;
  if (typeof (redis as { duplicate?: unknown } | undefined)?.duplicate !== 'function') {
    return;
  }

  running = true;
  lastReapAt = 0;
  workerRedis = redis.duplicate();
  workerRedis.on('error', () => undefined);
  void loop();
};

export const stopNotificationDeliveryWorker = (): void => {
  running = false;
  workerRedis?.disconnect();
  workerRedis = undefined;
};
