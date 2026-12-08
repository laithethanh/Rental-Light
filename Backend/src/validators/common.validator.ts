import { z } from 'zod';
import { env } from '../config/env';
import { normalizeVietnamesePhone } from '../utils/phone';

export const phoneSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập số điện thoại.')
  .transform((value, context) => {
    const result = normalizeVietnamesePhone(value);

    if (!result.ok) {
      context.addIssue({ code: 'custom', message: result.reason });
      return z.NEVER;
    }

    return result.value;
  });

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập email.')
  .max(100, 'Email không được vượt quá 100 ký tự.')
  .email('Email không hợp lệ.')
  .transform((value) => value.toLowerCase());

export const passwordSchema = z
  .string()
  .min(
    env.auth.password.minLength,
    `Mật khẩu phải có ít nhất ${env.auth.password.minLength} ký tự.`,
  )
  .max(
    env.auth.password.maxLength,
    `Mật khẩu không được vượt quá ${env.auth.password.maxLength} ký tự.`,
  );

export const currentPasswordSchema = z
  .string()
  .min(1, 'Vui lòng nhập mật khẩu hiện tại.')
  .max(
    env.auth.password.maxLength,
    `Mật khẩu không được vượt quá ${env.auth.password.maxLength} ký tự.`,
  );

export const identifierSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập số điện thoại hoặc email.')
  .transform((value, context) => {
    const isEmail = value.includes('@');
    const parsedIdentifier = (isEmail ? emailSchema : phoneSchema).safeParse(value);

    if (!parsedIdentifier.success) {
      context.addIssue({
        code: 'custom',
        message:
          parsedIdentifier.error.issues[0]?.message ??
          'Thông tin đăng nhập không hợp lệ.',
      });
      return z.NEVER;
    }

    return parsedIdentifier.data;
  });

export const detectIdentifierType = (identifier: string): 'phone' | 'email' =>
  identifier.includes('@') ? 'email' : 'phone';

export const otpCodeSchema = z
  .string()
  .regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số.');
