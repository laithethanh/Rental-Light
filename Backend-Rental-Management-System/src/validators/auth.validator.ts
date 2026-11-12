import { z } from 'zod';
import { env } from '../config/env';
import { normalizeVietnamesePhone } from '../utils/phone';

const phoneSchema = z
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

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập email.')
  .max(100, 'Email không được vượt quá 100 ký tự.')
  .email('Email không hợp lệ.')
  .transform((value) => value.toLowerCase());

const passwordSchema = z
  .string()
  .min(
    env.auth.password.minLength,
    `Mật khẩu phải có ít nhất ${env.auth.password.minLength} ký tự.`,
  )
  .max(
    env.auth.password.maxLength,
    `Mật khẩu không được vượt quá ${env.auth.password.maxLength} ký tự.`,
  );

const currentPasswordSchema = z
  .string()
  .min(1, 'Vui lòng nhập mật khẩu hiện tại.')
  .max(
    env.auth.password.maxLength,
    `Mật khẩu không được vượt quá ${env.auth.password.maxLength} ký tự.`,
  );

const identifierSchema = z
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

const detectIdentifierType = (identifier: string): 'phone' | 'email' =>
  identifier.includes('@') ? 'email' : 'phone';

const otpCodeSchema = z
  .string()
  .regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số.');

const turnstileTokenSchema = env.turnstile.enabled
  ? z
      .string()
      .trim()
      .min(1, 'Vui lòng xác thực captcha.')
      .max(4096, 'Captcha token không hợp lệ.')
  : z.string().trim().max(4096, 'Captcha token không hợp lệ.').optional().default('');

export const otpRequestSchema = z.discriminatedUnion('channel', [
  z.object({
    purpose: z.literal('register'),
    channel: z.literal('sms'),
    target: phoneSchema,
    turnstileToken: turnstileTokenSchema,
  }),
  z.object({
    purpose: z.literal('register'),
    channel: z.literal('email'),
    target: emailSchema,
    turnstileToken: turnstileTokenSchema,
  }),
]);

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ tên phải có ít nhất 2 ký tự.')
      .max(255, 'Họ tên không được vượt quá 255 ký tự.'),
    phone: phoneSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu.'),
    otpCode: otpCodeSchema,
    otpChannel: z.enum(['sms', 'email']),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu xác nhận không khớp.',
  });

export const loginSchema = z
  .object({
    identifier: identifierSchema,
    password: z
      .string()
      .min(1, 'Vui lòng nhập mật khẩu.')
      .max(
        env.auth.password.maxLength,
        `Mật khẩu không được vượt quá ${env.auth.password.maxLength} ký tự.`,
      ),
  })
  .transform((data) => ({
    identifier: data.identifier,
    identifierType: detectIdentifierType(data.identifier),
    password: data.password,
  }));

export const forgotPasswordSchema = z
  .object({
    identifier: identifierSchema,
    turnstileToken: turnstileTokenSchema,
  })
  .transform((data) => ({
    identifier: data.identifier,
    identifierType: detectIdentifierType(data.identifier),
    turnstileToken: data.turnstileToken,
  }));

export const resetPasswordSchema = z
  .object({
    identifier: identifierSchema,
    otpCode: otpCodeSchema,
    newPassword: passwordSchema,
    confirmNewPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới.'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ['confirmNewPassword'],
    message: 'Mật khẩu xác nhận không khớp.',
  })
  .transform((data) => ({
    identifier: data.identifier,
    identifierType: detectIdentifierType(data.identifier),
    otpCode: data.otpCode,
    newPassword: data.newPassword,
  }));

export const changePasswordSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: passwordSchema,
    confirmNewPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới.'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ['confirmNewPassword'],
    message: 'Mật khẩu xác nhận không khớp.',
  })
  .transform((data) => ({
    currentPassword: data.currentPassword,
    newPassword: data.newPassword,
  }));

export type OtpRequestInput = z.infer<typeof otpRequestSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
