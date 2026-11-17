import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../config/database';
import { withTransactionRetry } from '../utils/transaction';

interface CounterRow {
  hits: number | string;
  resetAt: Date | string;
}

const CLEANUP_EVERY = 500;

/**
 * Store dùng chung cho express-rate-limit, lưu trên MySQL để mọi instance
 * backend dùng cùng bộ đếm và không mất dữ liệu khi restart.
 */
export class SequelizeRateLimitStore implements Store {
  private windowMs = 60_000;
  private incrementCount = 0;

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const now = new Date();
    const windowResetAt = new Date(now.getTime() + this.windowMs);

    const result = await withTransactionRetry<ClientRateLimitInfo>(async (transaction) => {
      const rows = await sequelize.query<CounterRow>(
        'SELECT hits, resetAt FROM rate_limit_counters WHERE rateKey = ? FOR UPDATE',
        {
          replacements: [key],
          transaction,
          type: QueryTypes.SELECT,
        },
      );
      const current = rows[0];

      if (current === undefined) {
        await sequelize.query(
          'INSERT INTO rate_limit_counters (rateKey, hits, resetAt) VALUES (?, 1, ?)',
          { replacements: [key, windowResetAt], transaction },
        );

        return { totalHits: 1, resetTime: windowResetAt };
      }

      const currentResetAt = new Date(current.resetAt);
      const isExpired = currentResetAt.getTime() <= now.getTime();
      const totalHits = isExpired ? 1 : Number(current.hits) + 1;
      const resetTime = isExpired ? windowResetAt : currentResetAt;

      await sequelize.query(
        'UPDATE rate_limit_counters SET hits = ?, resetAt = ? WHERE rateKey = ?',
        { replacements: [totalHits, resetTime, key], transaction },
      );

      return { totalHits, resetTime };
    });

    this.maybeCleanup();

    return result;
  }

  async decrement(key: string): Promise<void> {
    await sequelize.query(
      'UPDATE rate_limit_counters SET hits = GREATEST(hits - 1, 0) WHERE rateKey = ?',
      { replacements: [key] },
    );
  }

  async resetKey(key: string): Promise<void> {
    await sequelize.query('DELETE FROM rate_limit_counters WHERE rateKey = ?', {
      replacements: [key],
    });
  }

  async resetAll(): Promise<void> {
    await sequelize.query('DELETE FROM rate_limit_counters');
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const rows = await sequelize.query<CounterRow>(
      'SELECT hits, resetAt FROM rate_limit_counters WHERE rateKey = ?',
      { replacements: [key], type: QueryTypes.SELECT },
    );
    const row = rows[0];

    if (row === undefined) {
      return undefined;
    }

    return { totalHits: Number(row.hits), resetTime: new Date(row.resetAt) };
  }

  private maybeCleanup(): void {
    this.incrementCount += 1;

    if (this.incrementCount % CLEANUP_EVERY !== 0) {
      return;
    }

    void sequelize
      .query('DELETE FROM rate_limit_counters WHERE resetAt < NOW() LIMIT 100')
      .catch(() => undefined);
  }
}
