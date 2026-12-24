import { Op } from 'sequelize';
import { sequelize } from '../config/database';
import { Listing } from '../models';
import * as repository from '../repositories/listing.repository';
import { cleanupAuth } from './authCleanup.service';
import * as listingService from './listing.service';
import { notify } from './notification.service';
import { runWeeklyPayoutJob } from './payout.service';
import * as subscriptionPaymentService from './subscriptionPayment.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const RECONCILE_INTERVAL_MS = 10 * 60 * 1000;
const RETRY_WEBHOOKS_INTERVAL_MS = 5 * 60 * 1000;
const REMINDER_INTERVAL_MS = 60 * 60 * 1000;
const AUTH_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const PAYOUT_INTERVAL_MS = 24 * 60 * 60 * 1000;
const REMIND_BEFORE_DAYS = 3;

let reconcileTimer: NodeJS.Timeout | undefined;
let retryTimer: NodeJS.Timeout | undefined;
let reminderTimer: NodeJS.Timeout | undefined;
let authCleanupTimer: NodeJS.Timeout | undefined;
let payoutTimer: NodeJS.Timeout | undefined;

let reconcileBusy = false;
let retryBusy = false;
let reminderBusy = false;
let authCleanupBusy = false;
let payoutBusy = false;

const runReconcile = async (): Promise<void> => {
  if (reconcileBusy) return;
  reconcileBusy = true;

  try {
    try {
      await listingService.reconcilePendingOrders();
    } catch (error) {
      console.error('[platform-jobs] listing reconcile job failed', error);
    }

    try {
      await subscriptionPaymentService.reconcilePendingPayments();
    } catch (error) {
      console.error('[platform-jobs] subscription reconcile job failed', error);
    }
  } finally {
    reconcileBusy = false;
  }
};

const dispatchWebhook = async (event: {
  txnRef: string | null;
  payload: unknown;
}): Promise<boolean> => {
  if (event.txnRef === null) return false;
  if (event.payload === null || typeof event.payload !== 'object') return false;

  const payload = event.payload as Record<string, unknown>;
  const result = event.txnRef.startsWith('SUB')
    ? await subscriptionPaymentService.handleVnpayIpn(payload)
    : await listingService.handleVnpayIpn(payload);

  return result.RspCode === '00' || result.RspCode === '02';
};

const runRetryWebhooks = async (): Promise<void> => {
  if (retryBusy) return;
  retryBusy = true;

  try {
    const events = await repository.listRetryableWebhookEvents(50);

    for (const event of events) {
      try {
        const ok = await dispatchWebhook({
          txnRef: event.txnRef,
          payload: event.payload,
        });

        if (!ok) {
          await repository.markWebhookFailed(event.id, 'Retry không xác nhận được giao dịch');
        }
      } catch (error) {
        await repository.markWebhookFailed(
          event.id,
          error instanceof Error ? error.message : 'Retry thất bại',
        );
      }
    }
  } catch (error) {
    console.error('[platform-jobs] retry webhooks job failed', error);
  } finally {
    retryBusy = false;
  }
};

const runListingReminders = async (): Promise<void> => {
  if (reminderBusy) return;
  reminderBusy = true;

  try {
    const now = new Date();
    const soon = new Date(now.getTime() + REMIND_BEFORE_DAYS * DAY_MS);

    const listings = (await Listing.findAll({
      where: {
        status: 'published',
        expiresAt: { [Op.gt]: now, [Op.lte]: soon },
      },
      attributes: ['id', 'userId', 'title', 'expiresAt'],
    })) as unknown as Array<{
      id: number;
      userId: number;
      title: string;
      expiresAt: Date | null;
    }>;

    for (const listing of listings) {
      await sequelize.transaction(async (transaction) => {
        await notify(
          listing.userId,
          'system',
          'Tin đăng sắp hết hạn',
          `Tin "${listing.title}" sẽ hết hạn vào ${listing.expiresAt?.toISOString().slice(0, 10) ?? ''}. Gia hạn để tiếp tục hiển thị.`,
          'listing',
          listing.id,
          ['in_app'],
          { transaction, dedupePerDay: true },
        );
      });
    }
  } catch (error) {
    console.error('[platform-jobs] listing reminders job failed', error);
  } finally {
    reminderBusy = false;
  }
};

const runAuthCleanup = async (): Promise<void> => {
  if (authCleanupBusy) return;
  authCleanupBusy = true;

  try {
    await cleanupAuth();
  } catch (error) {
    console.error('[platform-jobs] auth cleanup job failed', error);
  } finally {
    authCleanupBusy = false;
  }
};

const runPayoutJob = async (): Promise<void> => {
  if (payoutBusy) return;
  payoutBusy = true;

  try {
    const result = await runWeeklyPayoutJob();
    if (result.failed > 0) {
      console.error(
        `[platform-jobs] payout job finished with ${result.failed} failed landlord(s)`,
      );
    }
  } catch (error) {
    console.error('[platform-jobs] payout job failed', error);
  } finally {
    payoutBusy = false;
  }
};

export const startPlatformJobs = (): void => {
  if (reconcileTimer !== undefined) return;

  void runReconcile();
  void runRetryWebhooks();
  void runListingReminders();
  void runAuthCleanup();
  void runPayoutJob();

  reconcileTimer = setInterval(() => {
    void runReconcile();
  }, RECONCILE_INTERVAL_MS);
  retryTimer = setInterval(() => {
    void runRetryWebhooks();
  }, RETRY_WEBHOOKS_INTERVAL_MS);
  reminderTimer = setInterval(() => {
    void runListingReminders();
  }, REMINDER_INTERVAL_MS);
  authCleanupTimer = setInterval(() => {
    void runAuthCleanup();
  }, AUTH_CLEANUP_INTERVAL_MS);
  payoutTimer = setInterval(() => {
    void runPayoutJob();
  }, PAYOUT_INTERVAL_MS);

  reconcileTimer.unref();
  retryTimer.unref();
  reminderTimer.unref();
  authCleanupTimer.unref();
  payoutTimer.unref();
};

export const stopPlatformJobs = (): void => {
  if (reconcileTimer !== undefined) {
    clearInterval(reconcileTimer);
    reconcileTimer = undefined;
  }
  if (retryTimer !== undefined) {
    clearInterval(retryTimer);
    retryTimer = undefined;
  }
  if (reminderTimer !== undefined) {
    clearInterval(reminderTimer);
    reminderTimer = undefined;
  }
  if (authCleanupTimer !== undefined) {
    clearInterval(authCleanupTimer);
    authCleanupTimer = undefined;
  }
  if (payoutTimer !== undefined) {
    clearInterval(payoutTimer);
    payoutTimer = undefined;
  }
};
