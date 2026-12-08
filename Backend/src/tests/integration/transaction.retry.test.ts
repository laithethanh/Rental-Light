import { QueryTypes } from 'sequelize';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { withTransactionRetry } from '../../utils/transaction';
import { resetDatabase } from '../helpers/database';

const mysqlError = (errno: number, message: string): Error =>
  Object.assign(new Error(message), { parent: { errno } });

const deadlockError = (): Error =>
  mysqlError(1213, 'Deadlock found when trying to get lock; try restarting transaction');

const lockWaitTimeoutError = (): Error =>
  mysqlError(1205, 'Lock wait timeout exceeded; try restarting transaction');

const countMarkers = async (): Promise<number> => {
  const rows = await sequelize.query<{ total: number }>(
    "SELECT COUNT(*) AS total FROM rate_limit_counters WHERE rateKey LIKE 'retry-marker-%'",
    { type: QueryTypes.SELECT },
  );

  return Number(rows[0]?.total);
};

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('withTransactionRetry', () => {
  it('retries a deadlock and returns the successful result', async () => {
    let attempts = 0;

    const result = await withTransactionRetry(async (transaction) => {
      attempts += 1;

      if (attempts < 3) {
        throw deadlockError();
      }

      await sequelize.query(
        "INSERT INTO rate_limit_counters (rateKey, hits, resetAt) VALUES ('retry-marker-success', 1, NOW())",
        { transaction },
      );

      return 'done';
    });

    expect(result).toBe('done');
    expect(attempts).toBe(3);
    expect(await countMarkers()).toBe(1);
  });

  it('rolls back writes from a failed attempt before retrying', async () => {
    let attempts = 0;
    let markersSeenOnRetry = -1;

    await withTransactionRetry(async (transaction) => {
      attempts += 1;

      if (attempts === 1) {
        await sequelize.query(
          "INSERT INTO rate_limit_counters (rateKey, hits, resetAt) VALUES ('retry-marker-abandoned', 1, NOW())",
          { transaction },
        );
        throw deadlockError();
      }

      const rows = await sequelize.query<{ total: number }>(
        "SELECT COUNT(*) AS total FROM rate_limit_counters WHERE rateKey = 'retry-marker-abandoned'",
        { transaction, type: QueryTypes.SELECT },
      );
      markersSeenOnRetry = Number(rows[0]?.total);
    });

    expect(attempts).toBe(2);
    expect(markersSeenOnRetry).toBe(0);
    expect(await countMarkers()).toBe(0);
  });

  it('treats lock wait timeout (1205) as retryable', async () => {
    let attempts = 0;

    await withTransactionRetry(async () => {
      attempts += 1;

      if (attempts === 1) {
        throw lockWaitTimeoutError();
      }
    });

    expect(attempts).toBe(2);
  });

  it('does not retry a non-retryable error and rolls back', async () => {
    let attempts = 0;

    await expect(
      withTransactionRetry(async (transaction) => {
        attempts += 1;
        await sequelize.query(
          "INSERT INTO rate_limit_counters (rateKey, hits, resetAt) VALUES ('retry-marker-unique', 1, NOW())",
          { transaction },
        );
        throw mysqlError(1062, 'Duplicate entry');
      }),
    ).rejects.toThrow('Duplicate entry');

    expect(attempts).toBe(1);
    expect(await countMarkers()).toBe(0);
  });

  it('rethrows the lock error after maxAttempts', async () => {
    let attempts = 0;

    await expect(
      withTransactionRetry(
        async () => {
          attempts += 1;
          throw deadlockError();
        },
        { maxAttempts: 2 },
      ),
    ).rejects.toThrow('Deadlock found');

    expect(attempts).toBe(2);
  });

  it('does not retry when maxAttempts is 1', async () => {
    let attempts = 0;

    await expect(
      withTransactionRetry(
        async () => {
          attempts += 1;
          throw deadlockError();
        },
        { maxAttempts: 1 },
      ),
    ).rejects.toThrow('Deadlock found');

    expect(attempts).toBe(1);
  });

  it('commits the successful attempt so other connections can see it', async () => {
    await withTransactionRetry(async (transaction) => {
      await sequelize.query(
        "INSERT INTO rate_limit_counters (rateKey, hits, resetAt) VALUES ('retry-marker-committed', 1, NOW())",
        { transaction },
      );
    });

    const rows = await sequelize.query<{ total: number }>(
      "SELECT COUNT(*) AS total FROM rate_limit_counters WHERE rateKey = 'retry-marker-committed'",
      { type: QueryTypes.SELECT },
    );

    expect(Number(rows[0]?.total)).toBe(1);
  });
});
