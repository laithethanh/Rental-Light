import { describe, expect, it } from 'vitest';
import { normalizeVietnamesePhone, toVietnameseLocalPhone } from '../../utils/phone';

describe('Phone utils', () => {
  it('chuẩn hóa số nội địa và các tiền tố quốc tế về E.164', () => {
    expect(normalizeVietnamesePhone('0901234567')).toEqual({ ok: true, value: '+84901234567' });
    expect(normalizeVietnamesePhone('+84901234567')).toEqual({ ok: true, value: '+84901234567' });
    expect(normalizeVietnamesePhone('84901234567')).toEqual({ ok: true, value: '+84901234567' });
    expect(normalizeVietnamesePhone('0084901234567')).toEqual({
      ok: true,
      value: '+84901234567',
    });
  });

  it('bỏ qua khoảng trắng và ký tự phân cách', () => {
    expect(normalizeVietnamesePhone(' 090 123 4567 ')).toEqual({
      ok: true,
      value: '+84901234567',
    });
    expect(normalizeVietnamesePhone('(090).123-4567')).toEqual({
      ok: true,
      value: '+84901234567',
    });
  });

  it('từ chối chuỗi rỗng', () => {
    expect(normalizeVietnamesePhone('   ')).toEqual({
      ok: false,
      reason: 'Số điện thoại không được để trống.',
    });
  });

  it('từ chối số không phải Việt Nam hoặc không hợp lệ', () => {
    expect(normalizeVietnamesePhone('+14155552671')).toEqual({
      ok: false,
      reason: 'Số điện thoại Việt Nam không hợp lệ.',
    });
    expect(normalizeVietnamesePhone('090123')).toEqual({
      ok: false,
      reason: 'Số điện thoại Việt Nam không hợp lệ.',
    });
    // The default/min metadata can treat this as a valid-looking VN number.
    // OTP is sent by SMS, so it must be a valid Vietnamese mobile number.
    expect(normalizeVietnamesePhone('123546879')).toEqual({
      ok: false,
      reason: 'Số điện thoại Việt Nam không hợp lệ.',
    });
    expect(normalizeVietnamesePhone('02412345678').ok).toBe(false);
    expect(normalizeVietnamesePhone('901234567').ok).toBe(false);
  });

  it('chuyển E.164 Việt Nam về dạng nội địa', () => {
    expect(toVietnameseLocalPhone('+84901234567')).toBe('0901234567');
    expect(toVietnameseLocalPhone('+14155552671')).toBe('+14155552671');
  });
});
