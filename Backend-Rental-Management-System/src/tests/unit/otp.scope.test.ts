import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildOtpLookupWhere, latestCreatedAtForOwner } from '../../utils/otpScope';

const at = (value: string): Date => new Date(value);

test('truy vấn OTP luôn ràng buộc đúng userId của người yêu cầu', () => {
  assert.deepEqual(
    buildOtpLookupWhere({
      userId: 10,
      target: 'new@example.com',
      channel: 'email',
      purpose: 'change_email',
    }),
    {
      userId: 10,
      target: 'new@example.com',
      channel: 'email',
      purpose: 'change_email',
    },
  );

  assert.deepEqual(
    buildOtpLookupWhere({ userId: null, target: '0900000000', purpose: 'register' }),
    { userId: null, target: '0900000000', purpose: 'register' },
  );
});

test('cooldown chỉ tính OTP của đúng chủ sở hữu', () => {
  const rows = [
    { userId: 10, createdAt: at('2026-01-01T00:00:00Z') },
    { userId: 20, createdAt: at('2026-01-01T00:05:00Z') },
  ];

  assert.equal(
    latestCreatedAtForOwner(rows, 10)?.toISOString(),
    '2026-01-01T00:00:00.000Z',
  );
  assert.equal(
    latestCreatedAtForOwner(rows, 20)?.toISOString(),
    '2026-01-01T00:05:00.000Z',
  );
  assert.equal(latestCreatedAtForOwner(rows, 30), undefined);
});

test('OTP đăng ký (userId = null) không ảnh hưởng OTP của tài khoản', () => {
  const rows = [
    { userId: null, createdAt: at('2026-01-01T00:00:00Z') },
    { userId: 10, createdAt: at('2026-01-01T00:05:00Z') },
  ];

  assert.equal(
    latestCreatedAtForOwner(rows, null)?.toISOString(),
    '2026-01-01T00:00:00.000Z',
  );
  assert.equal(
    latestCreatedAtForOwner(rows, 10)?.toISOString(),
    '2026-01-01T00:05:00.000Z',
  );
});
