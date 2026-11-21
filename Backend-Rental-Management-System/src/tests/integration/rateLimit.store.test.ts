import type { Options } from 'express-rate-limit';
import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { SequelizeRateLimitStore } from '../../services/rateLimit.store';
import { resetDatabase } from '../helpers/database';

const WINDOW_MS = 60_000;

const createStore = (): SequelizeRateLimitStore => {
  const store = new SequelizeRateLimitStore();
  store.init({ windowMs: WINDOW_MS } as Options);
  return store;
};

const readCounter = async (
  key: string,
): Promise<{ hits: number; resetAt: Date } | undefined> => {
  const rows = await sequelize.query<{ hits: number; resetAt: Date }>(
    'SELECT hits, resetAt FROM rate_limit_counters WHERE rateKey = ?',
    { replacements: [key], type: QueryTypes.SELECT },
  );

  return rows[0];
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('SequelizeRateLimitStore', () => {
  it('creates a counter on the first increment', async () => {
    const store = createStore();
    const before = Date.now();

    const info = await store.increment('ip:1.2.3.4');

    expect(info.totalHits).toBe(1);
    expect(info.resetTime).toBeInstanceOf(Date);
    expect(info.resetTime?.getTime()).toBeGreaterThanOrEqual(before + WINDOW_MS - 1000);

    const row = await readCounter('ip:1.2.3.4');
    expect(Number(row?.hits)).toBe(1);
  });

  it('increments an existing counter without moving its reset time', async () => {
    const store = createStore();
    const first = await store.increment('ip:5.6.7.8');
    const second = await store.increment('ip:5.6.7.8');

    expect(second.totalHits).toBe(2);
    expect(second.resetTime?.getTime()).toBe(first.resetTime?.getTime());
  });

  it('starts a new window when the previous one expired', async () => {
    await sequelize.query(
      `INSERT INTO rate_limit_counters (rateKey, hits, resetAt)
       VALUES (?, 7, DATE_SUB(NOW(), INTERVAL 1 MINUTE))`,
      { replacements: ['ip:expired'] },
    );

    const store = createStore();
    const info = await store.increment('ip:expired');

    expect(info.totalHits).toBe(1);
    expect(info.resetTime?.getTime()).toBeGreaterThan(Date.now());

    const row = await readCounter('ip:expired');
    expect(Number(row?.hits)).toBe(1);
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

    const row = await readCounter('ip:concurrent');
    expect(Number(row?.hits)).toBe(10);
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

    const row = await readCounter('ip:cold-start');
    expect(Number(row?.hits)).toBe(9);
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
