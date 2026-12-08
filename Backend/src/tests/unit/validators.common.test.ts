import { describe, expect, it } from 'vitest';
import {
  detectIdentifierType,
  emailSchema,
  identifierSchema,
  otpCodeSchema,
  passwordSchema,
  phoneSchema,
} from '../../validators/common.validator';

describe('Common validators', () => {
  it('chuẩn hóa số điện thoại', () => {
    expect(phoneSchema.parse(' 090 123 4567 ')).toBe('+84901234567');
    expect(phoneSchema.parse('0084901234567')).toBe('+84901234567');
  });

  it('từ chối số điện thoại rỗng hoặc không hợp lệ', () => {
    expect(phoneSchema.safeParse('   ').success).toBe(false);
    expect(phoneSchema.safeParse('+14155552671').success).toBe(false);
    expect(phoneSchema.safeParse('123546879').success).toBe(false);
    expect(phoneSchema.safeParse('02412345678').success).toBe(false);
  });

  it('chuẩn hóa email về chữ thường', () => {
    expect(emailSchema.parse('  Foo@Example.COM ')).toBe('foo@example.com');
  });

  it('từ chối email không hợp lệ hoặc quá dài', () => {
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
    expect(emailSchema.safeParse(`${'a'.repeat(95)}@example.com`).success).toBe(false);
  });

  it('kiểm tra độ dài mật khẩu theo cấu hình', () => {
    expect(passwordSchema.safeParse('a'.repeat(8)).success).toBe(true);
    expect(passwordSchema.safeParse('a'.repeat(7)).success).toBe(false);
    expect(passwordSchema.safeParse('a'.repeat(129)).success).toBe(false);
  });

  it('nhận diện và chuẩn hóa identifier', () => {
    expect(identifierSchema.parse('0901234567')).toBe('+84901234567');
    expect(identifierSchema.parse(' User@Example.com ')).toBe('user@example.com');
    expect(identifierSchema.safeParse('abc').success).toBe(false);
    expect(identifierSchema.safeParse('   ').success).toBe(false);
  });

  it('phân loại identifier', () => {
    expect(detectIdentifierType('a@b.com')).toBe('email');
    expect(detectIdentifierType('0901234567')).toBe('phone');
  });

  it('chỉ chấp nhận OTP gồm 6 chữ số', () => {
    expect(otpCodeSchema.safeParse('123456').success).toBe(true);
    expect(otpCodeSchema.safeParse('12345').success).toBe(false);
    expect(otpCodeSchema.safeParse('1234567').success).toBe(false);
    expect(otpCodeSchema.safeParse('abcdef').success).toBe(false);
  });
});
