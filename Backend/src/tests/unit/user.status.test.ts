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
  it('rejects writes from locked accounts', () => {
    expect(getThrownError(() => assertUserActive({ status: 'locked' }))).toMatchObject({ code: 'ACCOUNT_NOT_ACTIVE' });
    expect(isUserActive({ status: 'locked' })).toBe(false);
  });

  it('allows active accounts', () => {
    expect(() => assertUserActive({ status: 'active' })).not.toThrow();
    expect(isUserActive({ status: 'active' })).toBe(true);
  });
});
