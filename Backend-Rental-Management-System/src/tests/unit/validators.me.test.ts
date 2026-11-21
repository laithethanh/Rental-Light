import { describe, expect, it } from 'vitest';
import {
  contactChangeConfirmSchema,
  contactChangeRequestSchema,
  deleteMeSchema,
  sessionIdParamSchema,
  updateMeSchema,
} from '../../validators/me.validator';

describe('Me validators', () => {
  it('yêu cầu ít nhất một trường khi cập nhật hồ sơ', () => {
    expect(updateMeSchema.safeParse({}).success).toBe(false);
    expect(updateMeSchema.safeParse({ fullName: 'Nguyen Van A' }).success).toBe(true);
    expect(updateMeSchema.safeParse({ avatar: null }).success).toBe(true);
  });

  it('kiểm tra họ tên và URL ảnh đại diện', () => {
    expect(updateMeSchema.safeParse({ fullName: 'A' }).success).toBe(false);
    expect(updateMeSchema.safeParse({ avatar: 'not-a-url' }).success).toBe(false);
    expect(updateMeSchema.safeParse({ avatar: 'https://cdn.example.com/a.png' }).success).toBe(
      true,
    );
  });

  it('chuẩn hóa yêu cầu đổi số điện thoại', () => {
    expect(
      contactChangeRequestSchema.parse({
        channel: 'sms',
        target: '0901234567',
        currentPassword: 'secret',
      }),
    ).toEqual({
      channel: 'sms',
      target: '+84901234567',
      currentPassword: 'secret',
    });
  });

  it('chuẩn hóa yêu cầu đổi email', () => {
    expect(
      contactChangeRequestSchema.parse({
        channel: 'email',
        target: ' User@Example.com ',
        currentPassword: 'secret',
      }).target,
    ).toBe('user@example.com');
  });

  it('từ chối kênh không khớp target', () => {
    expect(
      contactChangeRequestSchema.safeParse({
        channel: 'email',
        target: '0901234567',
        currentPassword: 'secret',
      }).success,
    ).toBe(false);
  });

  it('chuẩn hóa xác nhận đổi liên hệ', () => {
    expect(
      contactChangeConfirmSchema.parse({
        channel: 'email',
        target: 'User@Example.com',
        otpCode: '123456',
      }),
    ).toEqual({
      channel: 'email',
      target: 'user@example.com',
      otpCode: '123456',
    });
  });

  it('bắt buộc mật khẩu khi xóa tài khoản', () => {
    expect(deleteMeSchema.safeParse({ currentPassword: '' }).success).toBe(false);
    expect(deleteMeSchema.safeParse({ currentPassword: 'secret' }).success).toBe(true);
  });

  it('ép kiểu sessionId hợp lệ', () => {
    expect(sessionIdParamSchema.parse({ sessionId: '5' })).toEqual({ sessionId: 5 });
    expect(sessionIdParamSchema.safeParse({ sessionId: '0' }).success).toBe(false);
    expect(sessionIdParamSchema.safeParse({ sessionId: '1.5' }).success).toBe(false);
    expect(sessionIdParamSchema.safeParse({ sessionId: 'abc' }).success).toBe(false);
  });
});
