import { describe, expect, it, vi } from 'vitest';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  otpRequestSchema,
  registerSchema,
  resetPasswordSchema,
} from '../../validators/auth.validator';

const validRegister = {
  fullName: 'Nguyen Van A',
  phone: '0901234567',
  email: 'A@Example.com',
  password: 'password123',
  confirmPassword: 'password123',
  otpCode: '123456',
  otpChannel: 'sms',
};

describe('Auth validators', () => {
  it('chuẩn hóa yêu cầu OTP đăng ký qua SMS', () => {
    const parsed = otpRequestSchema.parse({
      purpose: 'register',
      channel: 'sms',
      phone: '0901234567',
      email: ' User@Example.com ',
    });

    expect(parsed).toEqual({
      purpose: 'register',
      channel: 'sms',
      phone: '+84901234567',
      email: 'user@example.com',
      turnstileToken: '',
    });
  });

  it('chuẩn hóa yêu cầu OTP đăng ký qua email', () => {
    const parsed = otpRequestSchema.parse({
      purpose: 'register',
      channel: 'email',
      phone: '0901234567',
      email: ' User@Example.com ',
      turnstileToken: 'token',
    });

    expect(parsed.phone).toBe('+84901234567');
    expect(parsed.email).toBe('user@example.com');
    expect(parsed.turnstileToken).toBe('token');
  });

  it('từ chối purpose/channel không khớp', () => {
    expect(
      otpRequestSchema.safeParse({
        purpose: 'reset',
        channel: 'sms',
        phone: '0901234567',
        email: 'user@example.com',
      }).success,
    ).toBe(false);
    expect(
      otpRequestSchema.safeParse({ purpose: 'register', channel: 'sms' }).success,
    ).toBe(false);
  });

  it('từ chối target SMS có đủ chữ số nhưng không phải số di động Việt Nam', () => {
    expect(
      otpRequestSchema.safeParse({
        purpose: 'register',
        channel: 'sms',
        phone: '123546879',
        email: 'user@example.com',
      }).success,
    ).toBe(false);
  });

  it('chấp nhận đăng ký hợp lệ và chuẩn hóa dữ liệu', () => {
    const parsed = registerSchema.parse(validRegister);

    expect(parsed.phone).toBe('+84901234567');
    expect(parsed.email).toBe('a@example.com');
    expect(parsed.password).toBe('password123');
  });

  it('từ chối mật khẩu xác nhận không khớp', () => {
    const result = registerSchema.safeParse({
      ...validRegister,
      confirmPassword: 'different-password',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['confirmPassword']);
    }
  });

  it('từ chối OTP sai định dạng và họ tên quá ngắn', () => {
    expect(registerSchema.safeParse({ ...validRegister, otpCode: '12345' }).success).toBe(
      false,
    );
    expect(registerSchema.safeParse({ ...validRegister, fullName: 'A' }).success).toBe(
      false,
    );
  });

  it('xác định loại identifier khi đăng nhập', () => {
    expect(loginSchema.parse({ identifier: '0901234567', password: 'secret' })).toEqual({
      identifier: '+84901234567',
      identifierType: 'phone',
      password: 'secret',
      turnstileToken: '',
    });
    expect(
      loginSchema.parse({ identifier: 'User@Example.com', password: 'secret' }),
    ).toEqual({
      identifier: 'user@example.com',
      identifierType: 'email',
      password: 'secret',
      turnstileToken: '',
    });
  });

  it('từ chối mật khẩu đăng nhập rỗng', () => {
    expect(loginSchema.safeParse({ identifier: '0901234567', password: '' }).success).toBe(
      false,
    );
  });

  it('chuẩn hóa yêu cầu quên mật khẩu', () => {
    expect(
      forgotPasswordSchema.parse({ identifier: 'User@Example.com' }),
    ).toEqual({
      identifier: 'user@example.com',
      identifierType: 'email',
      turnstileToken: '',
    });
  });

  it('chuẩn hóa yêu cầu đặt lại mật khẩu', () => {
    const parsed = resetPasswordSchema.parse({
      identifier: '0901234567',
      otpCode: '123456',
      newPassword: 'newpassword',
      confirmNewPassword: 'newpassword',
    });

    expect(parsed).toEqual({
      identifier: '+84901234567',
      identifierType: 'phone',
      otpCode: '123456',
      newPassword: 'newpassword',
    });
  });

  it('từ chối đặt lại mật khẩu khi xác nhận không khớp', () => {
    const result = resetPasswordSchema.safeParse({
      identifier: '0901234567',
      otpCode: '123456',
      newPassword: 'newpassword',
      confirmNewPassword: 'other-password',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['confirmNewPassword']);
    }
  });

  it('chuẩn hóa yêu cầu đổi mật khẩu', () => {
    const parsed = changePasswordSchema.parse({
      currentPassword: 'old-password',
      newPassword: 'new-password',
      confirmNewPassword: 'new-password',
    });

    expect(parsed).toEqual({
      currentPassword: 'old-password',
      newPassword: 'new-password',
    });
  });

  it('bắt buộc turnstile token khi tính năng bật', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv('TURNSTILE_ENABLED', 'true');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret');

    const { otpRequestSchema: strictSchema } = await import(
      '../../validators/auth.validator.js'
    );

    expect(
      strictSchema.safeParse({
        purpose: 'register',
        channel: 'sms',
        phone: '0901234567',
        email: 'user@example.com',
      }).success,
    ).toBe(false);
    expect(
      strictSchema.safeParse({
        purpose: 'register',
        channel: 'sms',
        phone: '0901234567',
        email: 'user@example.com',
        turnstileToken: 'token',
      }).success,
    ).toBe(true);
  });
});
