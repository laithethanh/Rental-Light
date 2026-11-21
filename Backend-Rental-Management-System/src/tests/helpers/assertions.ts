import { expect } from 'vitest';

export interface SequelizeErrorLike {
  name: string;
  message: string;
  parent?: {
    errno?: number;
    code?: string;
    sqlMessage?: string;
    sqlState?: string;
  };
}

/**
 * Runs a statement that is expected to fail and returns the Sequelize error.
 * Fails the test with a clear message when the statement unexpectedly succeeds.
 */
export const captureDbError = async (
  run: () => Promise<unknown>,
): Promise<SequelizeErrorLike> => {
  try {
    await run();
  } catch (error: unknown) {
    return error as SequelizeErrorLike;
  }

  throw new Error('Expected the database operation to fail, but it succeeded');
};

export const expectMySqlError = async (
  run: () => Promise<unknown>,
  errno: number,
): Promise<SequelizeErrorLike> => {
  const error = await captureDbError(run);
  expect(error.parent?.errno, error.message).toBe(errno);
  return error;
};

/** MySQL 1062: duplicate entry for a UNIQUE key. */
export const expectDuplicateEntry = (run: () => Promise<unknown>): Promise<SequelizeErrorLike> =>
  expectMySqlError(run, 1062);

/** MySQL 3819: CHECK constraint violated. */
export const expectCheckViolation = (run: () => Promise<unknown>): Promise<SequelizeErrorLike> =>
  expectMySqlError(run, 3819);

/** MySQL 1452: cannot add/update a child row (missing parent). */
export const expectForeignKeyViolation = (
  run: () => Promise<unknown>,
): Promise<SequelizeErrorLike> => expectMySqlError(run, 1452);

/** MySQL 1048: column cannot be null. */
export const expectNotNullViolation = (run: () => Promise<unknown>): Promise<SequelizeErrorLike> =>
  expectMySqlError(run, 1048);

/** MySQL 1644: user-raised SIGNAL (SQLSTATE 45000) from a trigger. */
export const expectTriggerRejection = async (
  run: () => Promise<unknown>,
): Promise<SequelizeErrorLike> => {
  const error = await captureDbError(run);
  expect(error.parent?.errno, error.message).toBe(1644);
  return error;
};
