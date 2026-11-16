import type { Transaction } from 'sequelize';
import { sequelize } from '../config/database';

const RETRYABLE_ERRNOS = new Set<number>([1205, 1213]);
const DEFAULT_MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 25;

interface LockErrorLike {
  errno?: number;
  code?: string;
  parent?: { errno?: number };
  original?: { errno?: number };
}

const errnoOf = (error: unknown): number | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const candidate = error as LockErrorLike;

  return candidate.parent?.errno ?? candidate.original?.errno ?? candidate.errno;
};

export const isRetryableLockError = (error: unknown): boolean => {
  const errno = errnoOf(error);

  return errno !== undefined && RETRYABLE_ERRNOS.has(errno);
};

const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

export const withTransactionRetry = async <T>(
  run: (transaction: Transaction) => Promise<T>,
  options: { maxAttempts?: number } = {},
): Promise<T> => {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  let attempt = 0;

  for (;;) {
    attempt += 1;

    const transaction = await sequelize.transaction();
    let settled = false;

    try {
      const result = await run(transaction);
      await transaction.commit();
      settled = true;

      return result;
    } catch (error) {
      if (!settled) {
        await transaction.rollback().catch(() => undefined);
      }

      if (attempt >= maxAttempts || !isRetryableLockError(error)) {
        throw error;
      }

      const backoff = BASE_DELAY_MS * attempt + Math.floor(Math.random() * 20);
      await sleep(backoff);
    }
  }
};
