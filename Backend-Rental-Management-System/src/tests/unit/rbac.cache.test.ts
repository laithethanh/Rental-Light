import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createAccessSnapshotCache } from '../../services/rbac.cache';

test('cache loads once within ttl and reloads after expiry', async () => {
  let now = 1_000;
  let calls = 0;
  const cache = createAccessSnapshotCache(
    async (userId) => {
      calls += 1;
      return `snapshot-${userId}`;
    },
    { ttlMs: 100, now: () => now },
  );

  assert.equal(await cache.get(5), 'snapshot-5');
  assert.equal(await cache.get(5), 'snapshot-5');
  assert.equal(calls, 1);

  now = 1_101;
  assert.equal(await cache.get(5), 'snapshot-5');
  assert.equal(calls, 2);
});

test('invalidate removes a single user and clear removes all users', async () => {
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
  assert.equal(calls, 2);

  cache.invalidate(1);
  await cache.get(1);
  await cache.get(2);
  assert.equal(calls, 3);

  cache.clear();
  await cache.get(1);
  await cache.get(2);
  assert.equal(calls, 5);
});

test('concurrent requests share one loader promise', async () => {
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

  assert.equal(await first, 'done');
  assert.equal(await second, 'done');
  assert.equal(calls, 1);
});

test('failed load is not cached', async () => {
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

  await assert.rejects(cache.get(1), /database down/);
  assert.equal(await cache.get(1), 'ok');
  assert.equal(calls, 2);
});