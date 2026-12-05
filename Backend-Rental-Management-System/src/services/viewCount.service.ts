import { createHash } from 'node:crypto';
import { env } from '../config/env';
import { redis, redisKey, scanRedisKeys } from '../config/redis';
import { House } from '../models';

const BOT_PATTERN =
  /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|headlesschrome|phantomjs|python-requests|curl\/|wget\//i;

const BUFFER_PREFIX = 'view:buffer:';
const DEDUPE_PREFIX = 'view:dedupe:';

const isReady = (): boolean => redis.status === 'ready';

const hashVisitor = (ip: string, userAgent: string): string =>
  createHash('sha256').update(`${ip}\n${userAgent}`).digest('hex');

export const recordHouseView = async (
  houseId: number,
  ip: string,
  userAgent: string,
): Promise<void> => {
  if (!isReady() || BOT_PATTERN.test(userAgent)) {
    return;
  }

  const visitor = hashVisitor(ip, userAgent);
  const dedupeKey = redisKey(`${DEDUPE_PREFIX}${houseId}:${visitor}`);

  try {
    const firstView = await redis.set(
      dedupeKey,
      '1',
      'EX',
      env.viewCount.dedupeTtlSeconds,
      'NX',
    );

    if (firstView === 'OK') {
      await redis.incr(redisKey(`${BUFFER_PREFIX}${houseId}`));
    }
  } catch {
    // View counting is best-effort and must never break a public page.
  }
};

export const flushHouseViewCounts = async (): Promise<number> => {
  if (!isReady()) {
    return 0;
  }

  const keys = await scanRedisKeys(`${BUFFER_PREFIX}*`);
  let flushed = 0;

  for (const key of keys) {
    const raw = await redis.getdel(key);
    if (raw === null) {
      continue;
    }

    const count = Number(raw);
    const houseId = Number(key.slice(key.lastIndexOf(BUFFER_PREFIX) + BUFFER_PREFIX.length));

    if (!Number.isInteger(count) || count <= 0 || !Number.isInteger(houseId) || houseId <= 0) {
      continue;
    }

    await House.increment('viewCount', { by: count, where: { id: houseId } });
    flushed += count;
  }

  return flushed;
};

let timer: NodeJS.Timeout | null = null;

export const startViewCountJob = (): void => {
  if (timer !== null) {
    return;
  }

  timer = setInterval(() => {
    flushHouseViewCounts().catch((error: unknown) => {
      console.error(
        '[view-count] Failed to flush buffered views:',
        error instanceof Error ? error.message : error,
      );
    });
  }, env.viewCount.flushIntervalMs);
  timer.unref();
};

export const stopViewCountJob = (): void => {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
};
