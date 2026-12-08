import type { Options } from 'express-rate-limit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fakeRedis = vi.hoisted(() => ({ entries: new Map<string, { hits: number; expiresAt: number }>() }));

vi.mock('../../config/redis', () => ({
  redisKey: (key: string) => `test:${key}`,
  redis: {
    eval: vi.fn(async (script: string, _keyCount: number, key: string, arg?: string) => {
      const current = fakeRedis.entries.get(key);
      if (script.includes("'PX', ARGV[1]")) {
        const now = Date.now();
        const ttl = Number(arg);
        const entry = current && current.expiresAt > now
          ? { ...current, hits: current.hits + 1 }
          : { hits: 1, expiresAt: now + ttl };
        fakeRedis.entries.set(key, entry);
        return [String(entry.hits), Math.max(0, entry.expiresAt - now)];
      }
      if (script.includes("'DECR'")) {
        const entry = fakeRedis.entries.get(key);
        if (entry !== undefined) entry.hits = Math.max(0, entry.hits - 1);
        return entry?.hits ?? 0;
      }
      throw new Error('Unexpected Redis Lua script');
    }),
    get: vi.fn(async (key: string) => {
      const entry = fakeRedis.entries.get(key);
      return entry !== undefined && entry.expiresAt > Date.now() ? String(entry.hits) : null;
    }),
    pttl: vi.fn(async (key: string) => {
      const entry = fakeRedis.entries.get(key);
      return entry === undefined ? -2 : Math.max(0, entry.expiresAt - Date.now());
    }),
    del: vi.fn(async (...keys: string[]) => {
      let count = 0;
      for (const key of keys) count += Number(fakeRedis.entries.delete(key));
      return count;
    }),
  },
  scanRedisKeys: vi.fn(async (pattern: string) => {
    const prefix = `test:${pattern.replace('*', '')}`;
    return [...fakeRedis.entries.keys()].filter((key) => key.startsWith(prefix));
  }),
}));

import { RedisRateLimitStore } from '../../services/rateLimit.store';
import { redis } from '../../config/redis';

const WINDOW_MS = 60_000;

const createStore = (): RedisRateLimitStore => {
  const store = new RedisRateLimitStore();
  store.init({ windowMs: WINDOW_MS } as Options);
  return store;
};

beforeEach(() => fakeRedis.entries.clear());

describe('RedisRateLimitStore', () => {
  it('creates a counter on the first increment', async () => {
    const store = createStore();
    const before = Date.now();

    const info = await store.increment('ip:1.2.3.4');

    expect(info.totalHits).toBe(1);
    expect(info.resetTime).toBeInstanceOf(Date);
    expect(info.resetTime?.getTime()).toBeGreaterThanOrEqual(before + WINDOW_MS - 1000);

    expect((await store.get('ip:1.2.3.4'))?.totalHits).toBe(1);
  });

  it('increments an existing counter without moving its reset time', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const store = createStore();
    const first = await store.increment('ip:5.6.7.8');
    const second = await store.increment('ip:5.6.7.8');

    expect(second.totalHits).toBe(2);
    expect(second.resetTime?.getTime()).toBe(first.resetTime?.getTime());
  });

  it('rejects invalid counter values returned by Redis', async () => {
    const store = createStore();
    vi.mocked(redis.eval).mockResolvedValueOnce(['not-a-number', 1000] as never);
    await expect(store.increment('ip:invalid-hits')).rejects.toThrow(
      'Redis returned an invalid rate-limit counter',
    );

    vi.mocked(redis.eval).mockResolvedValueOnce(['1', -1] as never);
    await expect(store.increment('ip:invalid-ttl')).rejects.toThrow(
      'Redis returned an invalid rate-limit counter',
    );
  });

  it('returns undefined when Redis has a counter but its TTL has expired', async () => {
    const store = createStore();
    vi.mocked(redis.get).mockResolvedValueOnce('3');
    vi.mocked(redis.pttl).mockResolvedValueOnce(0);

    await expect(store.get('ip:expired-ttl')).resolves.toBeUndefined();
  });

  it('starts a new window when the previous one expired', async () => {
    fakeRedis.entries.set('test:rms:rate-limit:ip:expired', {
      hits: 7,
      expiresAt: Date.now() - 1,
    });

    const store = createStore();
    const info = await store.increment('ip:expired');

    expect(info.totalHits).toBe(1);
    expect(info.resetTime?.getTime()).toBeGreaterThan(Date.now());

    expect((await store.get('ip:expired'))?.totalHits).toBe(1);
  });

  it('serializes concurrent increments from multiple store instances', async () => {
    const firstInstance = createStore();
    const secondInstance = createStore();
    await firstInstance.increment('ip:concurrent');

    const results = await Promise.all(
      Array.from({ length: 9 }, (_, index) =>
        index % 2 === 0
          ? firstInstance.increment('ip:concurrent')
          : secondInstance.increment('ip:concurrent'),
      ),
    );

    const totals = results.map((result) => result.totalHits).sort((a, b) => a - b);
    expect(totals).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);

    expect((await firstInstance.get('ip:concurrent'))?.totalHits).toBe(10);
  });

  it('serializes concurrent first increments on a cold key', async () => {
    const firstInstance = createStore();
    const secondInstance = createStore();

    const results = await Promise.all(
      Array.from({ length: 9 }, (_, index) =>
        index % 2 === 0
          ? firstInstance.increment('ip:cold-start')
          : secondInstance.increment('ip:cold-start'),
      ),
    );

    const totals = results.map((result) => result.totalHits).sort((a, b) => a - b);
    expect(totals).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    expect((await firstInstance.get('ip:cold-start'))?.totalHits).toBe(9);
  });

  it('keeps counters for different keys independent', async () => {
    const store = createStore();
    await store.increment('ip:a');
    await store.increment('ip:a');
    await store.increment('ip:b');

    expect((await store.get('ip:a'))?.totalHits).toBe(2);
    expect((await store.get('ip:b'))?.totalHits).toBe(1);
  });

  it('decrements but never below zero', async () => {
    const store = createStore();
    await store.increment('ip:decrement');
    await store.increment('ip:decrement');

    await store.decrement('ip:decrement');
    expect((await store.get('ip:decrement'))?.totalHits).toBe(1);

    await store.decrement('ip:decrement');
    await store.decrement('ip:decrement');
    expect((await store.get('ip:decrement'))?.totalHits).toBe(0);
  });

  it('resets a single key', async () => {
    const store = createStore();
    await store.increment('ip:reset-one');
    await store.increment('ip:keep');

    await store.resetKey('ip:reset-one');

    expect(await store.get('ip:reset-one')).toBeUndefined();
    expect((await store.get('ip:keep'))?.totalHits).toBe(1);
  });

  it('resets every key', async () => {
    const store = createStore();
    await store.increment('ip:one');
    await store.increment('ip:two');

    await store.resetAll();

    expect(await store.get('ip:one')).toBeUndefined();
    expect(await store.get('ip:two')).toBeUndefined();
  });

  it('returns undefined for an unknown key', async () => {
    const store = createStore();

    expect(await store.get('ip:missing')).toBeUndefined();
  });
});
