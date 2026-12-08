import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  entries: new Map<string, string>(),
  versions: new Map<string, string>(),
}));

vi.mock('../../config/redis', () => ({
  redisKey: (key: string) => `test:${key}`,
  redis: {
    mget: vi.fn(async (...keys: string[]) =>
      keys.map((key) => state.versions.get(key) ?? state.entries.get(key) ?? null),
    ),
    incr: vi.fn(async (key: string) => {
      const next = Number(state.versions.get(key) ?? '0') + 1;
      state.versions.set(key, String(next));
      return next;
    }),
    expire: vi.fn(async () => 1),
    eval: vi.fn(async (
      _script: string,
      _keyCount: number,
      userVersionKey: string,
      globalVersionKey: string,
      cacheKey: string,
      expectedUserVersion: string,
      expectedGlobalVersion: string,
      entry: string,
    ) => {
      const userVersion = state.versions.get(userVersionKey) ?? '0';
      const globalVersion = state.versions.get(globalVersionKey) ?? '0';
      if (userVersion !== expectedUserVersion || globalVersion !== expectedGlobalVersion) {
        return 0;
      }
      state.entries.set(cacheKey, entry);
      return 1;
    }),
    del: vi.fn(async (...keys: string[]) => {
      let deleted = 0;
      for (const key of keys) deleted += Number(state.entries.delete(key));
      return deleted;
    }),
  },
  scanRedisKeys: vi.fn(async (pattern: string) => {
    const prefix = `test:${pattern.replace('*', '')}`;
    return [...state.entries.keys()].filter((key) => key.startsWith(prefix));
  }),
}));

import { createAccessSnapshotCache } from '../../services/rbac.cache';

describe('Redis RBAC cache', () => {
  beforeEach(() => {
    state.entries.clear();
    state.versions.clear();
  });

  it('loads once and reuses the shared serialized snapshot', async () => {
    let calls = 0;
    const cache = createAccessSnapshotCache(
      async (userId) => {
        calls += 1;
        return { userId, roles: ['tenant'] };
      },
      { ttlSeconds: 60 },
    );

    expect(await cache.get(5)).toEqual({ userId: 5, roles: ['tenant'] });
    expect(await cache.get(5)).toEqual({ userId: 5, roles: ['tenant'] });
    expect(calls).toBe(1);
  });

  it('invalidates a single user and clears every snapshot', async () => {
    let calls = 0;
    const cache = createAccessSnapshotCache(
      async (userId) => {
        calls += 1;
        return `snapshot-${userId}`;
      },
      { ttlSeconds: 60 },
    );

    await cache.get(1);
    await cache.get(2);
    await cache.invalidate(1);
    await cache.get(1);
    await cache.get(2);
    expect(calls).toBe(3);

    await cache.clear();
    await cache.get(1);
    await cache.get(2);
    expect(calls).toBe(5);
  });

  it('coalesces concurrent loads within one backend process', async () => {
    let calls = 0;
    let release: (value: string) => void = () => undefined;
    const cache = createAccessSnapshotCache(
      () => {
        calls += 1;
        return new Promise<string>((resolve) => {
          release = resolve;
        });
      },
      { ttlSeconds: 60 },
    );

    const first = cache.get(1);
    const second = cache.get(1);
    await Promise.resolve();
    release('done');

    expect(await first).toBe('done');
    expect(await second).toBe('done');
    expect(calls).toBe(1);
  });

  it('does not cache a failed database load', async () => {
    let calls = 0;
    const cache = createAccessSnapshotCache(
      async () => {
        calls += 1;
        if (calls === 1) throw new Error('database down');
        return 'ok';
      },
      { ttlSeconds: 60 },
    );

    await expect(cache.get(1)).rejects.toThrow(/database down/);
    expect(await cache.get(1)).toBe('ok');
    expect(calls).toBe(2);
  });

  it('prevents an in-flight stale read from repopulating cache after another instance invalidates it', async () => {
    let releaseOldLoad: (value: string) => void = () => undefined;
    let calls = 0;
    const firstInstance = createAccessSnapshotCache(
      () => {
        calls += 1;
        if (calls === 1) {
          return new Promise<string>((resolve) => {
            releaseOldLoad = resolve;
          });
        }
        return Promise.resolve('fresh-snapshot');
      },
      { ttlSeconds: 60 },
    );
    const secondInstance = createAccessSnapshotCache(
      async () => 'second-instance-snapshot',
      { ttlSeconds: 60 },
    );

    const staleRequest = firstInstance.get(42);
    await Promise.resolve();
    await secondInstance.invalidate(42);
    releaseOldLoad('stale-snapshot');
    expect(await staleRequest).toBe('stale-snapshot');

    expect(await firstInstance.get(42)).toBe('fresh-snapshot');
    expect(calls).toBe(2);
  });
});
