import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../config/database';
import { withTransactionRetry } from '../utils/transaction';

interface CounterRow {
  hits: number | string;
  resetEpoch: number | string;
}

const CLEANUP_EVERY = 500;
const COUNTER_COLUMNS = 'hits, UNIX_TIMESTAMP(resetAt) AS resetEpoch';

const toResetTime = (epoch: number | string): Date => new Date(Number(epoch) * 1000);

/**
 * Store dùng chung cho express-rate-limit, lưu trên MySQL để mọi instance
 * backend dùng cùng bộ đếm và không mất dữ liệu khi restart.
 *
 * Thời điểm reset được tính bằng `NOW()` của MySQL và đọc lại bằng
 * `UNIX_TIMESTAMP()` để không phụ thuộc múi giờ của tiến trình Node so với
 * máy chủ (Sequelize escape `Date` trong raw query theo giờ địa phương).
 */
export class SequelizeRateLimitStore implements Store {
  private windowMs = 60_000;
  private incrementCount = 0;

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const windowSeconds = Math.max(1, Math.ceil(this.windowMs / 1000));

    const result = await withTransactionRetry<ClientRateLimitInfo>(async (transaction) => {
      // Single atomic upsert: a select-then-insert would let two instances both
      // see "no row" on a cold key and race into a duplicate-key error.
      await sequelize.query(
        `INSERT INTO rate_limit_counters (rateKey, hits, resetAt)
         VALUES (?, 1, DATE_ADD(NOW(), INTERVAL ? SECOND))
         ON DUPLICATE KEY UPDATE
           hits = IF(resetAt <= NOW(), 1, hits + 1),
           resetAt = IF(resetAt <= NOW(), DATE_ADD(NOW(), INTERVAL ? SECOND), resetAt)`,
        { replacements: [key, windowSeconds, windowSeconds], transaction },
      );

      const rows = await sequelize.query<CounterRow>(
        `SELECT ${COUNTER_COLUMNS} FROM rate_limit_counters WHERE rateKey = ?`,
        {
          replacements: [key],
          transaction,
          type: QueryTypes.SELECT,
        },
      );
      const row = rows[0];

      if (row === undefined) {
        throw new Error(`Rate limit counter for "${key}" was not persisted`);
      }

      return { totalHits: Number(row.hits), resetTime: toResetTime(row.resetEpoch) };
    });

    this.maybeCleanup();

    return result;
  }

  async decrement(key: string): Promise<void> {
    await sequelize.query(
      'UPDATE rate_limit_counters SET hits = CASE WHEN hits > 0 THEN hits - 1 ELSE 0 END WHERE rateKey = ?',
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
      `SELECT ${COUNTER_COLUMNS} FROM rate_limit_counters WHERE rateKey = ?`,
      { replacements: [key], type: QueryTypes.SELECT },
    );
    const row = rows[0];

    if (row === undefined) {
      return undefined;
    }

    return { totalHits: Number(row.hits), resetTime: toResetTime(row.resetEpoch) };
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
