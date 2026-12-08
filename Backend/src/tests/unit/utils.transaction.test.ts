import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

const { transactionMock } = vi.hoisted(() => ({
  transactionMock: vi.fn(),
}));

vi.mock('../../config/database', () => ({
  sequelize: { transaction: transactionMock },
}));

import {
  isRetryableLockError,
  withTransactionRetry,
} from '../../utils/transaction';

interface FakeTransaction {
  commit: Mock;
  rollback: Mock;
}

const lockError = (errno: number): Error & { errno: number } =>
  Object.assign(new Error(`lock error ${errno}`), { errno });

describe('Transaction utils', () => {
  let created: FakeTransaction[];

  beforeEach(() => {
    created = [];
    transactionMock.mockImplementation(async () => {
      const transaction: FakeTransaction = {
        commit: vi.fn().mockResolvedValue(undefined),
        rollback: vi.fn().mockResolvedValue(undefined),
      };
      created.push(transaction);
      return transaction;
    });
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });

  it('nhận diện lỗi khóa có thể thử lại từ nhiều vị trí', () => {
    expect(isRetryableLockError({ errno: 1205 })).toBe(true);
    expect(isRetryableLockError({ errno: 1213 })).toBe(true);
    expect(isRetryableLockError({ parent: { errno: 1213 } })).toBe(true);
    expect(isRetryableLockError({ original: { errno: 1205 } })).toBe(true);
    expect(isRetryableLockError({ errno: 1062 })).toBe(false);
    expect(isRetryableLockError({})).toBe(false);
    expect(isRetryableLockError(null)).toBe(false);
    expect(isRetryableLockError('deadlock')).toBe(false);
  });

  it('commit giao dịch khi callback thành công', async () => {
    const result = await withTransactionRetry(async () => 'done');

    expect(result).toBe('done');
    expect(created).toHaveLength(1);
    expect(created[0].commit).toHaveBeenCalledOnce();
    expect(created[0].rollback).not.toHaveBeenCalled();
  });

  it('rollback rồi thử lại khi gặp deadlock', async () => {
    let attempts = 0;

    const result = await withTransactionRetry(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw lockError(1213);
      }
      return 'recovered';
    });

    expect(result).toBe('recovered');
    expect(attempts).toBe(2);
    expect(created).toHaveLength(2);
    expect(created[0].rollback).toHaveBeenCalledOnce();
    expect(created[0].commit).not.toHaveBeenCalled();
    expect(created[1].commit).toHaveBeenCalledOnce();
  });

  it('ném lỗi sau khi hết số lần thử', async () => {
    const error = lockError(1205);

    await expect(
      withTransactionRetry(
        async () => {
          throw error;
        },
        { maxAttempts: 2 },
      ),
    ).rejects.toBe(error);

    expect(created).toHaveLength(2);
    expect(created[0].rollback).toHaveBeenCalledOnce();
    expect(created[1].rollback).toHaveBeenCalledOnce();
  });

  it('không thử lại với lỗi không liên quan khóa', async () => {
    const error = new Error('validation failed');

    await expect(
      withTransactionRetry(async () => {
        throw error;
      }),
    ).rejects.toBe(error);

    expect(created).toHaveLength(1);
    expect(created[0].rollback).toHaveBeenCalledOnce();
  });

  it('rollback khi commit thất bại', async () => {
    const commitError = new Error('commit failed');
    transactionMock.mockImplementation(async () => {
      const transaction: FakeTransaction = {
        commit: vi.fn().mockRejectedValue(commitError),
        rollback: vi.fn().mockResolvedValue(undefined),
      };
      created.push(transaction);
      return transaction;
    });

    await expect(withTransactionRetry(async () => 'value')).rejects.toBe(commitError);

    expect(created[0].commit).toHaveBeenCalledOnce();
    expect(created[0].rollback).toHaveBeenCalledOnce();
  });

  it('bỏ qua lỗi khi rollback cũng thất bại', async () => {
    const error = new Error('boom');
    transactionMock.mockImplementation(async () => {
      const transaction: FakeTransaction = {
        commit: vi.fn().mockResolvedValue(undefined),
        rollback: vi.fn().mockRejectedValue(new Error('rollback failed')),
      };
      created.push(transaction);
      return transaction;
    });

    await expect(
      withTransactionRetry(async () => {
        throw error;
      }),
    ).rejects.toBe(error);
  });
});
