import type { Request, Response } from 'express';
import { checkDatabaseHealth } from '../config/database';
import { checkRedisHealth } from '../config/redis';

export const getHealth = async (_req: Request, res: Response): Promise<void> => {
  const [database, redis] = await Promise.all([checkDatabaseHealth(), checkRedisHealth()]);
  const isHealthy = database.status === 'up' && redis.status === 'up';

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {
      database: {
        status: database.status,
        latencyMs: database.latencyMs,
      },
      redis: {
        status: redis.status,
        latencyMs: redis.latencyMs,
      },
    },
  });
};
