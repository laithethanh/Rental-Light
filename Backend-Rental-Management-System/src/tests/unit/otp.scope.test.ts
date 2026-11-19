import { describe, expect, it } from 'vitest';
import { buildOtpLookupWhere, latestCreatedAtForOwner } from '../../utils/otpScope';

const at = (value: string): Date => new Date(value);

describe('OTP scope', () => {
  it('truy vấn OTP luôn ràng buộc đúng userId của người yêu cầu', () => {
    expect(
      buildOtpLookupWhere({
        userId: 10,
        target: 'new@example.com',
        channel: 'email',
        purpose: 'change_email',
      }),
    ).toEqual({
      userId: 10,
      target: 'new@example.com',
      channel: 'email',
      purpose: 'change_email',
    });

    expect(
      buildOtpLookupWhere({ userId: null, target: '0900000000', purpose: 'register' }),
    ).toEqual({ userId: null, target: '0900000000', purpose: 'register' });
  });

  it('cooldown chỉ tính OTP của đúng chủ sở hữu', () => {
    const rows = [
      { userId: 10, createdAt: at('2026-01-01T00:00:00Z') },
      { userId: 20, createdAt: at('2026-01-01T00:05:00Z') },
    ];

    expect(latestCreatedAtForOwner(rows, 10)?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(latestCreatedAtForOwner(rows, 20)?.toISOString()).toBe('2026-01-01T00:05:00.000Z');
    expect(latestCreatedAtForOwner(rows, 30)).toBeUndefined();
  });

  it('OTP đăng ký (userId = null) không ảnh hưởng OTP của tài khoản', () => {
    const rows = [
      { userId: null, createdAt: at('2026-01-01T00:00:00Z') },
      { userId: 10, createdAt: at('2026-01-01T00:05:00Z') },
    ];

    expect(latestCreatedAtForOwner(rows, null)?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(latestCreatedAtForOwner(rows, 10)?.toISOString()).toBe('2026-01-01T00:05:00.000Z');
  });
});
