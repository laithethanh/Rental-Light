import { syncSubscriptions } from './subscription.service';
import { reconcilePendingPayments, expireSubscriptionPayments } from './subscriptionPayment.service';

const SYNC_INTERVAL_MS = 60 * 60 * 1000;

let timer: NodeJS.Timeout | undefined;

const runSyncJob = async (): Promise<void> => {
  try {
    const result = await syncSubscriptions();
    const reconciled = await reconcilePendingPayments();
    const expired = await expireSubscriptionPayments();
    console.info(
      `[subscription-jobs] synced ${result.synced} house(s), reconciled ${reconciled.confirmed} confirmed, ${reconciled.failed} failed, ${reconciled.skipped} skipped, expired ${expired} payment(s)`,
    );
  } catch (error) {
    console.error('[subscription-jobs] sync job failed', error);
  }
};

export const startSubscriptionJobs = (): void => {
  if (timer !== undefined) return;
  void runSyncJob();
  timer = setInterval(() => {
    void runSyncJob();
  }, SYNC_INTERVAL_MS);
  timer.unref();
};

export const stopSubscriptionJobs = (): void => {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
};
