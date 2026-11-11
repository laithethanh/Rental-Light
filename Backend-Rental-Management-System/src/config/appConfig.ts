import { env } from './env';

export const appConfig = {
  port: env.port,
  corsOrigin: env.corsOrigin,
  jsonLimit: env.jsonLimit,
  trustProxy: env.trustProxy,
} as const;
