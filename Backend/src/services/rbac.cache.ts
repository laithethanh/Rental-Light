import { redis, redisKey, scanRedisKeys } from '../config/redis';

export interface AccessSnapshotCache<T> {
  get(userId: number): Promise<T>;
  invalidate(userId: number): Promise<void>;
  clear(): Promise<void>;
}

export interface AccessSnapshotCacheOptions {
  ttlSeconds: number;
}

const VERSION_TTL_SECONDS = 24 * 60 * 60;

/** Shared, process-independent RBAC cache. Redis manages expiration via TTL. */
export const createAccessSnapshotCache = <T>(
  loader: (userId: number) => Promise<T>,
  options: AccessSnapshotCacheOptions,
): AccessSnapshotCache<T> => {
  const keyFor = (userId: number): string => redisKey(`rbac:access:${userId}`);
  const userVersionKeyFor = (userId: number): string => redisKey(`rbac:version:user:${userId}`);
  const globalVersionKey = redisKey('rbac:version:global');
  const inFlight = new Map<
    number,
    { userVersion: string; globalVersion: string; promise: Promise<T> }
  >();

  const setIfVersionUnchangedScript = `
local userVersion = redis.call('GET', KEYS[1]) or '0'
local globalVersion = redis.call('GET', KEYS[2]) or '0'
if userVersion ~= ARGV[1] or globalVersion ~= ARGV[2] then
  return 0
end
redis.call('SET', KEYS[3], ARGV[3], 'EX', ARGV[4])
return 1
`;

  return {
    async get(userId: number): Promise<T> {
      const key = keyFor(userId);
      const userVersionKey = userVersionKeyFor(userId);
      const [userVersion, currentGlobalVersion, cached] = await redis.mget(
        userVersionKey,
        globalVersionKey,
        key,
      );
      const expectedUserVersion = userVersion ?? '0';
      const expectedGlobalVersion = currentGlobalVersion ?? '0';

      const pending = inFlight.get(userId);
      if (pending !== undefined) {
        if (
          pending.userVersion === expectedUserVersion &&
          pending.globalVersion === expectedGlobalVersion
        ) {
          return pending.promise;
        }
        inFlight.delete(userId);
      }

      if (cached !== null) {
        try {
          const entry = JSON.parse(cached) as {
            userVersion?: unknown;
            globalVersion?: unknown;
            snapshot?: T;
          };
          if (
            entry.userVersion === expectedUserVersion &&
            entry.globalVersion === expectedGlobalVersion &&
            Object.hasOwn(entry, 'snapshot')
          ) {
            return entry.snapshot as T;
          }
        } catch {
          // A corrupt entry is ignored so the database remains authoritative.
          await redis.del(key);
        }
      }

      const loading = loader(userId).then(async (snapshot) => {
        const entry = JSON.stringify({
          userVersion: expectedUserVersion,
          globalVersion: expectedGlobalVersion,
          snapshot,
        });
        await redis.eval(
          setIfVersionUnchangedScript,
          3,
          userVersionKey,
          globalVersionKey,
          key,
          expectedUserVersion,
          expectedGlobalVersion,
          entry,
          String(options.ttlSeconds),
        );
        return snapshot;
      });
      inFlight.set(userId, {
        userVersion: expectedUserVersion,
        globalVersion: expectedGlobalVersion,
        promise: loading,
      });
      try {
        return await loading;
      } finally {
        if (inFlight.get(userId)?.promise === loading) inFlight.delete(userId);
      }
    },

    async invalidate(userId: number): Promise<void> {
      inFlight.delete(userId);
      await redis.incr(userVersionKeyFor(userId));
      await redis.expire(userVersionKeyFor(userId), VERSION_TTL_SECONDS);
      await redis.del(keyFor(userId));
    },

    async clear(): Promise<void> {
      inFlight.clear();
      await redis.incr(globalVersionKey);
      await redis.expire(globalVersionKey, VERSION_TTL_SECONDS);
      const keys = await scanRedisKeys('rbac:access:*');

      for (let offset = 0; offset < keys.length; offset += 500) {
        const batch = keys.slice(offset, offset + 500);
        if (batch.length > 0) await redis.del(...batch);
      }
    },
  };
};
