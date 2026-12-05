import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  redis: {
    status: 'ready',
    get: vi.fn(),
    set: vi.fn(),
    incr: vi.fn(),
    del: vi.fn(),
  },
}));

vi.mock('../../config/redis', () => ({
  redis: mocks.redis,
  redisKey: (key: string) => `test:${key}`,
}));

vi.mock('../../config/env', () => ({
  env: { public: { cacheTtlSeconds: 60 } },
}));

import {
  bumpPublicCatalogCache,
  getOrSetPublicCache,
  getPublicCatalogVersion,
} from '../../services/publicCatalogCache.service';

beforeEach(() => {
  mocks.redis.status = 'ready';
  mocks.redis.get.mockReset();
  mocks.redis.set.mockReset();
  mocks.redis.incr.mockReset();
  mocks.redis.del.mockReset();
  mocks.redis.set.mockResolvedValue('OK');
  mocks.redis.incr.mockResolvedValue(1);
  mocks.redis.del.mockResolvedValue(1);
});

describe('public catalog cache version', () => {
  it('returns zero and skips Redis when the client is not ready', async () => {
    mocks.redis.status = 'connecting';

    await expect(getPublicCatalogVersion()).resolves.toBe('0');
    expect(mocks.redis.get).not.toHaveBeenCalled();
  });

  it('returns an existing version', async () => {
    mocks.redis.get.mockResolvedValue('5');

    await expect(getPublicCatalogVersion()).resolves.toBe('5');
  });

  it('initializes the version key with NX when it does not exist', async () => {
    mocks.redis.get.mockResolvedValueOnce(null).mockResolvedValueOnce('1');

    await expect(getPublicCatalogVersion()).resolves.toBe('1');
    expect(mocks.redis.set).toHaveBeenCalledWith('test:public:catalog:version', '1', 'NX');
  });

  it('falls back to zero when Redis reads fail', async () => {
    mocks.redis.get.mockRejectedValue(new Error('down'));

    await expect(getPublicCatalogVersion()).resolves.toBe('0');
  });
});

describe('public catalog cache bump', () => {
  it('does nothing when Redis is not ready', async () => {
    mocks.redis.status = 'connecting';

    await bumpPublicCatalogCache();
    expect(mocks.redis.incr).not.toHaveBeenCalled();
  });

  it('increments the version and swallows Redis errors', async () => {
    await bumpPublicCatalogCache();
    expect(mocks.redis.incr).toHaveBeenCalledWith('test:public:catalog:version');

    mocks.redis.incr.mockRejectedValueOnce(new Error('down'));
    await expect(bumpPublicCatalogCache()).resolves.toBeUndefined();
  });
});

describe('getOrSetPublicCache', () => {
  it('loads directly when Redis is not ready', async () => {
    mocks.redis.status = 'connecting';
    const load = vi.fn().mockResolvedValue({ value: 1 });

    await expect(getOrSetPublicCache('key', load)).resolves.toEqual({ value: 1 });
    expect(load).toHaveBeenCalledOnce();
    expect(mocks.redis.get).not.toHaveBeenCalled();
  });

  it('returns a cached value without loading', async () => {
    mocks.redis.get.mockResolvedValueOnce('5').mockResolvedValueOnce('{"value":2}');
    const load = vi.fn();

    await expect(getOrSetPublicCache('key', load)).resolves.toEqual({ value: 2 });
    expect(load).not.toHaveBeenCalled();
  });

  it('loads and stores a missing value with the configured TTL', async () => {
    mocks.redis.get.mockResolvedValueOnce('5').mockResolvedValueOnce(null);
    const load = vi.fn().mockResolvedValue({ value: 3 });

    await expect(getOrSetPublicCache('key', load)).resolves.toEqual({ value: 3 });
    expect(mocks.redis.set).toHaveBeenCalledWith(
      'test:public:cache:v5:key',
      '{"value":3}',
      'EX',
      60,
    );
  });

  it('drops a corrupt cache entry before loading again', async () => {
    mocks.redis.get.mockResolvedValueOnce('5').mockResolvedValueOnce('{bad json');
    const load = vi.fn().mockResolvedValue({ value: 4 });

    await expect(getOrSetPublicCache('key', load)).resolves.toEqual({ value: 4 });
    expect(mocks.redis.del).toHaveBeenCalledWith('test:public:cache:v5:key');
    expect(load).toHaveBeenCalledOnce();
  });

  it('survives a failing cache read and delete', async () => {
    mocks.redis.get.mockResolvedValueOnce('5').mockRejectedValueOnce(new Error('read'));
    const load = vi.fn().mockResolvedValue({ value: 5 });

    await expect(getOrSetPublicCache('key', load)).resolves.toEqual({ value: 5 });

    mocks.redis.get.mockReset();
    mocks.redis.get.mockResolvedValueOnce('5').mockResolvedValueOnce('{bad json');
    mocks.redis.del.mockRejectedValueOnce(new Error('delete'));

    await expect(getOrSetPublicCache('key', load)).resolves.toEqual({ value: 5 });
  });

  it('still returns the value when the cache write fails', async () => {
    mocks.redis.get.mockResolvedValueOnce('5').mockResolvedValueOnce(null);
    mocks.redis.set.mockRejectedValueOnce(new Error('write'));

    await expect(getOrSetPublicCache('key', async () => ({ value: 6 }))).resolves.toEqual({
      value: 6,
    });
  });
});
