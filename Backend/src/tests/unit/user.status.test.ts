import { describe, expect, it } from 'vitest';
import { assertUserActive, isUserActive } from '../../utils/userStatus';

const getThrownError = (callback: () => void): unknown => {
  try {
    callback();
  } catch (error) {
    return error;
  }

  return undefined;
};

describe('User status', () => {
  it('từ chối thao tác ghi từ tài khoản bị khóa', () => {
    expect(getThrownError(() => assertUserActive({ status: 'locked' }))).toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
    expect(isUserActive({ status: 'locked' })).toBe(false);
  });

  it('cho phép tài khoản active và pending_landlord_upgrade', () => {
    expect(() => assertUserActive({ status: 'active' })).not.toThrow();
    expect(() => assertUserActive({ status: 'pending_landlord_upgrade' })).not.toThrow();
    expect(isUserActive({ status: 'active' })).toBe(true);
    expect(isUserActive({ status: 'pending_landlord_upgrade' })).toBe(true);
  });
});
