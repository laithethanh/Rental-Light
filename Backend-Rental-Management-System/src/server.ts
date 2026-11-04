import { createApp } from './app';
import { appConfig } from './config/appConfig';

const app = createApp();

const server = app.listen(appConfig.port, () => {
  console.log(`Server running at http://localhost:${appConfig.port}`);
});

const shutdown = (signal: string): void => {
  console.log(`${signal} received, shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
