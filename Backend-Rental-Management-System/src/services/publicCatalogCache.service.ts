import { env } from '../config/env';
import { redis, redisKey } from '../config/redis';

const VERSION_KEY = 'public:catalog:version';

const isReady = (): boolean => redis.status === 'ready';

export const getPublicCatalogVersion = async (): Promise<string> => {
  if (!isReady()) {
    return '0';
  }

  try {
    const version = await redis.get(redisKey(VERSION_KEY));
    if (version !== null) {
      return version;
    }

    await redis.set(redisKey(VERSION_KEY), '1', 'NX');
    return (await redis.get(redisKey(VERSION_KEY))) ?? '1';
  } catch {
    return '0';
  }
};

export const bumpPublicCatalogCache = async (): Promise<void> => {
  if (!isReady()) {
    return;
  }

  try {
    await redis.incr(redisKey(VERSION_KEY));
  } catch {
    // Public pages must keep serving from the database if Redis is unavailable.
  }
};

export const getOrSetPublicCache = async <T>(
  key: string,
  load: () => Promise<T>,
): Promise<T> => {
  if (!isReady()) {
    return load();
  }

  const version = await getPublicCatalogVersion();
  const fullKey = redisKey(`public:cache:v${version}:${key}`);

  let cached: string | null = null;
  try {
    cached = await redis.get(fullKey);
  } catch {
    return load();
  }

  if (cached !== null) {
    try {
      return JSON.parse(cached) as T;
    } catch {
      await redis.del(fullKey).catch(() => undefined);
    }
  }

  const value = await load();

  try {
    await redis.set(fullKey, JSON.stringify(value), 'EX', env.public.cacheTtlSeconds);
  } catch {
    // Ignore cache write failures.
  }

  return value;
};
