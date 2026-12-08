import { describe, expect, it } from 'vitest';
import {
  generateRefreshToken,
  hashAttemptKey,
  hashRefreshToken,
  isValidAttemptKey,
} from '../../utils/token';

describe('Token utils', () => {
  it('sinh refresh token base64url đủ dài và ngẫu nhiên', () => {
    const first = generateRefreshToken();
    const second = generateRefreshToken();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]{64}$/);
  });

  it('băm refresh token bằng SHA-256', () => {
    const hash = hashRefreshToken('token-value');

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashRefreshToken('token-value')).toBe(hash);
    expect(hashRefreshToken('other-value')).not.toBe(hash);
  });

  it('chấp nhận attempt key đúng định dạng', () => {
    expect(isValidAttemptKey('a'.repeat(16))).toBe(true);
    expect(isValidAttemptKey('A1_-'.repeat(32))).toBe(true);
    expect(isValidAttemptKey('b'.repeat(128))).toBe(true);
  });

  it('từ chối attempt key sai định dạng', () => {
    expect(isValidAttemptKey(null)).toBe(false);
    expect(isValidAttemptKey(undefined)).toBe(false);
    expect(isValidAttemptKey('')).toBe(false);
    expect(isValidAttemptKey('a'.repeat(15))).toBe(false);
    expect(isValidAttemptKey('a'.repeat(129))).toBe(false);
    expect(isValidAttemptKey('has space here!!')).toBe(false);
    expect(isValidAttemptKey('dấu-tiếng-việt-16+')).toBe(false);
  });

  it('băm attempt key bằng SHA-256', () => {
    expect(hashAttemptKey('a'.repeat(16))).toMatch(/^[a-f0-9]{64}$/);
    expect(hashAttemptKey('a'.repeat(16))).toBe(hashAttemptKey('a'.repeat(16)));
  });
});
