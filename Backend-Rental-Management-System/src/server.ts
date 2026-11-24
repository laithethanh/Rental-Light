import type { Server } from 'node:http';
import './models';
import { createApp } from './app';
import { appConfig } from './config/appConfig';
import { closeDatabase, connectDatabase } from './config/database';
import { startMediaCleanup, stopMediaCleanup } from './services/media/media.cleanup';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const startServer = async (): Promise<void> => {
  await connectDatabase();
  startMediaCleanup();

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

      closeDatabase()
        .then(() => process.exit(0))
        .catch((error: unknown) => {
          console.error('[server] Failed to close database pool:', error);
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
