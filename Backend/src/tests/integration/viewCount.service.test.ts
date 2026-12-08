import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { redis, redisKey } from '../../config/redis';
import {
  flushHouseViewCounts,
  recordHouseView,
  startViewCountJob,
  stopViewCountJob,
} from '../../services/viewCount.service';
import { resetDatabase } from '../helpers/database';
import { createHouse, createUser } from '../helpers/factories';

const bufferKey = (houseId: number | string): string => redisKey(`view:buffer:${houseId}`);

const viewCountOf = async (houseId: number): Promise<number> => {
  const rows = await sequelize.query<{ viewCount: number }>(
    'SELECT viewCount FROM houses WHERE id = ?',
    { replacements: [houseId], type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.viewCount ?? 0);
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  stopViewCountJob();
  await sequelize.close();
});

describe('recordHouseView', () => {
  it('ignores bot user agents', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId);

    await recordHouseView(houseId, '1.2.3.4', 'Googlebot/2.1 (+http://www.google.com/bot.html)');

    expect(await redis.exists(bufferKey(houseId))).toBe(0);
  });

  it('buffers the first view and dedupes repeat visitors', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId);

    await recordHouseView(houseId, '1.2.3.4', 'Mozilla/5.0');
    expect(await redis.get(bufferKey(houseId))).toBe('1');

    await recordHouseView(houseId, '1.2.3.4', 'Mozilla/5.0');
    expect(await redis.get(bufferKey(houseId))).toBe('1');
  });
});

describe('flushHouseViewCounts', () => {
  it('increments the stored counter and returns the flushed total', async () => {
    const landlordId = await createUser(sequelize);
    const houseId = await createHouse(sequelize, landlordId);

    await redis.set(bufferKey(houseId), '3');

    expect(await flushHouseViewCounts()).toBe(3);
    expect(await viewCountOf(houseId)).toBe(3);
  });

  it('skips invalid counters and house ids', async () => {
    await redis.set(bufferKey('abc'), '5');
    await redis.set(bufferKey('0'), '5');
    await redis.set(bufferKey('999'), 'abc');
    await redis.set(bufferKey('998'), '0');
    await redis.set(bufferKey('997'), '-2');

    expect(await flushHouseViewCounts()).toBe(0);
  });

  it('starts the background job only once', () => {
    stopViewCountJob();
    startViewCountJob();
    startViewCountJob();
    stopViewCountJob();
    stopViewCountJob();
  });
});
