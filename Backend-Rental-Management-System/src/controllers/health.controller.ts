import type { Request, Response } from 'express';
import { checkDatabaseHealth } from '../config/database';

export const getHealth = async (_req: Request, res: Response): Promise<void> => {
  const database = await checkDatabaseHealth();
  const isHealthy = database.status === 'up';

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {
      database: {
        status: database.status,
        latencyMs: database.latencyMs,
      },
    },
  });
};
