import type { Server } from 'node:http';
import './models';
import { createApp } from './app';
import { appConfig } from './config/appConfig';
import { closeDatabase, connectDatabase } from './config/database';
import { closeRedis, connectRedis } from './config/redis';
import { loadRuntimeSettings } from './services/runtimeSettings.service';
import {
  startNotificationDeliveryWorker,
  stopNotificationDeliveryWorker,
} from './jobs/notificationDelivery.worker';
import { startBillingJobs, stopBillingJobs } from './services/billingJobs.service';
import { startMediaCleanup, stopMediaCleanup } from './services/media/media.cleanup';
import {
  startDepositExpiryJob,
  stopDepositExpiryJob,
} from './services/deposit.service';
import {
  startContractExpiryJob,
  stopContractExpiryJob,
} from './services/contract.service';
import {
  startPaymentReminderJob,
  stopPaymentReminderJob,
} from './services/payment.service';
import {
  startRentalRequestExpiryJob,
  stopRentalRequestExpiryJob,
} from './services/rentalRequest.service';
import { startViewCountJob, stopViewCountJob } from './services/viewCount.service';
import {
  startMaintenanceReminderJob,
  stopMaintenanceReminderJob,
} from './services/maintenanceJobs.service';
import { startListingJobs, stopListingJobs } from './services/listingJobs.service';
import {
  startPlatformJobs,
  stopPlatformJobs,
} from './services/platformJobs.service';
import {
  startSubscriptionJobs,
  stopSubscriptionJobs,
} from './services/subscriptionJobs.service';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const startServer = async (): Promise<void> => {
  await connectDatabase();
  await loadRuntimeSettings();
  await connectRedis();
  startMediaCleanup();
  startViewCountJob();
  startRentalRequestExpiryJob();
  startDepositExpiryJob();
  startContractExpiryJob();
  startPaymentReminderJob();
  startBillingJobs();
  startMaintenanceReminderJob();
  startListingJobs();
  startPlatformJobs();
  startSubscriptionJobs();
  startNotificationDeliveryWorker();

  const app = createApp();
  const server: Server = app.listen(appConfig.port, () => {
    console.log(`[server] Running at http://localhost:${appConfig.port}`);
  });

  let isShuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    stopMediaCleanup();
    stopViewCountJob();
    stopRentalRequestExpiryJob();
    stopDepositExpiryJob();
    stopContractExpiryJob();
    stopPaymentReminderJob();
    stopBillingJobs();
    stopMaintenanceReminderJob();
    stopListingJobs();
    stopPlatformJobs();
    stopSubscriptionJobs();
    stopNotificationDeliveryWorker();
    console.log(`[server] ${signal} received, shutting down gracefully...`);

    const forceExit = setTimeout(() => {
      console.error('[server] Graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    server.close((closeError) => {
      if (closeError) {
        console.error('[server] Failed to close HTTP server:', closeError);
        process.exit(1);
      }

      Promise.all([closeRedis(), closeDatabase()])
        .then(() => process.exit(0))
        .catch((error: unknown) => {
          console.error('[server] Failed to close infrastructure connections:', error);
          process.exit(1);
        });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

startServer().catch((error: unknown) => {
  console.error('[server] Failed to start:', error);
  process.exit(1);
});
