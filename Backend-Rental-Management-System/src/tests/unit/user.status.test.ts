import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { AppError } from '../../utils/AppError';
import { assertUserActive, isUserActive } from '../../utils/userStatus';

test('từ chối thao tác ghi từ tài khoản bị khóa', () => {
  assert.throws(
    () => assertUserActive({ status: 'locked' }),
    (error: unknown) => (error as AppError).code === 'ACCOUNT_NOT_ACTIVE',
  );
  assert.equal(isUserActive({ status: 'locked' }), false);
});

test('cho phép tài khoản active và pending_landlord_upgrade', () => {
  assert.doesNotThrow(() => assertUserActive({ status: 'active' }));
  assert.doesNotThrow(() => assertUserActive({ status: 'pending_landlord_upgrade' }));
  assert.equal(isUserActive({ status: 'active' }), true);
  assert.equal(isUserActive({ status: 'pending_landlord_upgrade' }), true);
});
