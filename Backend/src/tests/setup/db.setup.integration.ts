import { afterAll } from 'vitest';

import { loadTestDatabaseState } from './load-db-state';

loadTestDatabaseState('integration');

afterAll(async () => {
  const { closeRedis } = await import('../../config/redis.js');
  await closeRedis();
});
