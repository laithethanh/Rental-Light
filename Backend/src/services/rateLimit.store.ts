import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { redis, redisKey, scanRedisKeys } from '../config/redis';

const INCREMENT_SCRIPT = `
local ttl = redis.call('PTTL', KEYS[1])
if ttl <= 0 then
  redis.call('SET', KEYS[1], 1, 'PX', ARGV[1])
else
  redis.call('INCR', KEYS[1])
end
return { redis.call('GET', KEYS[1]), redis.call('PTTL', KEYS[1]) }
`;

const DECREMENT_SCRIPT = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
if current > 0 then
  return redis.call('DECR', KEYS[1])
end
return current
`;

/**
 * Distributed express-rate-limit store. Lua scripts keep increment/expiry atomic
 * across all backend instances and Redis automatically removes expired counters.
 */
export class RedisRateLimitStore implements Store {
  private windowMs = 60_000;

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const windowMs = Math.max(1, Math.ceil(this.windowMs));
    const result = (await redis.eval(
      INCREMENT_SCRIPT,
      1,
      redisKey(`rate-limit:${key}`),
      String(windowMs),
    )) as [string, number];

    const totalHits = Number(result[0]);
    const ttlMs = Number(result[1]);

    if (!Number.isFinite(totalHits) || !Number.isFinite(ttlMs) || ttlMs < 0) {
      throw new Error('Redis returned an invalid rate-limit counter');
    }

    return { totalHits, resetTime: new Date(Date.now() + ttlMs) };
  }

  async decrement(key: string): Promise<void> {
    await redis.eval(DECREMENT_SCRIPT, 1, redisKey(`rate-limit:${key}`));
  }

  async resetKey(key: string): Promise<void> {
    await redis.del(redisKey(`rate-limit:${key}`));
  }

  async resetAll(): Promise<void> {
    const keys = await scanRedisKeys('rate-limit:*');
    for (let offset = 0; offset < keys.length; offset += 500) {
      const batch = keys.slice(offset, offset + 500);
      if (batch.length > 0) await redis.del(...batch);
    }
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const redisKeyForCounter = redisKey(`rate-limit:${key}`);
    const [hits, ttlMs] = await Promise.all([
      redis.get(redisKeyForCounter),
      redis.pttl(redisKeyForCounter),
    ]);

    if (hits === null || ttlMs <= 0) {
      return undefined;
    }

    return { totalHits: Number(hits), resetTime: new Date(Date.now() + ttlMs) };
  }
}

