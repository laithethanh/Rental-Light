import Redis from 'ioredis';
import { env } from './env';

export const redis = new Redis(env.redis.url, {
  lazyConnect: true,
  connectTimeout: env.redis.connectTimeoutMs,
  enableReadyCheck: true,
  maxRetriesPerRequest: 2,
  retryStrategy: (attempt) => Math.min(attempt * 250, 5_000),
});

redis.on('error', (error: Error) => {
  // Do not log the Redis URL; it may contain credentials.
  console.error('[redis] Connection error:', error.message);
});

export const redisKey = (key: string): string => `${env.redis.keyPrefix}${key}`;

export const connectRedis = async (): Promise<void> => {
  if (redis.status === 'wait') {
    await redis.connect();
  } else if (redis.status !== 'ready') {
    throw new Error(`Redis is not ready (status: ${redis.status})`);
  }

  await redis.ping();
  console.log('[redis] Connected');
};

export interface RedisHealth {
  status: 'up' | 'down';
  latencyMs: number;
  error?: string;
}

export const checkRedisHealth = async (): Promise<RedisHealth> => {
  const startedAt = process.hrtime.bigint();

  try {
    await redis.ping();
    return {
      status: 'up',
      latencyMs: Math.round((Number(process.hrtime.bigint() - startedAt) / 1_000_000) * 100) / 100,
    };
  } catch {
    return {
      status: 'down',
      latencyMs: Math.round((Number(process.hrtime.bigint() - startedAt) / 1_000_000) * 100) / 100,
      error: 'Redis is unavailable',
    };
  }
};

export const scanRedisKeys = async (pattern: string): Promise<string[]> => {
  const keys: string[] = [];
  let cursor = '0';

  do {
    const [nextCursor, batch] = await redis.scan(
      cursor,
      'MATCH',
      redisKey(pattern),
      'COUNT',
      500,
    );
    keys.push(...batch);
    cursor = nextCursor;
  } while (cursor !== '0');

  return keys;
};

export const closeRedis = async (): Promise<void> => {
  if (redis.status === 'ready') {
    await redis.quit();
  } else if (redis.status !== 'end') {
    redis.disconnect();
  }

  console.log('[redis] Connection closed');
};
