import { describe, expect, it } from 'vitest';
import { createAccessSnapshotCache } from '../../services/rbac.cache';

describe('RBAC cache', () => {
  it('cache loads once within ttl and reloads after expiry', async () => {
    let now = 1_000;
    let calls = 0;
    const cache = createAccessSnapshotCache(
      async (userId) => {
        calls += 1;
        return `snapshot-${userId}`;
      },
      { ttlMs: 100, now: () => now },
    );

    expect(await cache.get(5)).toBe('snapshot-5');
    expect(await cache.get(5)).toBe('snapshot-5');
    expect(calls).toBe(1);

    now = 1_101;
    expect(await cache.get(5)).toBe('snapshot-5');
    expect(calls).toBe(2);
  });

  it('invalidate removes a single user and clear removes all users', async () => {
    let calls = 0;
    const cache = createAccessSnapshotCache(
      async (userId) => {
        calls += 1;
        return `snapshot-${userId}`;
      },
      { ttlMs: 60_000 },
    );

    await cache.get(1);
    await cache.get(2);
    expect(calls).toBe(2);

    cache.invalidate(1);
    await cache.get(1);
    await cache.get(2);
    expect(calls).toBe(3);

    cache.clear();
    await cache.get(1);
    await cache.get(2);
    expect(calls).toBe(5);
  });

  it('concurrent requests share one loader promise', async () => {
    let calls = 0;
    let release: (value: string) => void = () => undefined;
    const cache = createAccessSnapshotCache(
      (_userId) => {
        calls += 1;
        return new Promise<string>((resolve) => {
          release = resolve;
        });
      },
      { ttlMs: 60_000 },
    );

    const first = cache.get(1);
    const second = cache.get(1);
    release('done');

    expect(await first).toBe('done');
    expect(await second).toBe('done');
    expect(calls).toBe(1);
  });

  it('failed load is not cached', async () => {
    let calls = 0;
    const cache = createAccessSnapshotCache(
      async () => {
        calls += 1;
        if (calls === 1) {
          throw new Error('database down');
        }
        return 'ok';
      },
      { ttlMs: 60_000 },
    );

    await expect(cache.get(1)).rejects.toThrow(/database down/);
    expect(await cache.get(1)).toBe('ok');
    expect(calls).toBe(2);
  });
});
