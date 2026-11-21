import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { QueryTypes, type Transaction } from 'sequelize';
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
      const rows = await sequelize.query<CounterRow>(
        `SELECT ${COUNTER_COLUMNS} FROM rate_limit_counters WHERE rateKey = ? FOR UPDATE`,
        {
          replacements: [key],
          transaction,
          type: QueryTypes.SELECT,
        },
      );
      const current = rows[0];

      if (current === undefined) {
        await sequelize.query(
          `INSERT INTO rate_limit_counters (rateKey, hits, resetAt)
           VALUES (?, 1, DATE_ADD(NOW(), INTERVAL ? SECOND))`,
          { replacements: [key, windowSeconds], transaction },
        );

        return { totalHits: 1, resetTime: await this.readResetTime(key, transaction) };
      }

      const currentResetEpoch = Number(current.resetEpoch);
      const isExpired = currentResetEpoch * 1000 <= Date.now();

      if (isExpired) {
        await sequelize.query(
          `UPDATE rate_limit_counters
              SET hits = 1, resetAt = DATE_ADD(NOW(), INTERVAL ? SECOND)
            WHERE rateKey = ?`,
          { replacements: [windowSeconds, key], transaction },
        );

        return { totalHits: 1, resetTime: await this.readResetTime(key, transaction) };
      }

      await sequelize.query('UPDATE rate_limit_counters SET hits = hits + 1 WHERE rateKey = ?', {
        replacements: [key],
        transaction,
      });

      return { totalHits: Number(current.hits) + 1, resetTime: toResetTime(current.resetEpoch) };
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

  private async readResetTime(key: string, transaction: Transaction): Promise<Date> {
    const rows = await sequelize.query<CounterRow>(
      `SELECT ${COUNTER_COLUMNS} FROM rate_limit_counters WHERE rateKey = ?`,
      { replacements: [key], transaction, type: QueryTypes.SELECT },
    );

    return toResetTime(rows[0]?.resetEpoch ?? 0);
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
