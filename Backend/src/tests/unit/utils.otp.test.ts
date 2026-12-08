import { describe, expect, it } from 'vitest';
import {
  generateOtpCode,
  hashOtpCode,
  maskOtpTarget,
  verifyOtpCode,
} from '../../utils/otp';

const PEPPER = 'unit-test-pepper';

describe('OTP utils', () => {
  it('sinh mã gồm đúng 6 chữ số', () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateOtpCode()).toMatch(/^\d{6}$/);
    }
  });

  it('băm mã bằng HMAC-SHA256 ổn định', () => {
    const first = hashOtpCode('123456', PEPPER);
    const second = hashOtpCode('123456', PEPPER);

    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(hashOtpCode('123456', 'other-pepper')).not.toBe(first);
  });

  it('xác thực mã đúng và từ chối mã sai', () => {
    const expected = hashOtpCode('123456', PEPPER);

    expect(verifyOtpCode('123456', expected, PEPPER)).toBe(true);
    expect(verifyOtpCode('654321', expected, PEPPER)).toBe(false);
    expect(verifyOtpCode('123456', hashOtpCode('123456', 'other-pepper'), PEPPER)).toBe(false);
  });

  it('không ném lỗi khi hash có độ dài khác nhau', () => {
    expect(verifyOtpCode('123456', 'abcd', PEPPER)).toBe(false);
    expect(verifyOtpCode('123456', '', PEPPER)).toBe(false);
  });

  it('che số điện thoại giữ 5 ký tự đầu và 4 ký tự cuối', () => {
    expect(maskOtpTarget('sms', '+84901234567')).toBe('+8490***4567');
    expect(maskOtpTarget('sms', '0901234567')).toBe('09012*4567');
    expect(maskOtpTarget('sms', '0901234567890123')).toBe('09012*******0123');
  });

  it('che email chỉ giữ ký tự đầu của phần local', () => {
    expect(maskOtpTarget('email', 'alice@example.com')).toBe('a***@example.com');
    expect(maskOtpTarget('email', 'a@b.co')).toBe('a***@b.co');
  });

  it('trả về *** khi email không hợp lệ', () => {
    expect(maskOtpTarget('email', 'not-an-email')).toBe('***');
    expect(maskOtpTarget('email', '@example.com')).toBe('***');
  });
});
